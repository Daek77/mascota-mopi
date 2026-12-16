// Web de Mopi: pinta lo que devuelve la API. No calcula reglas del juego.
import { api, ErrorApi } from './api.js?v=__VERSION__';
import { dibujar, dibujarObjeto, animar, PANTALLA } from './render.js?v=__VERSION__';
import { TUTORIALES, pendientes, mostrarTutorial } from './tutoriales.js?v=__VERSION__';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 });
const fechaCorta = f => new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const EMOJI_ETAPA = ['🥚', '🐣', '🐥', '🐤', '🐲', '👑'];

// ---------- almacenamiento local (con try/catch: puede no estar disponible) ----------
const local = {
  leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  guardar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  borrar(k) { try { localStorage.removeItem(k); } catch { /* nada */ } },
};

// ---------- estado de la página ----------
let datos = null;          // { estado, tienda, especie, nombre, mensaje_chat }
let sinConexion = false;
let guardadoEn = null;
let pin = local.leer('mopi-pin');      // { pin, rol }

// ---------- utilidades de interfaz ----------
function toast(texto) {
  const t = $('toast');
  t.textContent = texto;
  t.classList.add('on');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('on'), 2600);
}

/** Diálogo propio (sin alert/confirm). Devuelve true si se acepta. */
function dialogo({ titulo, html = '', ok = 'Aceptar', cancelar = 'Cancelar', alAbrir }) {
  const d = $('dialogo');
  $('dialogo-titulo').textContent = titulo;
  $('dialogo-cuerpo').innerHTML = html;
  $('dialogo-ok').textContent = ok;
  $('dialogo-cancelar').textContent = cancelar;
  d.showModal();
  alAbrir?.(d);
  return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }));
}

/** Pide un PIN y comprueba su rol. `necesita`: 'equipo' (vale cualquiera) o 'admin'. */
async function conseguirPin(necesita = 'equipo') {
  if (pin && (necesita === 'equipo' || pin.rol === 'admin')) return pin.pin;
  const ok = await dialogo({
    titulo: necesita === 'admin' ? 'PIN de administración' : 'PIN del equipo',
    html: `<label>Escribe el PIN<input id="campo-pin" type="password" inputmode="numeric" autocomplete="off"></label>`,
    ok: 'Entrar',
    alAbrir: () => setTimeout(() => $('campo-pin')?.focus(), 50),
  });
  if (!ok) return null;
  const valor = $('campo-pin').value.trim();
  try {
    const { rol } = await api.rol(valor);
    if (necesita === 'admin' && rol !== 'admin') { toast('Ese PIN no es de administración'); return null; }
    pin = { pin: valor, rol };
    local.guardar('mopi-pin', pin);
    $('nav-admin').hidden = rol !== 'admin';
    return valor;
  } catch (e) {
    toast(e.status === 401 ? 'PIN incorrecto' : e.message);
    return null;
  }
}

/** Ejecuta una acción con PIN y repinta con el estado nuevo. */
async function hacer(tipo, datosAccion, { necesita = 'equipo', fecha, exito } = {}) {
  if (sinConexion) { toast('Sin conexión: inténtalo más tarde'); return false; }
  const p = await conseguirPin(necesita);
  if (!p) return false;
  try {
    const { estado } = await api.accion(p, tipo, datosAccion, fecha);
    datos.estado = estado;
    local.guardar('mopi-cache', { datos, en: Date.now() });
    pintarCabecera();
    await mostrarVista();
    if (exito) toast(exito);
    return true;
  } catch (e) {
    if (e.status === 401) { pin = null; local.borrar('mopi-pin'); }
    toast(e.message);
    return false;
  }
}

// ---------- carga de datos y modo sin conexión ----------
async function cargar() {
  try {
    datos = await api.estado();
    sinConexion = false;
    guardadoEn = Date.now();
    local.guardar('mopi-cache', { datos, en: guardadoEn });
  } catch (e) {
    const cache = local.leer('mopi-cache');
    if (!cache) throw e;
    datos = cache.datos;
    guardadoEn = cache.en;
    sinConexion = e instanceof ErrorApi && e.sinConexion;
  }
  const aviso = $('sin-conexion');
  aviso.hidden = !sinConexion;
  if (sinConexion) {
    const hora = new Date(guardadoEn).toLocaleString('es-ES', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    aviso.textContent = `Sin conexión con Mopi (los fines de semana puede ser el bloqueo del fútbol). Mostrando los datos del ${hora}.`;
  }
}

function pintarCabecera() {
  const { estado, nombre } = datos;
  $('nombre').textContent = nombre;
  $('chip-nivel').textContent = estado.mascota.nivel;
  $('chip-monedas').textContent = estado.economia.monedas;
  document.title = nombre;
}

// ---------- animación ----------
let animacion = null;
/** Escala la pantalla a un múltiplo entero de píxeles para que el pixel art se vea nítido. */
function ajustarPantalla() {
  const lienzo = $('lienzo'), caja = $('pantalla');
  if (!lienzo || !caja) return;
  const escala = Math.max(3, Math.floor((caja.clientWidth - 16) / PANTALLA.ancho));
  lienzo.style.width = `${PANTALLA.ancho * Math.min(escala, 8)}px`;
}
window.addEventListener('resize', ajustarPantalla);

// ---------- textos ----------
function frase(m, nombre) {
  if (m.salud === 'grave') return `${nombre} está muy malito… necesita ${m.dosis_pendientes} medicinas.`;
  if (m.salud === 'enferma') return `${nombre} no se encuentra bien. Necesita una medicina.`;
  if (m.etapa === 0) return m.animo === 'triste' ? 'El huevo está frío… ¡necesita mPOS para eclosionar!' : 'Algo se mueve dentro del huevo…';
  return {
    feliz: '¡Vamos genial esta semana!',
    normal: 'Vamos bien, pero quiero más mPOS.',
    triste: 'Tengo hambre de mPOS…',
  }[m.animo];
}

export function mensajeChat({ estado, mensaje_chat, nombre }) {
  const m = estado.mascota, ur = estado.ultimo_registro;
  const valores = {
    emoji: EMOJI_ETAPA[m.etapa] || '⭐',
    mpos_dia: ur ? ur.mpos : 0,
    monedas_dia: ur ? num(ur.monedas) : 0,
    semana_mpos: estado.semana.mpos,
    semana_objetivo: estado.semana.objetivo,
    reto_progreso: estado.reto ? estado.reto.progreso : '-',
    reto_objetivo: estado.reto ? estado.reto.objetivo : '-',
    multiplicador: num(estado.economia.multiplicador),
    nivel: m.nivel,
  };
  let texto = mensaje_chat.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? '');
  const evo = ur && estado.evoluciones.find(e => e.fecha === ur.fecha);
  if (ur?.bonus) texto += `\n🍪 La galleta ha dado ${num(ur.bonus)} monedas extra`;
  if (evo) texto += `\n✨ ¡${nombre} ha evolucionado a ${evo.nombre}!`;
  if (m.salud !== 'sana') texto += `\n🤒 ${nombre} está ${m.salud === 'grave' ? 'grave' : 'enfermo'}: hace falta medicina en la web.`;
  return texto;
}

// ---------- vistas ----------
async function vistaInicio(v) {
  const { estado, especie, tienda, nombre } = datos;
  const m = estado.mascota, s = estado.semana, r = estado.reto, eco = estado.economia;
  const xpTramo = m.xp_siguiente - m.xp_nivel_actual;
  const pctXp = Math.min(100, ((m.xp - m.xp_nivel_actual) / xpTramo) * 100);
  const pctSemana = Math.min(100, (s.mpos / Math.max(1, s.objetivo)) * 100);
  const quedanSemana = s.dias_abiertos - s.dias_transcurridos;
  const maxCombo = 4;
  const medicina = tienda.find(i => i.tipo === 'medicina');

  v.innerHTML = `
    <section class="aparato">
      <div class="pantalla" id="pantalla"><canvas id="lienzo" role="img" aria-label="${esc(nombre)}, ${esc(m.etapa_nombre)}. Tócalo para saludar."></canvas></div>
      <p class="bocadillo">${esc(frase(m, nombre))}</p>
      <div class="etapa"><span class="pixel">${esc(m.etapa_nombre)}</span><span>Nivel ${m.nivel} · ${m.xp}/${m.xp_siguiente} XP</span></div>
      <div class="barra-prog xp" style="margin-top:6px"><i style="width:${pctXp}%"></i></div>
    </section>

    <div class="rejilla">
      <article class="tarjeta ancha">
        <div class="etiqueta">Esta semana</div>
        <div class="cifra">${s.mpos}<small> / ${s.objetivo} mPOS</small></div>
        <div class="barra-prog ${s.mpos >= s.objetivo ? 'ok' : ''}" style="margin-top:8px"><i style="width:${pctSemana}%"></i></div>
        <p>${s.mpos >= s.objetivo ? '¡Objetivo cumplido! El combo subirá el domingo.'
          : `Faltan ${s.objetivo - s.mpos} · quedan ${quedanSemana} ${quedanSemana === 1 ? 'día' : 'días'}`}</p>
      </article>

      <article class="tarjeta">
        <div class="etiqueta">Combo</div>
        <div class="cifra">x${num(eco.multiplicador)}</div>
        <div class="puntos" aria-label="Nivel de combo ${eco.combo} de ${maxCombo}">${Array.from({ length: maxCombo }, (_, i) => `<i class="${i < eco.combo ? 'on' : ''}"></i>`).join('')}</div>
        <p>${estado.hoy_bonus_monedas ? `Hoy +${num(estado.hoy_bonus_monedas)} por la galleta 🍪` : 'Monedas por mPOS'}</p>
      </article>

      <article class="tarjeta ${m.salud !== 'sana' ? 'alerta' : ''}">
        <div class="etiqueta">Salud</div>
        <div class="cifra">${{ sana: 'Sano', enferma: 'Enfermo', grave: 'Grave' }[m.salud]}</div>
        ${m.salud === 'sana'
          ? `<p>${m.semanas_fallidas ? `${m.semanas_fallidas} semana sin cumplir: ¡cuidado!` : 'Todo en orden'}</p>`
          : `<p>Faltan ${m.dosis_pendientes} ${m.dosis_pendientes === 1 ? 'medicina' : 'medicinas'}</p>
             <button id="curar" class="mini" style="margin-top:8px" ${sinConexion ? 'disabled' : ''}>Dar medicina (${medicina?.precio ?? '?'} ●)</button>`}
      </article>

      ${r ? `<article class="tarjeta ancha">
        <div class="etiqueta">${esc(r.nombre)} · hasta ${fechaCorta(r.fin)}</div>
        <div class="cifra">${r.progreso}<small> / ${r.objetivo} mPOS</small></div>
        <div class="barra-prog ${r.progreso >= r.objetivo ? 'ok' : ''}" style="margin-top:8px"><i style="width:${Math.min(100, r.progreso / r.objetivo * 100)}%"></i></div>
        <p>${r.progreso >= r.objetivo ? '¡Reto conseguido!'
          : `Faltan ${r.objetivo - r.progreso} en ${r.dias_abiertos_restantes} días abiertos`}</p>
      </article>` : ''}
    </div>`;

  $('curar')?.addEventListener('click', () => hacer('compra', { item: 'medicina' }, { exito: 'Medicina dada 💊' }));
  animacion = animar($('lienzo'), m, especie, tienda);
  ajustarPantalla();
  $('lienzo').addEventListener('click', () => animacion?.tocar());
  if (avisosListos) comprobarEvolucion();
}

function vistaHistorial(v) {
  const h = datos.estado.historial;
  v.innerHTML = `<h2>Historial</h2>
    <ul class="lista">${h.length ? h.slice(0, 60).map(e =>
      `<li><span>${esc(e.texto)}</span><span class="fecha">${fechaCorta(e.fecha)}</span></li>`).join('')
      : '<li>Todavía no ha pasado nada. ¡El juego empieza con el primer registro!</li>'}</ul>`;
}

// ---------- tienda ----------
const NOMBRE_HUECO = { cabeza: 'Cabeza', cara: 'Cara', cuello: 'Cuello', traje: 'Traje', espalda: 'Espalda', fondo: 'Fondo' };

/** Situación de un objeto para el equipo: se puede comprar o por qué no. */
function situacion(item) {
  const { estado } = datos;
  if (item.tipo === 'cosmetico' && estado.armario.includes(item.id)) return { clave: 'tiene', texto: 'En el armario' };
  if (item.nivel_minimo && estado.mascota.nivel < item.nivel_minimo) return { clave: 'bloqueado', texto: `Se desbloquea en el nivel ${item.nivel_minimo}` };
  if (item.tipo === 'medicina' && estado.mascota.dosis_pendientes === 0) return { clave: 'innecesario', texto: `${datos.nombre} está sano` };
  if (item.una_al_dia && estado.hoy_consumidos?.includes(item.id)) return { clave: 'innecesario', texto: 'Ya se ha comido una hoy' };
  if (estado.economia.monedas < item.precio) return { clave: 'caro', texto: `Faltan ${item.precio - estado.economia.monedas} monedas` };
  return { clave: 'ok', texto: 'Disponible' };
}

function descripcion(item) {
  if (item.tipo === 'medicina') return 'Cura una dosis';
  if (item.tipo === 'consumible') {
    const partes = [`+${item.alegria} ${item.alegria === 1 ? 'día' : 'días'} de alegría`];
    if (item.bonus_monedas) partes.push(`+${num(item.bonus_monedas)} ${item.bonus_monedas === 1 ? 'moneda' : 'monedas'} por cada mPOS de hoy`);
    if (item.una_al_dia) partes.push('una al día');
    return partes.join(' · ');
  }
  return NOMBRE_HUECO[item.hueco];
}

async function abrirProducto(item) {
  const { estado, especie, tienda } = datos;
  const sit = situacion(item);
  const probar = item.tipo === 'cosmetico';
  const puede = sit.clave === 'ok' && !sinConexion;
  const ok = await dialogo({
    titulo: `${item.nombre} · ${item.precio} ●`,
    html: `${probar ? '<canvas id="previa" class="vista-previa" width="32" height="32"></canvas>' : ''}
      <p>${esc(descripcion(item))}. ${sit.clave === 'ok' ? '' : `<b>${esc(sit.texto)}.</b>`}</p>
      ${probar && sit.clave !== 'tiene' ? '<p class="etiqueta">Así le quedaría a Mopi.</p>' : ''}`,
    ok: puede ? 'Comprar' : 'Vale',
    cancelar: puede ? 'Ahora no' : 'Cerrar',
    alAbrir: () => {
      if (probar) dibujar($('previa'), { ...estado.mascota, equipado: { ...estado.mascota.equipado, [item.hueco]: item.id } }, especie, tienda);
    },
  });
  if (!ok || !puede) return;
  const comprado = await hacer('compra', { item: item.id }, { exito: `¡Comprado: ${item.nombre}!` });
  // un cosmético recién comprado se pone directamente
  if (comprado && item.tipo === 'cosmetico') await hacer('equipar', { hueco: item.hueco, item: item.id });
}

async function vistaTienda(v) {
  const { estado, tienda } = datos;
  const nuevos = new Set(articulosNuevos());
  marcarTiendaVista();
  const grupos = [
    ['Cuidados', tienda.filter(i => i.tipo !== 'cosmetico')],
    ['Gorros y sombreros', tienda.filter(i => i.hueco === 'cabeza')],
    ['Trajes', tienda.filter(i => i.hueco === 'traje')],
    ['Complementos', tienda.filter(i => ['cara', 'cuello', 'espalda'].includes(i.hueco))],
    ['Fondos', tienda.filter(i => i.hueco === 'fondo')],
  ].filter(([, items]) => items.length);
  v.innerHTML = `
    <div class="saldo"><h2>Tienda</h2><span class="cifra"><span style="color:var(--moneda-osc)">●</span> ${estado.economia.monedas}</span></div>
    <p class="etiqueta">Cada mPOS da ${num(estado.economia.multiplicador)} ${estado.economia.multiplicador === 1 ? 'moneda' : 'monedas'}. Toca un objeto para verlo.</p>
    ${grupos.map(([titulo, items]) => `
      <section class="seccion"><h3>${titulo}</h3><div class="productos">${items.map(it => {
        const sit = situacion(it);
        return `<button class="producto" data-item="${esc(it.id)}" data-estado="${sit.clave}">
          <canvas width="32" height="32" data-icono="${esc(it.id)}"></canvas>
          ${nuevos.has(it.id) ? '<span class="etiqueta-nuevo">Nuevo</span>' : ''}
          <span class="nombre">${esc(it.nombre)}</span>
          <span class="precio"><span class="ico">●</span> ${it.precio}</span>
          <span class="estado">${esc(sit.clave === 'ok' ? descripcion(it) : sit.texto)}</span>
        </button>`;
      }).join('')}</div></section>`).join('')}`;
  v.querySelectorAll('[data-item]').forEach(b => b.addEventListener('click', () => abrirProducto(tienda.find(i => i.id === b.dataset.item))));
  await Promise.all([...v.querySelectorAll('[data-icono]')].map(c => dibujarObjeto(c, tienda.find(i => i.id === c.dataset.icono))));
}

// ---------- novedades de la tienda (regla del proyecto: avisar de artículos nuevos) ----------
// Cada móvil recuerda qué artículos ha visto. La primera visita no avisa: el tutorial ya presenta la tienda.
function articulosNuevos() {
  const vistos = local.leer('mopi-tienda-vista');
  if (!vistos) return [];
  return datos.tienda.map(i => i.id).filter(id => !vistos.includes(id));
}
function marcarTiendaVista() {
  local.guardar('mopi-tienda-vista', datos.tienda.map(i => i.id));
  document.querySelector('.nav a[data-vista="tienda"]')?.classList.remove('novedad');
}
async function avisarNovedades() {
  if (!local.leer('mopi-tienda-vista')) { marcarTiendaVista(); return; }
  const nuevos = articulosNuevos();
  document.querySelector('.nav a[data-vista="tienda"]')?.classList.toggle('novedad', nuevos.length > 0);
  const avisados = local.leer('mopi-tienda-avisada') || [];
  const sinAvisar = nuevos.filter(id => !avisados.includes(id));
  if (!sinAvisar.length) return;
  local.guardar('mopi-tienda-avisada', [...new Set([...avisados, ...sinAvisar])]);
  const items = sinAvisar.map(id => datos.tienda.find(i => i.id === id)).filter(Boolean);
  const visibles = items.slice(0, 8), resto = items.length - visibles.length;
  const ver = await dialogo({
    titulo: '¡Novedades en la tienda!',
    html: `<p>${items.length === 1 ? 'Ha llegado algo nuevo' : `Han llegado ${items.length} cosas nuevas`} para ${esc(datos.nombre)}:</p>
      <div class="novedades">${visibles.map(i => `<span><canvas width="32" height="32" data-nuevo="${esc(i.id)}"></canvas>${esc(i.nombre)}</span>`).join('')}</div>
      ${resto > 0 ? `<p style="text-align:center">…y ${resto} más.</p>` : ''}`,
    ok: 'Ver la tienda', cancelar: 'Luego',
    alAbrir: d => d.querySelectorAll('[data-nuevo]').forEach(c => dibujarObjeto(c, datos.tienda.find(i => i.id === c.dataset.nuevo))),
  });
  if (ver) location.hash = '#tienda';
}

// ---------- tutoriales (regla del proyecto: cada función nueva trae el suyo) ----------
async function tutorialesPendientes() {
  const vistos = local.leer('mopi-tutoriales') || [];
  // primera visita: la bienvenida ya lo explica todo, los tutoriales de novedades anteriores se dan por vistos
  if (!vistos.includes('bienvenida')) {
    await mostrarTutorial(TUTORIALES[0], datos);
    local.guardar('mopi-tutoriales', TUTORIALES.map(t => t.id));
    return;
  }
  for (const t of pendientes(vistos)) {
    await mostrarTutorial(t, datos);
    vistos.push(t.id);
    local.guardar('mopi-tutoriales', vistos);
  }
}
$('ver-tutorial').addEventListener('click', () => { if (datos) mostrarTutorial(TUTORIALES[0], datos); });

// ---------- armario ----------
async function vistaArmario(v) {
  const { estado, especie, tienda } = datos;
  const m = estado.mascota;
  const propios = tienda.filter(i => estado.armario.includes(i.id));
  const huecos = Object.keys(NOMBRE_HUECO).filter(h => propios.some(i => i.hueco === h));
  v.innerHTML = `
    <h2>Armario</h2>
    <canvas id="armario-mopi" class="vista-previa" width="32" height="32" role="img" aria-label="Mopi con lo que lleva puesto"></canvas>
    ${propios.length ? `<p class="etiqueta" style="text-align:center">Toca una prenda para ponérsela o quitársela.</p>
      <div class="huecos">${huecos.map(h => `
        <section><h3>${NOMBRE_HUECO[h]}</h3><div class="hueco-items">${propios.filter(i => i.hueco === h).map(it => `
          <button class="prenda" data-hueco="${h}" data-prenda="${esc(it.id)}" aria-pressed="${m.equipado[h] === it.id}" ${sinConexion ? 'disabled' : ''}>
            <canvas width="32" height="32" data-icono="${esc(it.id)}"></canvas>${esc(it.nombre)}</button>`).join('')}
        </div></section>`).join('')}</div>`
      : `<p style="text-align:center">Todavía no hay nada en el armario.</p>
         <p style="text-align:center"><a class="boton" href="#tienda" style="display:inline-grid;place-items:center;text-decoration:none">Ir a la tienda</a></p>`}`;
  v.querySelectorAll('[data-prenda]').forEach(b => b.addEventListener('click', () => {
    const puesto = b.getAttribute('aria-pressed') === 'true';
    hacer('equipar', { hueco: b.dataset.hueco, item: puesto ? null : b.dataset.prenda });
  }));
  await Promise.all([
    dibujar($('armario-mopi'), m, especie, tienda),
    ...[...v.querySelectorAll('[data-icono]')].map(c => dibujarObjeto(c, tienda.find(i => i.id === c.dataset.icono))),
  ]);
}

// ---------- panel de administración ----------
function resumenEvento(e) {
  const d = e.datos, t = datos.tienda;
  switch (e.tipo) {
    case 'registro_dia': return `Registro: ${d.mpos} mPOS`;
    case 'compra': return `Compra: ${t.find(i => i.id === d.item)?.nombre || d.item}`;
    case 'equipar': return d.item ? `Equipar ${t.find(i => i.id === d.item)?.nombre || d.item}` : `Quitar (${d.hueco})`;
    case 'reto_crear': return `Nuevo reto: ${d.nombre}`;
    case 'reto_editar': return `Editar reto ${d.id}`;
    case 'cierre': return `Cierre ${d.fecha}`;
    case 'apertura': return `Apertura ${d.fecha}`;
    case 'ajuste_monedas': return `Ajuste ${d.cuartos / 4} monedas: ${d.motivo}`;
    case 'anular': return `Anula el evento #${d.evento_id}`;
    default: return e.tipo;
  }
}

async function vistaAdmin(v) {
  if (!pin || pin.rol !== 'admin') {
    v.innerHTML = `<h2>Administración</h2><p>Esta parte es solo para quien registra los mPOS.</p><button id="entrar">Entrar con PIN</button>`;
    $('entrar').addEventListener('click', async () => { if (await conseguirPin('admin')) mostrarVista(); });
    return;
  }
  const { estado } = datos;
  const pendientes = estado.dias_pendientes;
  const fechaDefecto = pendientes[0] || estado.hoy;
  const sd = sinConexion ? 'disabled' : '';

  v.innerHTML = `
    <h2>Administración</h2>
    <section class="tarjeta">
      <h3>Registrar día</h3>
      ${pendientes.length ? `<p class="etiqueta">Días sin registrar:</p><div class="pendientes">${pendientes.map(f =>
        `<button class="mini secundario" data-pendiente="${f}">${fechaCorta(f)}</button>`).join('')}</div>` : ''}
      <form id="form-registro" class="seccion">
        <div class="fila">
          <label>Fecha<input type="date" id="reg-fecha" value="${fechaDefecto}" max="${estado.hoy}" required></label>
        </div>
        <label class="seccion">mPOS del día
          <div class="stepper"><button type="button" class="secundario" data-paso="-1" aria-label="Uno menos">−</button>
          <input type="number" id="reg-mpos" min="0" step="1" value="0" inputmode="numeric" required>
          <button type="button" class="secundario" data-paso="1" aria-label="Uno más">+</button></div>
        </label>
        <button class="seccion" ${sd}>Guardar registro</button>
      </form>
    </section>

    <section class="tarjeta seccion">
      <h3>Mensaje para el chat</h3>
      <div class="mensaje-chat" id="mensaje">${esc(mensajeChat(datos))}</div>
      <button id="copiar" class="seccion">Copiar mensaje</button>
    </section>

    <section class="tarjeta seccion">
      <h3>Retos</h3>
      <ul class="lista">${estado.retos.map(r => `
        <li class="reto"><div><b>${esc(r.nombre)}</b><br><span class="fecha">${fechaCorta(r.inicio)} → ${fechaCorta(r.fin)} · objetivo ${r.objetivo}</span></div>
        <div class="fila"><label>Progreso inicial<input type="number" min="0" value="${r.progreso_inicial}" data-reto="${esc(r.id)}"></label>
        <button class="mini secundario" data-guardar-reto="${esc(r.id)}" ${sd}>Guardar</button></div></li>`).join('')}</ul>
      <details class="seccion"><summary><b>Nuevo reto</b></summary>
        <form id="form-reto" class="seccion">
          <label>Nombre<input id="reto-nombre" maxlength="40" required placeholder="Primer trimestre"></label>
          <div class="fila seccion">
            <label>Inicio<input type="date" id="reto-inicio" required></label>
            <label>Fin<input type="date" id="reto-fin" required></label>
          </div>
          <div class="fila seccion">
            <label>Objetivo (mPOS)<input type="number" id="reto-objetivo" min="1" required></label>
            <label>Progreso inicial<input type="number" id="reto-inicial" min="0" value="0" required></label>
          </div>
          <button class="seccion" ${sd}>Crear reto</button>
        </form>
      </details>
    </section>

    <section class="tarjeta seccion">
      <h3>Días cerrados</h3>
      <div class="pendientes">${estado.cierres.map(f =>
        `<button class="mini secundario" data-abrir="${f}" title="Quitar cierre">${fechaCorta(f)} ✕</button>`).join('') || '<span class="fecha">Ninguno</span>'}</div>
      <form id="form-cierre" class="fila seccion">
        <label>Añadir cierre<input type="date" id="cierre-fecha" required></label>
        <button ${sd}>Añadir</button>
      </form>
    </section>

    <section class="tarjeta seccion">
      <h3>Ajustar monedas</h3>
      <form id="form-ajuste" class="fila">
        <label>Monedas (+/−)<input type="number" id="ajuste-monedas" step="1" required></label>
        <label>Motivo<input id="ajuste-motivo" maxlength="60" required placeholder="Corrección"></label>
        <button ${sd}>Aplicar</button>
      </form>
    </section>

    <section class="tarjeta seccion">
      <h3>Últimos eventos</h3>
      <p>Anular un evento lo deshace y se recalcula todo.</p>
      <ul class="lista" id="eventos"><li>Cargando…</li></ul>
    </section>

    <p class="seccion"><button class="secundario" id="salir">Cerrar sesión de admin</button></p>`;

  // registrar día
  v.querySelectorAll('[data-pendiente]').forEach(b => b.addEventListener('click', () => { $('reg-fecha').value = b.dataset.pendiente; $('reg-mpos').focus(); }));
  v.querySelectorAll('[data-paso]').forEach(b => b.addEventListener('click', () => {
    const i = $('reg-mpos'); i.value = Math.max(0, (parseInt(i.value, 10) || 0) + Number(b.dataset.paso));
  }));
  $('form-registro').addEventListener('submit', async e => {
    e.preventDefault();
    const fecha = $('reg-fecha').value, mpos = parseInt($('reg-mpos').value, 10);
    if (!Number.isInteger(mpos) || mpos < 0) return toast('Pon un número de mPOS válido');
    await hacer('registro_dia', { mpos }, { necesita: 'admin', fecha, exito: `Registrado: ${mpos} mPOS el ${fechaCorta(fecha)}` });
  });

  // mensaje para el chat
  $('copiar').addEventListener('click', async () => {
    const texto = mensajeChat(datos);
    try { await navigator.clipboard.writeText(texto); toast('Mensaje copiado'); }
    catch {
      const r = document.createRange(); r.selectNodeContents($('mensaje'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      toast('Selecciónalo y cópialo a mano');
    }
  });

  // retos
  v.querySelectorAll('[data-guardar-reto]').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.guardarReto;
    const valor = parseInt(v.querySelector(`[data-reto="${CSS.escape(id)}"]`).value, 10);
    hacer('reto_editar', { id, progreso_inicial: valor }, { necesita: 'admin', exito: 'Reto actualizado' });
  }));
  $('form-reto').addEventListener('submit', e => {
    e.preventDefault();
    const nombre = $('reto-nombre').value.trim();
    const id = nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) + '-' + Date.now().toString(36).slice(-4);
    hacer('reto_crear', {
      id, nombre, inicio: $('reto-inicio').value, fin: $('reto-fin').value,
      objetivo: parseInt($('reto-objetivo').value, 10), progreso_inicial: parseInt($('reto-inicial').value, 10),
    }, { necesita: 'admin', exito: 'Reto creado' });
  });

  // cierres
  v.querySelectorAll('[data-abrir]').forEach(b => b.addEventListener('click', async () => {
    if (await dialogo({ titulo: 'Quitar cierre', html: `<p>¿El ${esc(fechaCorta(b.dataset.abrir))} se abre?</p>`, ok: 'Sí, abrir' }))
      hacer('apertura', { fecha: b.dataset.abrir }, { necesita: 'admin', exito: 'Cierre quitado' });
  }));
  $('form-cierre').addEventListener('submit', e => {
    e.preventDefault();
    hacer('cierre', { fecha: $('cierre-fecha').value }, { necesita: 'admin', exito: 'Cierre añadido' });
  });

  // ajuste de monedas
  $('form-ajuste').addEventListener('submit', e => {
    e.preventDefault();
    const monedas = parseInt($('ajuste-monedas').value, 10);
    if (!monedas) return toast('El ajuste no puede ser 0');
    hacer('ajuste_monedas', { cuartos: monedas * 4, motivo: $('ajuste-motivo').value.trim() }, { necesita: 'admin', exito: 'Ajuste aplicado' });
  });

  $('salir').addEventListener('click', () => { pin = null; local.borrar('mopi-pin'); $('nav-admin').hidden = true; location.hash = '#inicio'; });

  // eventos (para anular)
  try {
    const { eventos } = await api.eventos(pin.pin);
    const anulados = new Set(eventos.filter(e => e.tipo === 'anular').map(e => e.datos.evento_id));
    $('eventos').innerHTML = eventos.slice(0, 40).map(e => `
      <li class="${anulados.has(e.id) ? 'anulado' : ''}"><span>#${e.id} · ${esc(resumenEvento(e))}<br><span class="fecha">${fechaCorta(e.fecha)}</span></span>
      ${e.tipo !== 'anular' && e.rol !== 'sistema' && !anulados.has(e.id) ? `<button class="mini peligro" data-anular="${e.id}" ${sd}>Anular</button>` : ''}</li>`).join('');
    v.querySelectorAll('[data-anular]').forEach(b => b.addEventListener('click', async () => {
      if (await dialogo({ titulo: `Anular #${b.dataset.anular}`, html: '<p>Se deshace este evento y se recalcula todo. Se puede volver a registrar después.</p>', ok: 'Anular' }))
        hacer('anular', { evento_id: Number(b.dataset.anular) }, { necesita: 'admin', exito: 'Evento anulado' });
    }));
  } catch (e) {
    $('eventos').innerHTML = `<li>${esc(e.message)}</li>`;
  }
}

// ---------- evolución (se enseña una vez por dispositivo) ----------
async function comprobarEvolucion() {
  const evo = datos.estado.evoluciones.at(-1);
  if (!evo) return;
  const clave = `${evo.fecha}-${evo.etapa}`;
  if (local.leer('mopi-evo-vista') === clave) return;
  local.guardar('mopi-evo-vista', clave);
  $('evolucion-texto').textContent = `Ahora es ${evo.nombre}.`;
  $('evolucion').hidden = false;
  await dibujar($('evolucion-canvas'), { ...datos.estado.mascota, etapa: evo.etapa }, datos.especie, datos.tienda);
}
$('evolucion-ok').addEventListener('click', () => { $('evolucion').hidden = true; });

// ---------- navegación por hash ----------
const VISTAS = { inicio: vistaInicio, tienda: vistaTienda, armario: vistaArmario, historial: vistaHistorial, admin: vistaAdmin };
async function mostrarVista() {
  const nombre = (location.hash.slice(1) || 'inicio');
  const vista = VISTAS[nombre] ? nombre : 'inicio';
  document.querySelectorAll('.nav a').forEach(a => a.toggleAttribute('aria-current', a.dataset.vista === vista));
  document.querySelectorAll('.nav a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
  if (vista === 'admin') $('nav-admin').hidden = false;
  animacion?.parar(); animacion = null;
  await VISTAS[vista]($('vista'));
}

async function iniciar() {
  $('nav-admin').hidden = pin?.rol !== 'admin';
  try {
    await cargar();
  } catch (e) {
    $('vista').innerHTML = `<p class="cargando">No se puede contactar con Mopi y no hay datos guardados en este móvil.<br>Si es fin de semana con fútbol, prueba en un rato.</p>
      <p style="text-align:center"><button onclick="location.reload()">Reintentar</button></p>`;
    return;
  }
  pintarCabecera();
  await mostrarVista();
  // orden al entrar: tutoriales pendientes, novedades de la tienda y, por último, la evolución
  await tutorialesPendientes();
  await avisarNovedades();
  avisosListos = true;
  if (location.hash === '' || location.hash === '#inicio') comprobarEvolucion();
}
let avisosListos = false;

window.addEventListener('hashchange', mostrarVista);
// al volver a la pestaña, refresca los datos
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && datos) { await cargar().catch(() => {}); pintarCabecera(); mostrarVista(); }
});
iniciar();
