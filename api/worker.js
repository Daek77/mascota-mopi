// API de Mopi (Cloudflare Worker). SPEC §5.
//
//   GET  /estado    público          -> estado calculado + catálogo + especie
//   GET  /rol       X-PIN            -> { rol: "equipo" | "admin" } (para comprobar un PIN)
//   POST /accion    X-PIN            -> valida, guarda el evento y devuelve el estado nuevo
//   GET  /eventos   X-PIN de admin   -> historial bruto (para anular)
//
// El Worker no guarda estado: lee los eventos de D1, llama al motor y responde.

import { calcularEstado, validarAccion } from '../motor/index.js';
import economia from '../config/economia.json' with { type: 'json' };
import tienda from '../config/tienda.json' with { type: 'json' };
import juego from '../config/juego.json' with { type: 'json' };
import semilla from '../config/semilla.json' with { type: 'json' };
import provisional from '../especies/provisional/especie.json' with { type: 'json' };

const ESPECIES = { provisional };
export const CONFIG = { economia, tienda, juego, especie: ESPECIES[juego.especie] };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REINTENTOS = 3;

// ---------- utilidades ----------

/** Día de negocio actual en Madrid ("YYYY-MM-DD"). */
export function hoyMadrid(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

class ErrorHttp extends Error {
  constructor(status, mensaje) { super(mensaje); this.status = status; }
}

function cabecerasCors(req, env) {
  const origen = req.headers.get('Origin') || '';
  const permitido = origen === env.ORIGEN_PERMITIDO || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen);
  return permitido ? {
    'Access-Control-Allow-Origin': origen,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-PIN',
    'Vary': 'Origin',
  } : {};
}

function json(cuerpo, status, cors) {
  return new Response(JSON.stringify(cuerpo), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
  });
}

async function huella(texto) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
}

/** Compara en tiempo constante (sobre las huellas, que siempre miden lo mismo). */
async function iguales(a, b) {
  const [x, y] = await Promise.all([huella(a), huella(b)]);
  let dif = 0;
  for (let i = 0; i < x.length; i++) dif |= x[i] ^ y[i];
  return dif === 0;
}

/** Rol según el PIN de la cabecera, o null. El de admin tiene prioridad. */
export async function rolDe(req, env) {
  const pin = req.headers.get('X-PIN') || '';
  if (!env.PIN_ADMIN || !env.PIN_EQUIPO) throw new ErrorHttp(500, 'Faltan los PINs en la configuración del servidor');
  if (!pin) return null;
  if (await iguales(pin, env.PIN_ADMIN)) return 'admin';
  if (await iguales(pin, env.PIN_EQUIPO)) return 'equipo';
  return null;
}

// Límite de peticiones sencillo y "best effort": vive en la memoria de cada instancia del Worker.
const peticiones = new Map();
function limitar(req, max = 30, ventanaMs = 60000) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  const ahora = Date.now();
  const lista = (peticiones.get(ip) || []).filter(t => ahora - t < ventanaMs);
  if (lista.length >= max) throw new ErrorHttp(429, 'Demasiadas acciones seguidas, espera un minuto');
  lista.push(ahora);
  peticiones.set(ip, lista);
}

// ---------- base de datos ----------

async function cargarEventos(db) {
  const { results } = await db.prepare('SELECT id, creado_en, fecha, tipo, datos, rol FROM eventos ORDER BY id').all();
  return results.map(r => ({ ...r, datos: JSON.parse(r.datos) }));
}

/**
 * Si la tabla está vacía, inserta la semilla. Cada INSERT solo entra si la tabla tiene
 * exactamente los eventos anteriores, así que dos peticiones simultáneas no la duplican.
 */
async function sembrar(db, ahoraIso) {
  const stmts = semilla.map((e, i) => db.prepare(
    `INSERT INTO eventos (creado_en, fecha, tipo, datos, rol)
     SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM eventos) = ?`
  ).bind(ahoraIso, e.fecha, e.tipo, JSON.stringify(e.datos), e.rol, i));
  await db.batch(stmts);
}

/**
 * Inserta un evento solo si nadie ha escrito desde que leímos (`ultimoId`).
 * Devuelve true si se guardó. Evita gastar dos veces las mismas monedas.
 */
async function insertarSiNadieEscribio(db, ultimoId, ev) {
  const r = await db.prepare(
    `INSERT INTO eventos (creado_en, fecha, tipo, datos, rol)
     SELECT ?, ?, ?, ?, ? WHERE (SELECT COALESCE(MAX(id), 0) FROM eventos) = ?`
  ).bind(ev.creado_en, ev.fecha, ev.tipo, JSON.stringify(ev.datos), ev.rol, ultimoId).run();
  return r.meta.changes === 1;
}

// ---------- validación de forma de las acciones de admin ----------

const esEntero = (n, min = -Infinity, max = Infinity) => Number.isInteger(n) && n >= min && n <= max;
const esTexto = (t, max) => typeof t === 'string' && t.trim().length > 0 && t.length <= max;

function validarReto(d, parcial) {
  const campos = {
    nombre: v => esTexto(v, 40) || 'El nombre debe tener entre 1 y 40 caracteres',
    inicio: v => FECHA.test(v) || 'Fecha de inicio no válida',
    fin: v => FECHA.test(v) || 'Fecha de fin no válida',
    objetivo: v => esEntero(v, 1, 100000) || 'El objetivo debe ser un entero mayor que 0',
    progreso_inicial: v => esEntero(v, 0, 100000) || 'El progreso inicial debe ser un entero ≥ 0',
  };
  for (const [k, ok] of Object.entries(campos)) {
    if (!(k in d)) { if (parcial) continue; return `Falta el campo ${k}`; }
    const r = ok(d[k]);
    if (r !== true) return r;
  }
  return null;
}

/** Comprobaciones de forma para acciones que el motor no valida. Devuelve error o null. */
function validarForma(accion, estado, eventos) {
  const { tipo, datos } = accion;
  switch (tipo) {
    case 'registro_dia':
      return accion.fecha >= CONFIG.juego.inicio ? null
        : 'Ese día es anterior al inicio del juego: súmalo al progreso inicial del reto';
    case 'reto_crear': {
      if (!/^[a-z0-9_-]{1,30}$/.test(datos.id || '')) return 'El id del reto solo admite minúsculas, números, - y _';
      if (estado.retos.some(r => r.id === datos.id)) return 'Ya existe un reto con ese id';
      const e = validarReto(datos, false);
      if (e) return e;
      return datos.inicio <= datos.fin ? null : 'El inicio debe ser anterior al fin';
    }
    case 'reto_editar': {
      const actual = estado.retos.find(r => r.id === datos.id);
      if (!actual) return 'Ese reto no existe';
      const e = validarReto(datos, true);
      if (e) return e;
      const fusion = { ...actual, ...datos };
      return fusion.inicio <= fusion.fin ? null : 'El inicio debe ser anterior al fin';
    }
    case 'cierre': case 'apertura':
      return FECHA.test(datos.fecha || '') ? null : 'Fecha no válida';
    case 'ajuste_monedas':
      if (!esEntero(datos.cuartos, -4000, 4000) || datos.cuartos === 0) return 'El ajuste debe ser un entero de cuartos distinto de 0 (máx. ±4000)';
      return esTexto(datos.motivo, 60) ? null : 'Indica un motivo (máx. 60 caracteres)';
    case 'anular': {
      const ev = eventos.find(e => e.id === datos.evento_id);
      if (!ev) return 'Ese evento no existe';
      if (ev.tipo === 'anular') return 'No se puede anular una anulación';
      if (eventos.some(e => e.tipo === 'anular' && e.datos.evento_id === ev.id)) return 'Ese evento ya está anulado';
      return null;
    }
    default:
      return null;
  }
}

/** Solo se guardan los campos esperados de cada acción, nunca texto libre de más. */
function limpiarDatos({ tipo, datos = {} }) {
  const elegir = (...k) => Object.fromEntries(k.filter(x => x in datos).map(x => [x, datos[x]]));
  switch (tipo) {
    case 'compra': return elegir('item');
    case 'equipar': return { hueco: datos.hueco, item: datos.item ?? null };
    case 'registro_dia': return elegir('mpos');
    case 'reto_crear': case 'reto_editar': return elegir('id', 'nombre', 'inicio', 'fin', 'objetivo', 'progreso_inicial');
    case 'cierre': case 'apertura': return elegir('fecha');
    case 'ajuste_monedas': return { cuartos: datos.cuartos, motivo: String(datos.motivo).trim() };
    case 'anular': return elegir('evento_id');
    default: return {};
  }
}

// ---------- rutas ----------

async function getEstado(env, hoy, ahoraIso) {
  let eventos = await cargarEventos(env.DB);
  if (eventos.length === 0) { await sembrar(env.DB, ahoraIso); eventos = await cargarEventos(env.DB); }
  return { eventos, estado: calcularEstado(eventos, CONFIG, hoy) };
}

async function postAccion(req, env, hoy, ahoraIso) {
  limitar(req);
  const rol = await rolDe(req, env);
  if (!rol) throw new ErrorHttp(401, 'PIN incorrecto');

  let cuerpo;
  try { cuerpo = await req.json(); } catch { throw new ErrorHttp(400, 'El cuerpo debe ser JSON'); }
  const tipo = cuerpo?.tipo;
  // El equipo siempre actúa "hoy"; el admin puede registrar días pasados.
  const fecha = rol === 'admin' && tipo === 'registro_dia' ? cuerpo.fecha : hoy;
  const accion = { tipo, fecha, datos: limpiarDatos({ tipo, datos: cuerpo?.datos || {} }) };

  for (let intento = 0; intento < MAX_REINTENTOS; intento++) {
    const { eventos, estado } = await getEstado(env, hoy, ahoraIso);
    const error = validarAccion(accion, rol, estado, CONFIG, hoy) || validarForma(accion, estado, eventos);
    if (error) throw new ErrorHttp(rol && error.startsWith('No tienes permiso') ? 403 : 422, error);

    const ultimoId = eventos.length ? eventos[eventos.length - 1].id : 0;
    const ok = await insertarSiNadieEscribio(env.DB, ultimoId, { ...accion, creado_en: ahoraIso, rol });
    if (ok) return (await getEstado(env, hoy, ahoraIso)).estado;
    // Alguien escribió a la vez: se recalcula y se vuelve a validar con los datos nuevos.
  }
  throw new ErrorHttp(409, 'Mucha actividad a la vez, vuelve a intentarlo');
}

export default {
  async fetch(req, env) {
    const cors = cabecerasCors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    // RELOJ solo existe en los tests; FECHA_PRUEBA solo en .dev.vars para probar en local otro día
    const ahora = env.RELOJ ? env.RELOJ() : env.FECHA_PRUEBA ? new Date(env.FECHA_PRUEBA) : new Date();
    const hoy = hoyMadrid(ahora), ahoraIso = ahora.toISOString();
    const ruta = new URL(req.url).pathname.replace(/\/+$/, '') || '/';

    try {
      if (req.method === 'GET' && ruta === '/estado') {
        const { estado } = await getEstado(env, hoy, ahoraIso);
        return json({ estado, tienda: CONFIG.tienda, especie: CONFIG.especie, nombre: CONFIG.juego.nombre, mensaje_chat: CONFIG.juego.mensaje_chat }, 200, cors);
      }
      if (req.method === 'GET' && ruta === '/rol') {
        const rol = await rolDe(req, env);
        if (!rol) throw new ErrorHttp(401, 'PIN incorrecto');
        return json({ rol }, 200, cors);
      }
      if (req.method === 'POST' && ruta === '/accion') {
        return json({ estado: await postAccion(req, env, hoy, ahoraIso) }, 200, cors);
      }
      if (req.method === 'GET' && ruta === '/eventos') {
        if ((await rolDe(req, env)) !== 'admin') throw new ErrorHttp(403, 'Solo para administración');
        const eventos = await cargarEventos(env.DB);
        return json({ eventos: eventos.reverse() }, 200, cors);
      }
      throw new ErrorHttp(404, 'Ruta no encontrada');
    } catch (e) {
      if (e instanceof ErrorHttp) return json({ error: e.message }, e.status, cors);
      console.error(e);
      return json({ error: 'Error interno' }, 500, cors);
    }
  },
};
