// Motor principal: reproduce los eventos día a día y devuelve el estado completo.
// Función pura: mismos eventos + misma config + mismo "hoy" => mismo estado.

import { aDia, aFecha, diaSemana, lunesDe, domingoDe, diasAbiertos } from './fechas.js';
import { nivelDe, etapaDe } from './niveles.js';
import { objetivoSemana, retoDelDia, progresoReto } from './objetivo.js';
import { cerrarSemana, saludDe } from './salud.js';
import { animoDe, expresionDe } from './animo.js';
import { HUECOS, buscarItem, aplicarCompra, aplicarEquipar } from './tienda.js';

const ACCIONES_DIA = new Set(['compra', 'equipar', 'ajuste_monedas']);

/**
 * @param eventos [{id, fecha, tipo, datos, rol}]
 * @param config  {economia, tienda, juego, especie}
 * @param hoyStr  "YYYY-MM-DD" (hora de Madrid)
 */
export function calcularEstado(eventos, config, hoyStr) {
  const eco = config.economia;
  const hoy = aDia(hoyStr);
  const inicio = aDia(config.juego.inicio);
  const cuartosPorMpos = eco.combo.multiplicadores.map(m => Math.round(m * 4));

  // 1. Quitar anulados y ordenar por orden de inserción
  const anulados = new Set(eventos.filter(e => e.tipo === 'anular').map(e => e.datos.evento_id));
  const validos = eventos.filter(e => e.tipo !== 'anular' && !anulados.has(e.id)).sort((a, b) => a.id - b.id);

  // 2. Separar lo que es "configuración" (retos, cierres, registros) de las acciones del día
  const retosMap = new Map(), cerrados = new Set(), registros = new Map(), acciones = new Map();
  for (const e of validos) {
    const d = e.datos || {};
    switch (e.tipo) {
      case 'reto_crear': case 'reto_editar': retosMap.set(d.id, { ...retosMap.get(d.id), ...d }); break;
      case 'cierre': cerrados.add(aDia(d.fecha)); break;
      case 'apertura': cerrados.delete(aDia(d.fecha)); break;
      case 'registro_dia': registros.set(aDia(e.fecha), d.mpos); break; // el último gana
      default:
        if (ACCIONES_DIA.has(e.tipo)) {
          const dia = Math.max(aDia(e.fecha), inicio);
          if (!acciones.has(dia)) acciones.set(dia, []);
          acciones.get(dia).push(e);
        }
    }
  }
  const retos = [...retosMap.values()];
  const ctx = { registros, retos, cerrados, inicioJuego: inicio, eco };

  // 3. Reproducir día a día
  const s = {
    xp: 0, cuartos: 0, combo: 0, semanas_fallidas: 0, dosis: 0,
    armario: [], equipado: Object.fromEntries(HUECOS.map(h => [h, null])),
    alegriaHasta: -Infinity,
  };
  const historial = [], evoluciones = [], semanas = [];
  let semana = null, etapa = 0, ultimoRegistro = null, consumidosUltimo = [], bonusUltimo = 0;

  const sumarAlegria = (dia) => (n) => {
    let x = Math.max(s.alegriaHasta + 1, dia) - 1, cuenta = 0;
    while (cuenta < n) { x++; if (!cerrados.has(x)) cuenta++; }
    if (n > 0) s.alegriaHasta = x;
  };
  const anotar = (dia, texto) => historial.push({ fecha: aFecha(dia), texto });

  for (let d = inicio; d <= hoy; d++) {
    // 3a. ¿Empieza semana? El objetivo y el multiplicador quedan fijos para toda la semana.
    if (!semana || d > domingoDe(semana.lunes)) {
      const lunes = lunesDe(d);
      const { objetivo, dias_abiertos } = objetivoSemana(lunes, ctx);
      semana = { lunes, objetivo, dias: dias_abiertos, combo: s.combo, cuartosPorMpos: cuartosPorMpos[s.combo], mpos: 0 };
    }

    // 3b. Acciones del día (antes del registro, que se hace al cierre)
    let bonusDia = 0;                 // monedas extra por mPOS de hoy (galleta); no se acumula
    const consumidosHoy = [];         // consumibles comprados hoy (para "una al día")
    for (const e of acciones.get(d) || []) {
      if (e.tipo === 'ajuste_monedas') {
        s.cuartos += e.datos.cuartos;
        anotar(d, `${e.datos.motivo || 'Ajuste de monedas'} (${e.datos.cuartos >= 0 ? '+' : ''}${e.datos.cuartos / 4} monedas)`);
      } else if (e.tipo === 'compra') {
        const item = buscarItem(config.tienda, e.datos.item);
        aplicarCompra(s, item, sumarAlegria(d));
        if (item) anotar(d, `Se compró: ${item.nombre} (−${item.precio} monedas)`);
        if (item?.tipo === 'consumible') consumidosHoy.push(item.id);
        if (item?.bonus_monedas) bonusDia = Math.max(bonusDia, item.bonus_monedas);
      } else if (e.tipo === 'equipar') {
        const antes = s.equipado[e.datos.hueco];
        aplicarEquipar(s, e.datos, config.tienda);
        const ahora = s.equipado[e.datos.hueco];
        if (ahora !== antes) {
          const nombre = id => buscarItem(config.tienda, id)?.nombre || id;
          anotar(d, ahora ? `Se puso: ${nombre(ahora)}` : `Se quitó: ${nombre(antes)}`);
        }
      }
    }

    consumidosUltimo = consumidosHoy; bonusUltimo = bonusDia;

    // 3c. Registro del día
    if (registros.has(d)) {
      const n = registros.get(d);
      const extra = n * Math.round(bonusDia * 4);           // bonus de la galleta, en cuartos
      const ganados = n * semana.cuartosPorMpos + extra;
      s.xp += n; s.cuartos += ganados; semana.mpos += n;
      ultimoRegistro = { fecha: aFecha(d), mpos: n, monedas: ganados / 4, bonus: extra / 4 };
      anotar(d, `${n === 1 ? "Se registró" : "Se registraron"} ${n} mPOS (+${ganados / 4} ${ganados === 4 ? "moneda" : "monedas"}`
        + `${extra ? `, ${extra / 4} por la galleta` : ''})`);
      const nueva = etapaDe(nivelDe(s.xp, eco.niveles).nivel, config.especie);
      if (nueva > etapa) {
        etapa = nueva;
        evoluciones.push({ fecha: aFecha(d), etapa, nombre: config.especie.etapas[etapa].nombre });
        anotar(d, `¡Ha evolucionado! Ahora es ${config.especie.etapas[etapa].nombre}`);
      }
    }

    // 3d. Cierre de semana: el domingo, cuando ya ha pasado o ya está registrado
    if (diaSemana(d) === 6 && (d < hoy || registros.has(d)) && semana.dias.length > 0) {
      const cumplida = semana.mpos >= semana.objetivo;
      const saludAntes = saludDe(s.dosis);
      cerrarSemana(s, cumplida, eco);
      semanas.push({ inicio: aFecha(semana.lunes), objetivo: semana.objetivo, mpos: semana.mpos, cumplida, combo_despues: s.combo });
      anotar(d, cumplida
        ? `Semana cumplida (${semana.mpos}/${semana.objetivo}). Combo x${eco.combo.multiplicadores[s.combo]}`
        : `Semana no cumplida (${semana.mpos}/${semana.objetivo}). El combo vuelve a x1`);
      const saludAhora = saludDe(s.dosis);
      if (saludAhora !== saludAntes) anotar(d, saludAhora === 'grave' ? 'La mascota está gravemente enferma' : 'La mascota se ha puesto enferma');
    }
  }

  // 4. Semana actual (si el juego no ha empezado, la primera)
  if (!semana) {
    const lunes = lunesDe(inicio);
    const { objetivo, dias_abiertos } = objetivoSemana(lunes, ctx);
    semana = { lunes, objetivo, dias: dias_abiertos, combo: 0, cuartosPorMpos: cuartosPorMpos[0], mpos: 0 };
  }
  const transcurridos = semana.dias.filter(d => d < hoy || registros.has(d)).length;
  const salud = saludDe(s.dosis);
  const alegre = hoy <= s.alegriaHasta;
  const animo = animoDe({ semanaMpos: semana.mpos, objetivo: semana.objetivo, transcurridos, totales: semana.dias.length, alegre }, eco);
  const niv = nivelDe(s.xp, eco.niveles);

  // 5. Reto actual (el que cubre hoy o, si no hay, el último que terminó)
  const refDia = Math.max(hoy, inicio);
  const reto = retoDelDia(refDia, retos)
    || retos.filter(r => aDia(r.fin) < refDia).sort((a, b) => aDia(b.fin) - aDia(a.fin))[0] || null;

  return {
    hoy: hoyStr,
    ultimo_registro: ultimoRegistro,
    dias_pendientes: diasAbiertos(inicio, hoy - 1, cerrados).filter(d => !registros.has(d)).map(aFecha),
    mascota: {
      especie: config.especie.id,
      nivel: niv.nivel, xp: s.xp, xp_nivel_actual: niv.xp_nivel_actual, xp_siguiente: niv.xp_siguiente,
      etapa, etapa_nombre: config.especie.etapas[etapa].nombre,
      salud, dosis_pendientes: s.dosis, semanas_fallidas: s.semanas_fallidas,
      animo, expresion: expresionDe(animo, salud),
      alegria_dias: alegre ? diasAbiertos(hoy, s.alegriaHasta, cerrados).length : 0,
      equipado: s.equipado,
    },
    economia: {
      monedas: Math.floor(s.cuartos / 4), cuartos: s.cuartos,
      combo: s.combo, multiplicador: eco.combo.multiplicadores[s.combo],
    },
    semana: {
      inicio: aFecha(semana.lunes), fin: aFecha(domingoDe(semana.lunes)),
      objetivo: semana.objetivo, mpos: semana.mpos, multiplicador: eco.combo.multiplicadores[semana.combo],
      dias_abiertos: semana.dias.length, dias_transcurridos: transcurridos,
    },
    reto: reto && {
      id: reto.id, nombre: reto.nombre, objetivo: reto.objetivo, inicio: reto.inicio, fin: reto.fin,
      progreso: progresoReto(reto, registros, inicio, hoy),
      dias_abiertos_restantes: diasAbiertos(Math.max(hoy, inicio), aDia(reto.fin), cerrados).length,
    },
    retos, cierres: [...cerrados].sort((a, b) => a - b).map(aFecha),
    armario: s.armario,
    hoy_consumidos: consumidosUltimo,          // consumibles comprados hoy
    hoy_bonus_monedas: bonusUltimo,            // monedas extra por mPOS de hoy (galleta)
    semanas,
    evoluciones,
    historial: historial.reverse(),
  };
}
