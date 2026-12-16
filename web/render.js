// Dibuja a Mopi por capas en un canvas de 32×32 (SPEC §8).
// Cada pieza se pinta en (anclaje − pivote), en este orden:
export const ORDEN = ['fondo', 'espalda', 'cuerpo', 'traje', 'expresion', 'cuello', 'cara', 'cabeza', 'efectos'];

/** Sprite de un objeto puesto: los trajes tienen uno por etapa (sprite_0 … sprite_5). */
export const spriteDe = (item, etapa) => (item.por_etapa ? `${item.sprite}_${etapa}` : item.sprite);

const imagenes = new Map();
function cargar(nombre) {
  if (!imagenes.has(nombre)) {
    imagenes.set(nombre, new Promise((ok, ko) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ko(new Error(`No se pudo cargar el sprite ${nombre}`));
      img.src = `sprites/${nombre}.png`;
    }));
  }
  return imagenes.get(nombre);
}

/** Lista ordenada de piezas {sprite, x, y} para el estado de la mascota. */
export function piezas(mascota, especie, tienda) {
  const etapa = especie.etapas[mascota.etapa];
  const anc = etapa.anclajes;
  const capas = Object.fromEntries(ORDEN.map(c => [c, []]));
  const poner = (capa, sprite, pivote, anclaje) =>
    capas[capa].push({ sprite, x: anclaje[0] - pivote[0], y: anclaje[1] - pivote[1] });

  poner('cuerpo', etapa.sprite, [0, 0], [0, 0]);
  const cara = especie.caras[mascota.expresion] || especie.caras.normal;
  poner('expresion', cara.sprite, cara.pivote, anc[cara.anclaje]);
  for (const [hueco, id] of Object.entries(mascota.equipado || {})) {
    const item = id && tienda.find(i => i.id === id);
    if (item?.sprite) poner(hueco, spriteDe(item, mascota.etapa), item.pivote, anc[hueco]);
  }
  for (const ef of especie.efectos[mascota.salud] || []) poner('efectos', ef.sprite, ef.pivote, anc[ef.anclaje]);
  return ORDEN.flatMap(c => capas[c]);
}

/** Pinta la mascota en el canvas (32×32; el CSS la amplía sin suavizar). */
export async function dibujar(canvas, mascota, especie, tienda) {
  const lista = piezas(mascota, especie, tienda);
  const imgs = await Promise.all(lista.map(p => cargar(p.sprite).catch(() => null)));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  lista.forEach((p, i) => { if (imgs[i]) ctx.drawImage(imgs[i], p.x, p.y); });
}

/** Dibuja un objeto suelto, centrado y ampliado (miniaturas de la tienda y el armario). */
export async function dibujarObjeto(canvas, item) {
  const nombre = item?.icono || item?.sprite;   // los trajes usan un icono recortado
  if (!nombre) return;
  const img = await cargar(nombre).catch(() => null);
  if (!img) return;
  // el lienzo se ajusta al objeto (cuadrado + 1 px de margen) para que la miniatura se vea grande
  const lado = Math.max(img.width, img.height) + 2;
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.floor((lado - img.width) / 2), Math.floor((lado - img.height) / 2));
}

// ---------------------------------------------------------------------------
// Animación (pantalla de inicio). Pixel art "de verdad": todo se mueve a saltos
// de 1 píxel, a ~12 fotogramas por segundo, como un tamagotchi.
// ---------------------------------------------------------------------------
export const PANTALLA = { ancho: 48, alto: 38 };   // lienzo lógico de la pantalla
const TICK = 85;                                    // ms por fotograma
const SALTO = [-2, -4, -5, -5, -4, -2, 0];           // altura en cada fotograma de un salto
const BALANCEO = [1, 1, 0, -1, -1, 0, 1, 0, -1, 0];  // huevo
const azar = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/** Compone a Mopi en un lienzo de 32×32 aparte (se recompone solo si cambia algo). */
async function componer(mascota, especie, tienda, cara) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  await dibujar(c, cara ? { ...mascota, expresion: cara } : mascota, especie, tienda);
  return c;
}

/**
 * Anima a Mopi en `canvas`. Devuelve { actualizar(mascota), tocar(), parar() }.
 * El comportamiento depende del estado: feliz pasea y salta, normal pasea despacio,
 * triste apenas se mueve, enferma tiembla y el huevo se balancea. Siempre respira y parpadea.
 */
export function animar(canvas, mascota, especie, tienda) {
  const { ancho: W, alto: H } = PANTALLA;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const suelo = H - 33;            // y del lienzo de 32 cuando está en el suelo
  const maxX = W - 32;

  let m = mascota, normal = null, parpado = null, corazon = null;
  let x = Math.floor(maxX / 2), destino = x, mira = 1;
  let t = 0, respira = 0, salto = -1, balanceo = -1, tiembla = 0, parpadeo = 0;
  let proxParpadeo = azar(20, 50), corazones = [];
  let temporizador = null, vivo = true;

  async function preparar() {
    [normal, parpado] = await Promise.all([componer(m, especie, tienda), componer(m, especie, tienda, 'parpadeo')]);
    if (!corazon && especie.animacion?.corazon) {
      corazon = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `sprites/${especie.animacion.corazon}.png`; });
    }
  }

  function modo() {
    if (m.etapa === 0) return 'huevo';
    if (m.salud !== 'sana') return 'enfermo';
    return m.animo; // feliz | normal | triste
  }

  function paso() {
    t++;
    const md = modo();
    // respiración: 1 píxel arriba/abajo (más lenta si está triste o enfermo)
    const ritmo = md === 'triste' || md === 'enfermo' ? 12 : 7;
    if (t % ritmo === 0) respira = respira ? 0 : 1;
    // parpadeo (el huevo también: tiene carita)
    if (parpadeo > 0) parpadeo--;
    else if (--proxParpadeo <= 0) { parpadeo = 2; proxParpadeo = azar(25, 60); }

    if (salto >= 0) { salto++; if (salto >= SALTO.length) salto = -1; }
    if (md === 'huevo') {
      if (balanceo >= 0) { balanceo++; if (balanceo >= BALANCEO.length) balanceo = -1; }
      else if (Math.random() < 1 / 45) balanceo = 0;
    } else if (md === 'enfermo') {
      if (tiembla > 0) tiembla--; else if (Math.random() < 1 / 40) tiembla = 8;
    } else if (salto < 0) {
      // pasear: elegir un destino y avanzar 1 píxel cada N fotogramas
      const cada = { feliz: 2, normal: 4, triste: 12 }[md];
      if (x === destino && Math.random() < (md === 'triste' ? 1 / 80 : 1 / 25)) destino = azar(0, maxX);
      if (x !== destino && t % cada === 0) { mira = Math.sign(destino - x); x += mira; }
      if (md === 'feliz' && x === destino && Math.random() < 1 / 50) salto = 0;
    }
    corazones = corazones.map(c => ({ ...c, y: c.y - 1, vida: c.vida - 1 })).filter(c => c.vida > 0);
    pintar();
  }

  function pintar() {
    if (!normal) return;
    const md = modo();
    let dx = x, dy = suelo;
    if (salto >= 0) dy += SALTO[salto];
    else if (md === 'triste') dy += 1;                 // un poco "hundido"
    dy += respira && salto < 0 ? 1 : 0;
    if (balanceo >= 0) dx += BALANCEO[balanceo];
    if (tiembla > 0) dx += tiembla % 2 ? 1 : -1;

    ctx.clearRect(0, 0, W, H);
    // sombra en el suelo: más pequeña cuanto más alto salta
    const alto = salto >= 0 ? -SALTO[salto] : 0;
    ctx.fillStyle = 'rgba(43,33,64,.18)';
    const sw = 16 - alto * 2;
    ctx.fillRect(Math.round(dx + 16 - sw / 2), H - 3, sw, 2);

    const img = parpadeo > 0 ? parpado : normal;
    if (mira < 0) {           // mirar hacia la izquierda: espejo horizontal
      ctx.save(); ctx.translate(dx + 32, dy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore();
    } else ctx.drawImage(img, dx, dy);
    for (const c of corazones) if (corazon) ctx.drawImage(corazon, Math.round(c.x), Math.round(c.y));
  }

  function bucle() {
    if (!vivo) return;
    paso();
    temporizador = setTimeout(bucle, TICK);
  }

  preparar().then(() => { pintar(); if (!quieto) bucle(); });

  return {
    async actualizar(nueva) { m = nueva; await preparar(); pintar(); },
    tocar() {
      if (modo() === 'huevo') balanceo = 0;
      else if (salto < 0) salto = 0;
      corazones.push({ x: x + 12 + azar(-3, 3), y: suelo - 2, vida: 14 });
      if (quieto) pintar();
    },
    parar() { vivo = false; clearTimeout(temporizador); },
  };
}
