// Ánimo diario (SPEC §3.5).

const ESCALA = ['triste', 'normal', 'feliz'];

/**
 * @param semanaMpos mPOS hechos en la semana hasta ahora
 * @param objetivo objetivo de la semana
 * @param transcurridos días abiertos de la semana ya cerrados
 * @param totales días abiertos de la semana
 * @param alegre ¿hay alegría activa por comida o juguetes?
 */
export function animoDe({ semanaMpos, objetivo, transcurridos, totales, alegre }, eco) {
  let i = 1; // normal
  if (transcurridos > 0 && totales > 0) {
    const esperado = objetivo * transcurridos / totales;
    const ritmo = esperado > 0 ? semanaMpos / esperado : 1;
    i = ritmo >= eco.animo.umbral_feliz ? 2 : ritmo >= eco.animo.umbral_normal ? 1 : 0;
  }
  if (alegre) i = Math.min(i + 1, 2);
  return ESCALA[i];
}

export function expresionDe(animo, salud) {
  return salud === 'grave' ? 'grave' : salud === 'enferma' ? 'enfermo' : animo;
}
