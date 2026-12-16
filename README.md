# Mascota Mopi

**Mopi** es una mascota tipo tamagotchi que crece con los cobros por mPOS del equipo. La especificación completa está en [SPEC.md](SPEC.md).

## Estado

- [x] Fase 0: configuración inicial (`config/`, `especies/provisional/`)
- [x] Fase 1: motor + tests (`motor/`)
- [x] Fase 2: API (Cloudflare Worker + D1) — código y tests; falta configurar Cloudflare
- [x] Fase 3: sprites provisionales (`npm run sprites`, ver `docs/hoja_prueba.png`)
- [x] Fase 4: web (inicio, historial, admin, modo sin conexión)
- [x] Fase 5: tienda (con vista previa) + armario
- [x] Extra: animación, tutorial de bienvenida y aviso de novedades de la tienda
- [ ] Fase 6: lanzamiento

Reglas para añadir cosas (tutoriales, artículos de la tienda…): ver [CLAUDE.md](CLAUDE.md).

## Tests y desarrollo local

```bash
npm install                 # solo instala wrangler (herramienta de Cloudflare)
npm test                    # motor + API, con un SQLite local que imita D1 (Node 22+)

# API en local con el runtime real de Cloudflare:
printf 'PIN_EQUIPO=1111\nPIN_ADMIN=9999\n' > .dev.vars     # PINs de prueba, no se suben
npx wrangler d1 migrations apply mascota-mopi --local
npx wrangler dev            # http://localhost:8787/estado
(cd web && python3 -m http.server 8080)   # la web en http://localhost:8080 usa la API local
# Para probar otro día, añade a .dev.vars: FECHA_PRUEBA=2026-12-16T20:00:00Z
```

## API

| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /estado` | cualquiera | Estado calculado + catálogo + especie |
| `GET /rol` | PIN | Dice si el PIN es de equipo o de admin |
| `POST /accion` | PIN | `{tipo, datos, fecha?}` → valida, guarda y devuelve el estado nuevo |
| `GET /eventos` | PIN admin | Historial bruto, para anular |

Detalles que conviene conocer de `api/worker.js`:
- **Doble gasto:** una acción solo se guarda si nadie ha escrito desde que se leyó (`insertarSiNadieEscribio`). Si alguien se adelanta, se recalcula y se vuelve a validar.
- **Solo campos esperados:** `limpiarDatos` descarta cualquier campo extra, para que no se cuele texto libre (p. ej. nombres).
- **El equipo siempre actúa "hoy";** solo el admin registra días pasados.
- La semilla se carga sola la primera vez que se pide `/estado`.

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

## Dibujar o retocar a Mopi tú mismo

Cada dibujo es un fichero de texto en `sprites/src/`: una letra por píxel, según los colores de
`sprites/paleta.json` (`.` = transparente). Hay dos formas de cambiarlos:

1. **Retocar un dibujo a mano** (un gorro, una cara, un fondo): edita su `.txt` (también desde github.com,
   con el lápiz). Al guardar en `main`, GitHub genera los PNG y publica la web.
2. **Cambiar un traje** (`sprites/src/trajes/<traje>_0.txt` … `_5.txt`, uno por etapa): no los edites a mano,
   porque se generan. Cambia su función en `tools/generar_provisional.py` (por ejemplo `_chaleco`): recibe
   cada píxel (`x`, `y`, la altura relativa `f` de 0 a 1 y el medio ancho `rx` del cuerpo) y devuelve una
   letra de color o `.` para dejar ver el cuerpo. Luego, en tu ordenador:

   ```bash
   python3 tools/generar_provisional.py   # reescribe los .txt generados (trajes, cuerpos, accesorios)
   npm run sprites                        # PNG + docs/hoja_prueba.png para revisarlo
   ```

`generar_provisional.py` reescribe todas las piezas que genera: si retocas a mano alguna de ellas, quítala del
script o tus cambios se perderán la próxima vez que se ejecute.
