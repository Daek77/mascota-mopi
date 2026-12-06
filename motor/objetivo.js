// Objetivo semanal a partir de los retos (SPEC §3.3).
// Es una función pura: solo depende de registros, retos y cierres, no del resto del juego.

import { aDia, domingoDe, diasAbiertos } from './fechas.js';

/** mPOS registrados en [desde, hasta]. `registros` es un Map dia -> mpos. */
export function sumaRegistros(registros, desde, hasta) {
  let s = 0;
  for (const [d, n] of registros) if (d >= desde && d <= hasta) s += n;
  return s;
}

/** Progreso de un reto contando registros hasta `hasta` (incluido). */
export function progresoReto(reto, registros, inicioJuego, hasta) {
  const desde = Math.max(aDia(reto.inicio), inicioJuego);
  const fin = Math.min(aDia(reto.fin), hasta);
  return reto.progreso_inicial + (fin >= desde ? sumaRegistros(registros, desde, fin) : 0);
}

/** Reto que cubre un día (el primero creado si se solapan). */
export function retoDelDia(dia, retos) {
  return retos.find(r => dia >= aDia(r.inicio) && dia <= aDia(r.fin)) || null;
}

/**
 * Objetivo de la semana que empieza en `inicioSemana` (o en el inicio del juego si es más tarde).
 * Devuelve { objetivo, dias_abiertos: [...] }.
 */
export function objetivoSemana(inicioSemana, ctx) {
  const { registros, retos, cerrados, inicioJuego, eco } = ctx;
  const desde = Math.max(inicioSemana, inicioJuego);
  const hasta = domingoDe(inicioSemana);
  const dias = diasAbiertos(desde, hasta, cerrados);
  const { ritmo_minimo_diario: min, ritmo_por_defecto_diario: def } = eco.objetivo;

  const ritmoReto = new Map(); // ritmo de cada reto, calculado una vez al empezar la semana
  let total = 0;
  for (const d of dias) {
    const r = retoDelDia(d, retos);
    if (!r) { total += def; continue; }
    if (!ritmoReto.has(r.id)) {
      const pendiente = r.objetivo - progresoReto(r, registros, inicioJuego, desde - 1);
      const restantes = diasAbiertos(desde, aDia(r.fin), cerrados).length;
      ritmoReto.set(r.id, Math.max(pendiente / restantes, min));
    }
    total += ritmoReto.get(r.id);
  }
  // el epsilon evita que 12.000000001 por coma flotante se redondee a 13
  return { objetivo: Math.ceil(total - 1e-9), dias_abiertos: dias };
}
