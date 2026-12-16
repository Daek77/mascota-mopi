// Tienda y armario (SPEC §3.6): aplicar acciones y validarlas antes de guardarlas.

import { darMedicina } from './salud.js';

export const HUECOS = ['cabeza', 'cara', 'cuello', 'traje', 'espalda', 'fondo'];

export function buscarItem(tienda, id) {
  return tienda.find(i => i.id === id) || null;
}

/**
 * Aplica una compra al estado durante la reproducción. Aquí no se rechaza nada:
 * el servidor ya validó al guardar. Si una corrección retroactiva deja el saldo
 * en negativo, se acepta y se muestra (SPEC §4).
 * `sumarAlegria(n)` lo proporciona el motor porque depende del calendario.
 */
export function aplicarCompra(s, item, sumarAlegria) {
  if (!item) return;
  s.cuartos -= item.precio * 4;
  if (item.tipo === 'medicina') darMedicina(s);
  else if (item.tipo === 'consumible') sumarAlegria(item.alegria || 0);
  else if (item.tipo === 'cosmetico' && !s.armario.includes(item.id)) s.armario.push(item.id);
}

export function aplicarEquipar(s, { hueco, item }, tienda) {
  if (!HUECOS.includes(hueco)) return;
  if (item === null) { s.equipado[hueco] = null; return; }
  const it = buscarItem(tienda, item);
  if (it && it.hueco === hueco && s.armario.includes(item)) s.equipado[hueco] = item;
}

const PERMISOS = {
  equipo: ['compra', 'equipar'],
  admin: ['compra', 'equipar', 'registro_dia', 'reto_crear', 'reto_editar', 'cierre', 'apertura', 'ajuste_monedas', 'anular'],
};

/**
 * Valida una acción contra el estado actual. Devuelve null si es válida o un texto de error.
 * `estado` es el resultado de calcularEstado; `hoy` es "YYYY-MM-DD".
 */
export function validarAccion(accion, rol, estado, config, hoy) {
  const { tipo, datos = {} } = accion;
  if (!PERMISOS[rol]?.includes(tipo)) return 'No tienes permiso para esa acción';

  if (tipo === 'compra') {
    const item = buscarItem(config.tienda, datos.item);
    if (!item) return 'Ese objeto no existe';
    if (item.nivel_minimo && estado.mascota.nivel < item.nivel_minimo) return `Se desbloquea en el nivel ${item.nivel_minimo}`;
    if (item.tipo === 'cosmetico' && estado.armario.includes(item.id)) return 'Ya está en el armario';
    if (item.tipo === 'medicina' && estado.mascota.dosis_pendientes === 0) return 'La mascota no está enferma';
    if (item.una_al_dia && estado.hoy_consumidos?.includes(item.id)) return `Hoy ya se ha comprado: ${item.nombre.toLowerCase()} (una al día)`;
    if (Math.floor(estado.economia.cuartos / 4) < item.precio) return 'No hay monedas suficientes';
    return null;
  }
  if (tipo === 'equipar') {
    if (!HUECOS.includes(datos.hueco)) return 'Hueco no válido';
    if (datos.item === null) return null;
    const item = buscarItem(config.tienda, datos.item);
    if (!item || item.hueco !== datos.hueco) return 'Ese objeto no va en ese hueco';
    if (!estado.armario.includes(item.id)) return 'Ese objeto no está en el armario';
    return null;
  }
  if (tipo === 'registro_dia') {
    if (!Number.isInteger(datos.mpos) || datos.mpos < 0) return 'Los mPOS deben ser un número entero ≥ 0';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(accion.fecha || '')) return 'Fecha no válida';
    if (accion.fecha > hoy) return 'No se pueden registrar días futuros';
    return null;
  }
  return null; // el resto de acciones de admin se validan en el servidor por forma
}
