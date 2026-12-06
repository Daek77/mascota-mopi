// Utilidades para los tests: cargar config y construir listas de eventos.
import { readFileSync } from 'node:fs';
import { calcularEstado } from '../estado.js';
import { validarAccion } from '../tienda.js';

const leer = p => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));

export const config = {
  economia: leer('config/economia.json'),
  tienda: leer('config/tienda.json'),
  juego: leer('config/juego.json'),
  especie: leer('especies/provisional/especie.json'),
};
const semilla = leer('config/semilla.json');

/**
 * Crea un "juego" de prueba.
 * conReto=true usa la semilla real (Reto 90 + cierres + bono).
 * conReto=false deja solo el bono: sin retos ni cierres, objetivo semanal = 7 × 2 = 14.
 */
export function juego({ conReto = true } = {}) {
  const eventos = [];
  const base = conReto ? semilla : semilla.filter(e => e.tipo === 'ajuste_monedas');
  const j = {
    eventos,
    add(fecha, tipo, datos = {}, rol = 'admin') {
      const e = { id: eventos.length + 1, fecha, tipo, datos, rol };
      eventos.push(e);
      return e;
    },
    registro(fecha, mpos) { return j.add(fecha, 'registro_dia', { mpos }); },
    compra(fecha, item) { return j.add(fecha, 'compra', { item }, 'equipo'); },
    estado(hoy) { return calcularEstado(eventos, config, hoy); },
    validar(accion, rol, hoy) { return validarAccion(accion, rol, j.estado(hoy), config, hoy); },
  };
  for (const e of base) j.add(e.fecha, e.tipo, e.datos, e.rol);
  return j;
}

/** Lunes de las semanas del juego (el juego empieza el lunes 7-dic-2026). */
export const LUNES = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'];
