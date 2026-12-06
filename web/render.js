// Dibuja a Mopi por capas en un canvas de 32×32 (SPEC §8).
// Cada pieza se pinta en (anclaje − pivote), en este orden:
export const ORDEN = ['fondo', 'espalda', 'cuerpo', 'expresion', 'cuello', 'cara', 'cabeza', 'efectos'];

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
    if (item?.sprite) poner(hueco, item.sprite, item.pivote, anc[hueco]);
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
  if (!item?.sprite) return;
  const img = await cargar(item.sprite).catch(() => null);
  if (!img) return;
  // el lienzo se ajusta al objeto (cuadrado + 1 px de margen) para que la miniatura se vea grande
  const lado = Math.max(img.width, img.height) + 2;
  canvas.width = canvas.height = lado;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.floor((lado - img.width) / 2), Math.floor((lado - img.height) / 2));
}
