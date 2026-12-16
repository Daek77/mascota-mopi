// Casos de test del SPEC §10. Cada test lleva el número del caso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juego, LUNES } from './ayuda.js';

// ---------- XP, niveles y monedas ----------

test('1. juego nuevo: huevo, nivel 1, 10 monedas, combo 0, sana', () => {
  const e = juego().estado('2026-12-07');
  assert.equal(e.mascota.nivel, 1);
  assert.equal(e.mascota.xp, 0);
  assert.equal(e.mascota.etapa_nombre, 'Huevo');
  assert.equal(e.economia.monedas, 10);
  assert.equal(e.economia.combo, 0);
  assert.equal(e.mascota.salud, 'sana');
});

test('2. 2 mPOS el primer día: nivel 2 y eclosiona (Cría)', () => {
  const j = juego();
  j.registro('2026-12-07', 2);
  const e = j.estado('2026-12-07');
  assert.equal(e.mascota.xp, 2);
  assert.equal(e.mascota.nivel, 2);
  assert.equal(e.mascota.etapa_nombre, 'Cría');
  assert.deepEqual(e.evoluciones, [{ fecha: '2026-12-07', etapa: 1, nombre: 'Cría' }]);
});

test('3. 6 mPOS con combo 0 dan 6 monedas', () => {
  const j = juego();
  j.registro('2026-12-07', 6);
  assert.equal(j.estado('2026-12-07').economia.monedas, 10 + 6);
});

test('4 y 5. semana cumplida: combo 1, y el multiplicador x1,25 se guarda en cuartos', () => {
  const j = juego({ conReto: false });          // objetivo semanal 14
  j.registro(LUNES[0], 14);
  j.registro(LUNES[1], 3);
  const e = j.estado(LUNES[1]);
  assert.equal(e.economia.combo, 1);
  assert.equal(e.semana.multiplicador, 1.25);
  // 40 (bono) + 14×4 + 3×5 = 111 cuartos -> 27,75 -> se muestran 27
  assert.equal(e.economia.cuartos, 111);
  assert.equal(e.economia.monedas, 27);
});

test('6. el combo no pasa de 4', () => {
  const j = juego({ conReto: false });
  for (let i = 0; i < 5; i++) j.registro(LUNES[i], 14);
  assert.equal(j.estado(LUNES[5]).economia.combo, 4);
  assert.equal(j.estado(LUNES[5]).economia.multiplicador, 2);
});

test('7. una semana fallida devuelve el combo a 0', () => {
  const j = juego({ conReto: false });
  for (let i = 0; i < 3; i++) j.registro(LUNES[i], 14);
  assert.equal(j.estado(LUNES[3]).economia.combo, 3);
  j.registro(LUNES[3], 1);                       // semana 4 fallida
  assert.equal(j.estado(LUNES[4]).economia.combo, 0);
});

// ---------- Salud ----------

test('8. dos semanas fallidas: enferma (1 dosis)', () => {
  const j = juego({ conReto: false });
  assert.equal(j.estado(LUNES[1]).mascota.salud, 'sana');
  const e = j.estado(LUNES[2]);
  assert.equal(e.mascota.salud, 'enferma');
  assert.equal(e.mascota.dosis_pendientes, 1);
});

test('9. tres semanas fallidas: grave (2 dosis)', () => {
  const e = juego({ conReto: false }).estado(LUNES[3]);
  assert.equal(e.mascota.salud, 'grave');
  assert.equal(e.mascota.dosis_pendientes, 2);
});

test('10. cuatro semanas fallidas: sigue grave, nunca muere', () => {
  const e = juego({ conReto: false }).estado(LUNES[4]);
  assert.equal(e.mascota.salud, 'grave');
  assert.equal(e.mascota.dosis_pendientes, 2);
});

test('11. enferma y cumple la semana: sigue enferma, contador a 0, el combo no sube', () => {
  const j = juego({ conReto: false });
  j.registro(LUNES[2], 14);                      // semanas 1 y 2 fallidas, la 3 cumplida
  const e = j.estado(LUNES[3]);
  assert.equal(e.mascota.salud, 'enferma');
  assert.equal(e.mascota.semanas_fallidas, 0);
  assert.equal(e.economia.combo, 0);
});

test('12. grave + 1 medicina: queda 1 dosis y se ve enferma', () => {
  const j = juego({ conReto: false });
  j.compra(LUNES[3], 'medicina');
  const e = j.estado(LUNES[3]);
  assert.equal(e.mascota.dosis_pendientes, 1);
  assert.equal(e.mascota.salud, 'enferma');
  assert.equal(e.economia.monedas, 10 - 8);
});

test('13. con la última dosis: sana y contador a 0', () => {
  const j = juego({ conReto: false });
  j.add(LUNES[3], 'ajuste_monedas', { cuartos: 40, motivo: 'test' });
  j.compra(LUNES[3], 'medicina');
  j.compra(LUNES[3], 'medicina');
  const e = j.estado(LUNES[3]);
  assert.equal(e.mascota.salud, 'sana');
  assert.equal(e.mascota.dosis_pendientes, 0);
  assert.equal(e.mascota.semanas_fallidas, 0);
});

// ---------- Validación de compras ----------

test('14. no se puede comprar medicina si está sana', () => {
  const err = juego().validar({ tipo: 'compra', datos: { item: 'medicina' } }, 'equipo', '2026-12-07');
  assert.equal(err, 'La mascota no está enferma');
});

test('15. sin saldo suficiente no se puede comprar', () => {
  const err = juego().validar({ tipo: 'compra', datos: { item: 'gorra' } }, 'equipo', '2026-12-07');
  assert.equal(err, 'No hay monedas suficientes');
});

test('16. un cosmético que ya está en el armario no se compra otra vez', () => {
  const j = juego();
  j.registro('2026-12-07', 10);
  j.compra('2026-12-08', 'gorra');
  const err = j.validar({ tipo: 'compra', datos: { item: 'gorra' } }, 'equipo', '2026-12-08');
  assert.equal(err, 'Ya está en el armario');
});

// ---------- Objetivo semanal con el Reto 90 ----------

test('17. Reto 90 con progreso 40: la semana del 7-dic pide 13', () => {
  assert.equal(juego().estado('2026-12-07').semana.objetivo, 13);
});

test('18. la semana del 21-dic tiene 6 días abiertos (cierra el 25)', () => {
  const e = juego().estado('2026-12-21');
  assert.equal(e.semana.dias_abiertos, 6);
});

test('19. cumpliendo justo: 13, 13, 11, 10 y la semana del 4-ene = 3 + 5×2 = 13', () => {
  const j = juego();
  const esperado = [13, 13, 11, 10, 13];
  for (let i = 0; i < 4; i++) {
    assert.equal(j.estado(LUNES[i]).semana.objetivo, esperado[i], `semana ${LUNES[i]}`);
    j.registro(LUNES[i], esperado[i]);
  }
  assert.equal(j.estado(LUNES[4]).semana.objetivo, 13);
});

// ---------- Registro de eventos ----------

test('20. dos registros para la misma fecha: vale el último', () => {
  const j = juego();
  j.registro('2026-12-07', 5);
  j.registro('2026-12-07', 3);
  assert.equal(j.estado('2026-12-07').mascota.xp, 3);
});

test('21. un evento anulado no cuenta', () => {
  const j = juego();
  const e = j.registro('2026-12-07', 5);
  j.add('2026-12-07', 'anular', { evento_id: e.id });
  assert.equal(j.estado('2026-12-07').mascota.xp, 0);
});

test('22. día sin registrar: cuenta como 0 y aparece como pendiente', () => {
  const j = juego();
  j.registro('2026-12-07', 2);
  j.registro('2026-12-09', 2);
  const e = j.estado('2026-12-10');
  assert.deepEqual(e.dias_pendientes, ['2026-12-08']);
  assert.equal(e.mascota.xp, 4);
});

test('23. corrección retroactiva que deja una compra sin saldo: saldo negativo, sin error', () => {
  const j = juego();
  j.registro('2026-12-07', 10);
  j.compra('2026-12-08', 'gorra');               // 20 - 15 = 5
  j.registro('2026-12-07', 0);                   // corrección: ese día fueron 0
  const e = j.estado('2026-12-08');
  assert.equal(e.economia.cuartos, 40 - 60);
  assert.equal(e.economia.monedas, -5);
  assert.ok(e.armario.includes('gorra'));
});

test('24. la pelota (+2 días de alegría) sube el ánimo un escalón durante 2 días abiertos', () => {
  const montar = (conPelota) => {
    const j = juego({ conReto: false });
    j.registro(LUNES[0], 3);                     // ritmo por debajo de lo esperado
    if (conPelota) j.compra('2026-12-09', 'pelota');
    return j;
  };
  const sin = montar(false), con = montar(true);
  const orden = ['triste', 'normal', 'feliz'];
  for (const dia of ['2026-12-09', '2026-12-10']) {
    const a = orden.indexOf(sin.estado(dia).mascota.animo);
    const b = orden.indexOf(con.estado(dia).mascota.animo);
    assert.equal(b, Math.min(a + 1, 2), `con alegría el ${dia}`);
  }
  assert.equal(con.estado('2026-12-11').mascota.animo, sin.estado('2026-12-11').mascota.animo);
  assert.equal(con.estado('2026-12-11').mascota.alegria_dias, 0);
});

test('25. con 80 de XP: nivel 11, Adulto, y la corona se desbloquea', () => {
  const j = juego();
  j.registro('2026-12-07', 80);
  const e = j.estado('2026-12-07');
  assert.equal(e.mascota.nivel, 11);
  assert.equal(e.mascota.etapa_nombre, 'Adulto');
  assert.equal(j.validar({ tipo: 'compra', datos: { item: 'corona' } }, 'equipo', '2026-12-07'), null);
  const j2 = juego();
  j2.registro('2026-12-07', 79);
  assert.equal(j2.validar({ tipo: 'compra', datos: { item: 'corona' } }, 'equipo', '2026-12-07'), 'Se desbloquea en el nivel 11');
});

test('extra: un traje se compra y se pone en su hueco', () => {
  const j = juego();
  j.registro('2026-12-07', 20);
  j.compra('2026-12-08', 'chaleco_azul');
  j.add('2026-12-08', 'equipar', { hueco: 'traje', item: 'chaleco_azul' }, 'equipo');
  const e = j.estado('2026-12-08');
  assert.equal(e.mascota.equipado.traje, 'chaleco_azul');
  assert.equal(e.economia.monedas, 10 + 20 - 25);
  assert.match(j.validar({ tipo: 'equipar', datos: { hueco: 'cabeza', item: 'chaleco_azul' } }, 'equipo', '2026-12-08'), /hueco/);
});

test('galleta: +1 moneda por mPOS ese día, encima del combo', () => {
  const j = juego({ conReto: false });
  j.compra(LUNES[0], 'galleta');                 // 10 - 3 = 7
  j.registro(LUNES[0], 4);                       // 4 × (1 + 1) = 8
  j.registro('2026-12-08', 4);                   // al día siguiente ya no hay bonus: 4
  const e = j.estado('2026-12-08');
  assert.equal(e.economia.monedas, 7 + 8 + 4);
  assert.equal(j.estado(LUNES[0]).ultimo_registro.bonus, 4);
});

test('galleta: comprada después del registro también cuenta (se recalcula)', () => {
  const j = juego({ conReto: false });
  j.registro(LUNES[0], 4);
  j.compra(LUNES[0], 'galleta');
  assert.equal(j.estado(LUNES[0]).economia.monedas, 10 - 3 + 8);
});

test('galleta: con combo x1,25 el bonus se suma (4 × 2,25 = 9)', () => {
  const j = juego({ conReto: false });
  j.registro(LUNES[0], 14);                      // semana cumplida -> combo 1
  j.compra(LUNES[1], 'galleta');
  j.registro(LUNES[1], 4);
  const e = j.estado(LUNES[1]);
  assert.equal(e.economia.cuartos, 40 + 14 * 4 - 12 + 4 * 9);
});

test('galleta: solo una al día; al día siguiente se puede otra', () => {
  const j = juego();
  j.compra('2026-12-07', 'galleta');
  assert.match(j.validar({ tipo: 'compra', datos: { item: 'galleta' } }, 'equipo', '2026-12-07'), /una al día/);
  j.registro('2026-12-07', 3);
  assert.equal(j.validar({ tipo: 'compra', datos: { item: 'galleta' } }, 'equipo', '2026-12-08'), null);
  assert.equal(j.validar({ tipo: 'compra', datos: { item: 'pelota' } }, 'equipo', '2026-12-07'), null);
});

// ---------- Permisos ----------

test('extra: el PIN del equipo no puede registrar días', () => {
  const err = juego().validar({ tipo: 'registro_dia', fecha: '2026-12-07', datos: { mpos: 3 } }, 'equipo', '2026-12-07');
  assert.equal(err, 'No tienes permiso para esa acción');
});
