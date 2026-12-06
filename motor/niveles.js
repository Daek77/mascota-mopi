// XP -> nivel -> etapa de evolución.

/** XP acumulada necesaria para llegar al nivel n: round(a * (n-1)^b) */
export function xpParaNivel(n, { a, b }) {
  return Math.round(a * Math.pow(n - 1, b));
}

/** Nivel alcanzado con una XP dada, y los límites del nivel actual y el siguiente. */
export function nivelDe(xp, curva) {
  let n = 1;
  while (xpParaNivel(n + 1, curva) <= xp) n++;
  return { nivel: n, xp_nivel_actual: xpParaNivel(n, curva), xp_siguiente: xpParaNivel(n + 1, curva) };
}

/** Índice de la etapa más alta cuyo nivel_minimo se ha alcanzado. */
export function etapaDe(nivel, especie) {
  let i = 0;
  especie.etapas.forEach((e, k) => { if (nivel >= e.nivel_minimo) i = k; });
  return i;
}
