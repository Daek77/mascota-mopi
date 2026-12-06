// Salud (SPEC §3.4). La salud se deriva de las dosis pendientes:
// 0 = sana, 1 = enferma, 2+ = grave. Nunca muere.

export function saludDe(dosis) {
  return dosis <= 0 ? 'sana' : dosis === 1 ? 'enferma' : 'grave';
}

/** Cierre de una semana: actualiza combo, semanas fallidas y dosis. Muta `s`. */
export function cerrarSemana(s, cumplida, eco) {
  const maxCombo = eco.combo.multiplicadores.length - 1;
  const sal = eco.salud;
  if (cumplida) {
    s.semanas_fallidas = 0;                       // no empeora, pero tampoco cura
    if (s.dosis === 0) s.combo = Math.min(s.combo + 1, maxCombo); // enferma: el combo no sube
  } else {
    s.combo = 0;
    s.semanas_fallidas++;
    if (s.semanas_fallidas >= sal.semanas_para_grave) s.dosis = sal.dosis_grave;
    else if (s.semanas_fallidas >= sal.semanas_para_enfermar) s.dosis = Math.max(s.dosis, sal.dosis_enferma);
  }
}

/** Dar una medicina. Muta `s`. */
export function darMedicina(s) {
  if (s.dosis <= 0) return;
  s.dosis--;
  if (s.dosis === 0) s.semanas_fallidas = 0;
}
