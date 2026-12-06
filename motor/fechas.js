// Fechas de negocio como "días de época" (enteros) para evitar problemas de zona horaria.
// Un día de negocio es siempre una cadena "YYYY-MM-DD" (hora de Madrid, decidida fuera del motor).

const MS_DIA = 86400000;

/** "2026-12-07" -> número de días desde 1970-01-01 */
export function aDia(fecha) {
  const [y, m, d] = fecha.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_DIA);
}

/** número de día -> "2026-12-07" */
export function aFecha(dia) {
  return new Date(dia * MS_DIA).toISOString().slice(0, 10);
}

/** 0 = lunes … 6 = domingo */
export function diaSemana(dia) {
  // 1970-01-01 fue jueves (3 en base lunes=0)
  return ((dia % 7) + 7 + 3) % 7;
}

export function lunesDe(dia) {
  return dia - diaSemana(dia);
}

export function domingoDe(dia) {
  return lunesDe(dia) + 6;
}

/** ¿Abre ese día? `cerrados` es un Set de números de día. */
export function abierto(dia, cerrados) {
  return !cerrados.has(dia);
}

/** Días abiertos en [desde, hasta] (ambos incluidos). */
export function diasAbiertos(desde, hasta, cerrados) {
  const out = [];
  for (let d = desde; d <= hasta; d++) if (abierto(d, cerrados)) out.push(d);
  return out;
}
