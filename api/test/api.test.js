// Tests del Worker contra una base de datos SQLite local que imita D1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { hoyMadrid } from '../worker.js';
import { crearD1 } from './d1-local.js';

let ipContador = 0;

/** Entorno de prueba: base de datos nueva, PINs de prueba y reloj fijo (martes 8-dic, 19:00 en Madrid). */
function entorno({ ahora = '2026-12-08T18:00:00Z', pins = true } = {}) {
  const env = {
    DB: crearD1(),
    ORIGEN_PERMITIDO: 'https://daek77.github.io',
    RELOJ: () => new Date(ahora),
    ...(pins ? { PIN_EQUIPO: '1111', PIN_ADMIN: '9999' } : {}),
  };
  const ip = `10.0.0.${++ipContador}`; // cada test con su IP para no chocar con el límite de peticiones
  const pedir = async (metodo, ruta, { pin, cuerpo, origen } = {}) => {
    const headers = { 'CF-Connecting-IP': ip };
    if (pin) headers['X-PIN'] = pin;
    if (origen) headers.Origin = origen;
    if (cuerpo) headers['Content-Type'] = 'application/json';
    const res = await worker.fetch(new Request(`https://api.test${ruta}`, {
      method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    }), env);
    return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
  };
  const accion = (pin, tipo, datos, fecha) => pedir('POST', '/accion', { pin, cuerpo: { tipo, datos, fecha } });
  const contar = () => env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM eventos').get().n;
  return { env, pedir, accion, contar };
}

const ADMIN = '9999', EQUIPO = '1111';

test('hoyMadrid usa la hora de Madrid, no UTC', () => {
  assert.equal(hoyMadrid(new Date('2026-12-06T23:30:00Z')), '2026-12-07');
  assert.equal(hoyMadrid(new Date('2026-12-06T22:30:00Z')), '2026-12-06');
});

test('GET /estado siembra la base de datos una sola vez', async () => {
  const t = entorno();
  const r = await t.pedir('GET', '/estado');
  assert.equal(r.status, 200);
  assert.equal(r.body.nombre, 'Mopi');
  assert.equal(r.body.estado.economia.monedas, 10);
  assert.equal(r.body.estado.reto.objetivo, 90);
  await t.pedir('GET', '/estado');
  assert.equal(t.contar(), 4);
});

test('dos primeras visitas a la vez no duplican la semilla', async () => {
  const t = entorno();
  const rs = await Promise.all([t.pedir('GET', '/estado'), t.pedir('GET', '/estado'), t.pedir('GET', '/estado')]);
  assert.deepEqual(rs.map(r => r.status), [200, 200, 200]);
  assert.equal(t.contar(), 4);
});

test('sin PIN o con PIN incorrecto: 401', async () => {
  const t = entorno();
  assert.equal((await t.accion(undefined, 'compra', { item: 'galleta' })).status, 401);
  assert.equal((await t.accion('0000', 'compra', { item: 'galleta' })).status, 401);
  assert.equal((await t.pedir('GET', '/rol', { pin: '0000' })).status, 401);
});

test('GET /rol distingue equipo y admin', async () => {
  const t = entorno();
  assert.equal((await t.pedir('GET', '/rol', { pin: EQUIPO })).body.rol, 'equipo');
  assert.equal((await t.pedir('GET', '/rol', { pin: ADMIN })).body.rol, 'admin');
});

test('sin PINs configurados en el servidor: 500 con un mensaje claro', async () => {
  const t = entorno({ pins: false });
  const r = await t.accion('1111', 'compra', { item: 'galleta' });
  assert.equal(r.status, 500);
  assert.match(r.body.error, /PINs/);
});

test('el equipo no puede registrar días (403); el admin sí', async () => {
  const t = entorno();
  assert.equal((await t.accion(EQUIPO, 'registro_dia', { mpos: 3 }, '2026-12-07')).status, 403);
  const r = await t.accion(ADMIN, 'registro_dia', { mpos: 3 }, '2026-12-07');
  assert.equal(r.status, 200);
  assert.equal(r.body.estado.mascota.xp, 3);
  assert.equal(r.body.estado.mascota.etapa_nombre, 'Cría');
});

test('no se registran días anteriores al inicio del juego ni futuros', async () => {
  const t = entorno();
  const antes = await t.accion(ADMIN, 'registro_dia', { mpos: 2 }, '2026-12-06');
  assert.equal(antes.status, 422);
  assert.match(antes.body.error, /progreso inicial/);
  const futuro = await t.accion(ADMIN, 'registro_dia', { mpos: 2 }, '2026-12-09');
  assert.equal(futuro.status, 422);
});

test('compra del equipo: valida saldo y descuenta monedas', async () => {
  const t = entorno();
  assert.equal((await t.accion(EQUIPO, 'compra', { item: 'gorra' })).status, 422);
  await t.accion(ADMIN, 'registro_dia', { mpos: 6 }, '2026-12-07');
  const r = await t.accion(EQUIPO, 'compra', { item: 'gorra' });
  assert.equal(r.status, 200);
  assert.equal(r.body.estado.economia.monedas, 10 + 6 - 15);
  assert.ok(r.body.estado.armario.includes('gorra'));
});

test('el equipo siempre actúa en la fecha de hoy aunque envíe otra', async () => {
  const t = entorno();
  await t.accion(EQUIPO, 'compra', { item: 'galleta' }, '2026-12-07');
  const fila = t.env.DB.sqlite.prepare("SELECT fecha FROM eventos WHERE tipo = 'compra'").get();
  assert.equal(fila.fecha, '2026-12-08');
});

test('solo se guardan los campos esperados (nada de texto libre extra)', async () => {
  const t = entorno();
  await t.accion(EQUIPO, 'compra', { item: 'galleta', comprador: 'alguien' });
  const fila = t.env.DB.sqlite.prepare("SELECT datos FROM eventos WHERE tipo = 'compra'").get();
  assert.deepEqual(JSON.parse(fila.datos), { item: 'galleta' });
});

test('dos compras a la vez con saldo para una sola: solo una entra', async () => {
  const t = entorno();
  await t.accion(ADMIN, 'registro_dia', { mpos: 6 }, '2026-12-07'); // 16 monedas: da para una gorra (15)
  const [a, b] = await Promise.all([
    t.accion(EQUIPO, 'compra', { item: 'gorra' }),
    t.accion(EQUIPO, 'compra', { item: 'pajarita' }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 422]);
  assert.equal(t.env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM eventos WHERE tipo = 'compra'").get().n, 1);
});

test('equipar: solo lo que está en el armario y en su hueco', async () => {
  const t = entorno();
  assert.equal((await t.accion(EQUIPO, 'equipar', { hueco: 'cabeza', item: 'gorra' })).status, 422);
  await t.accion(ADMIN, 'registro_dia', { mpos: 6 }, '2026-12-07');
  await t.accion(EQUIPO, 'compra', { item: 'gorra' });
  assert.equal((await t.accion(EQUIPO, 'equipar', { hueco: 'cara', item: 'gorra' })).status, 422);
  const r = await t.accion(EQUIPO, 'equipar', { hueco: 'cabeza', item: 'gorra' });
  assert.equal(r.body.estado.mascota.equipado.cabeza, 'gorra');
  const q = await t.accion(EQUIPO, 'equipar', { hueco: 'cabeza', item: null });
  assert.equal(q.body.estado.mascota.equipado.cabeza, null);
});

test('anular un evento lo deshace; no se puede anular dos veces', async () => {
  const t = entorno();
  await t.accion(ADMIN, 'registro_dia', { mpos: 5 }, '2026-12-07');
  const { body } = await t.pedir('GET', '/eventos', { pin: ADMIN });
  const id = body.eventos.find(e => e.tipo === 'registro_dia').id;
  const r = await t.accion(ADMIN, 'anular', { evento_id: id });
  assert.equal(r.body.estado.mascota.xp, 0);
  assert.equal((await t.accion(ADMIN, 'anular', { evento_id: id })).status, 422);
});

test('/eventos es solo para admin', async () => {
  const t = entorno();
  assert.equal((await t.pedir('GET', '/eventos', { pin: EQUIPO })).status, 403);
  assert.equal((await t.pedir('GET', '/eventos', { pin: ADMIN })).status, 200);
});

test('retos: crear con datos válidos y editar el progreso inicial', async () => {
  const t = entorno();
  const malo = await t.accion(ADMIN, 'reto_crear', { id: 'Reto Malo', nombre: 'x', inicio: '2027-01-06', fin: '2027-03-31', objetivo: 100, progreso_inicial: 0 });
  assert.equal(malo.status, 422);
  const bueno = await t.accion(ADMIN, 'reto_crear', { id: 'q1', nombre: 'Primer trimestre', inicio: '2027-01-06', fin: '2027-03-31', objetivo: 100, progreso_inicial: 0 });
  assert.equal(bueno.status, 200);
  assert.equal(bueno.body.estado.retos.length, 2);
  // el caso real: sumar los mPOS del domingo al progreso inicial del Reto 90
  const r = await t.accion(ADMIN, 'reto_editar', { id: 'reto90', progreso_inicial: 43 });
  assert.equal(r.status, 200);
  assert.equal(r.body.estado.reto.progreso, 43);
});

test('cierres: el admin puede añadir y quitar días cerrados', async () => {
  const t = entorno();
  let r = await t.accion(ADMIN, 'cierre', { fecha: '2026-12-24' });
  assert.ok(r.body.estado.cierres.includes('2026-12-24'));
  r = await t.accion(ADMIN, 'apertura', { fecha: '2026-12-24' });
  assert.ok(!r.body.estado.cierres.includes('2026-12-24'));
});

test('CORS: solo responde al origen de la web (y a localhost para desarrollo)', async () => {
  const t = entorno();
  const ok = await t.pedir('GET', '/estado', { origen: 'https://daek77.github.io' });
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), 'https://daek77.github.io');
  const local = await t.pedir('GET', '/estado', { origen: 'http://localhost:8080' });
  assert.equal(local.headers.get('Access-Control-Allow-Origin'), 'http://localhost:8080');
  const otro = await t.pedir('GET', '/estado', { origen: 'https://otra-web.com' });
  assert.equal(otro.headers.get('Access-Control-Allow-Origin'), null);
});

test('ruta desconocida: 404', async () => {
  assert.equal((await entorno().pedir('GET', '/nada')).status, 404);
});
