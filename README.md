# Mascota Mopi

**Mopi** es una mascota tipo tamagotchi que crece con los cobros por mPOS del equipo. La especificación completa está en [SPEC.md](SPEC.md).

## Estado

- [x] Fase 0: configuración inicial (`config/`, `especies/provisional/`)
- [x] Fase 1: motor + tests (`motor/`)
- [ ] Fase 2: API (Cloudflare Worker + D1)
- [ ] Fase 3: sprites provisionales
- [ ] Fase 4: web (inicio + admin)
- [ ] Fase 5: tienda + armario
- [ ] Fase 6: lanzamiento

## Tests

```bash
npm test        # Node 20+; sin dependencias
```

## Cómo funciona el motor

`calcularEstado(eventos, config, hoy)` en `motor/estado.js` es la única función que calcula el juego:

1. **Separa los eventos:** los retos, los cierres y los registros diarios funcionan como "configuración". Las compras, equipaciones y ajustes son **acciones de un día concreto**. Los eventos anulados se descartan.
2. **Reproduce día a día** desde el inicio del juego hasta `hoy`:
   - Al empezar cada semana fija su **objetivo** (`objetivo.js`) y su **multiplicador** (según el combo de ese momento).
   - Aplica las **acciones** del día (compras, etc.).
   - Aplica el **registro** del día: XP, monedas (en cuartos) y evolución.
   - El domingo **cierra la semana**: combo, semanas fallidas y salud (`salud.js`).
3. Al final calcula el **ánimo** (`animo.js`), el **nivel** (`niveles.js`) y el reto actual.

Como el estado se recalcula siempre desde cero, **corregir un día pasado actualiza todo** de forma coherente.

`validarAccion(...)` en `motor/tienda.js` comprueba una acción antes de guardarla (permisos, saldo, nivel, etc.). La usará la API.
