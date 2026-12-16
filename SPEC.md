# Mascota Mopi — Especificación (v0.1)

> **Mopi**, una mascota tipo tamagotchi para motivar al equipo a cobrar con mPOS.
> Proyecto de los trabajadores: **sin nombres de personas ni de la empresa** en ninguna parte de la web, el repo o los datos.

---

## 0. Resumen

- Cada día, al cierre, el administrador (Pablo) registra cuántos mPOS se han hecho.
- Los mPOS dan **XP** (la mascota sube de nivel y evoluciona) y **monedas** (se gastan en la tienda).
- Cumplir el **objetivo semanal** sube el **combo**, que multiplica las monedas por mPOS. Si no se cumple, el combo vuelve a 0.
- Si se fallan semanas seguidas, la mascota **enferma**. Nunca muere y se cura con **medicina** comprada en la tienda.
- **Cualquiera del equipo** (con el PIN del equipo) puede comprar y vestir a la mascota.
- Todo el estado se calcula a partir de un **registro de eventos**: si se corrige un dato, se recalcula todo.

---

## 1. Principios de diseño

1. **Una sola fuente de verdad:** la tabla `eventos`. No se guarda estado derivado; el estado se calcula con `calcularEstado(eventos, config, hoy)`.
2. **Motor puro y testeable:** el motor es un módulo JS sin dependencias ni efectos secundarios. Lo usan el servidor y los tests.
3. **La web no decide nada:** solo pinta el estado que devuelve la API y envía acciones.
4. **Configurable sin tocar código:** curva de niveles, combo, precios, umbrales y especie están en `config/`.
5. **Ampliable:** una funcionalidad nueva es un tipo de evento nuevo más una regla en el motor.
6. **La especie es intercambiable:** la lógica nunca depende de qué mascota es.

---

## 2. Glosario

| Término | Significado |
|---|---|
| **Día de negocio** | Fecha `YYYY-MM-DD` en hora de Madrid. |
| **Día abierto** | Cualquier día que no está en la lista de cierres. Por defecto abre todos los días. |
| **Semana** | De lunes a domingo. |
| **Reto** | Objetivo real con fechas: p. ej. "90 mPOS del 16-nov al 5-ene". Tiene un progreso inicial. |
| **XP** | Experiencia acumulada. 1 mPOS = 1 XP. Nunca se gasta. |
| **Monedas** | Saldo gastable. 1 mPOS = 1 moneda × multiplicador del combo. |
| **Combo** | Nivel 0–4 según las semanas seguidas cumplidas. Determina el multiplicador. |
| **Salud** | `sana`, `enferma` o `grave`. |
| **Ánimo** | `feliz`, `normal` o `triste`. Expresión del día. |

---

## 3. Reglas

### 3.1 XP, niveles y evolución

- XP total = suma de los mPOS registrados desde el inicio del juego. **Empieza en 0.**
- XP acumulada necesaria para alcanzar el nivel `n`: `round(a × (n − 1)^b)` con `a = 2`, `b = 1,6` (configurable).

| Nivel | XP | | Nivel | XP |
|---|---|---|---|---|
| 1 | 0 | | 9 | 56 |
| 2 | 2 | | 10 | 67 |
| 3 | 6 | | 11 | 80 |
| 4 | 12 | | 12 | 93 |
| 5 | 18 | | 14 | 121 |
| 6 | 26 | | 16 | 152 |
| 7 | 35 | | 18 | 186 |
| 8 | 45 | | 20 | 222 |

- **Etapas de evolución** (definidas en `especie.json`, por nivel mínimo):

| Etapa | Nombre provisional | Nivel | XP | Al ritmo actual (~13/semana) |
|---|---|---|---|---|
| 0 | Huevo | 1 | 0 | inicio |
| 1 | Cría | 2 | 2 | día 1–2 |
| 2 | Peque | 4 | 12 | ~1 semana |
| 3 | Joven | 7 | 35 | ~3 semanas |
| 4 | Adulto | 11 | 80 | ~6 semanas |
| 5 | Leyenda | 16 | 152 | ~3 meses |

Las evoluciones van muy seguidas al principio para enganchar y luego se espacian.

### 3.2 Monedas y combo

- **Bono inicial:** 10 monedas (evento `ajuste_monedas`).
- Monedas que da un día = `mPOS del día × multiplicador`. El multiplicador es el del combo **al empezar la semana** y no cambia durante esa semana.
- Multiplicadores por nivel de combo (configurable): `[1, 1,25, 1,5, 1,75, 2]` (combo 0–4; 4 es el máximo).
- **Sin decimales flotantes:** el saldo se guarda internamente en **cuartos de moneda** (enteros). La web muestra `floor(saldo)`. Los precios son enteros. El resto fraccionario se arrastra.
- **Al cerrar cada semana:**
  - Si se cumple el objetivo y la mascota está sana: `combo = min(combo + 1, 4)`.
  - Si se cumple y está enferma o grave: el combo **no sube** (se mantiene).
  - Si no se cumple: `combo = 0`.

### 3.3 Objetivo semanal

El objetivo semanal sale de los retos activos y se calcula **al empezar cada semana**:

```
para cada día abierto d de la semana:
    si d está dentro de un reto R:
        ritmo(d) = max( pendiente(R) / días_abiertos_restantes(R), ritmo_minimo_diario )
        donde pendiente(R) = objetivo(R) − progreso(R) al empezar la semana
              días_abiertos_restantes(R) = días abiertos desde el lunes hasta el fin de R
    si no:
        ritmo(d) = ritmo_por_defecto_diario
objetivo_semana = ceil( suma de ritmo(d) )
```

- `progreso(R) = progreso_inicial(R) + mPOS registrados entre max(inicio(R), inicio del juego) y el día anterior`.
- `ritmo_minimo_diario = 1` (aunque el reto ya esté cumplido, hay un objetivo semanal).
- `ritmo_por_defecto_diario = 2` (para días sin reto activo).
- Una semana **cumplida** = mPOS de sus días ≥ objetivo semanal.
- Si se supera una semana, las siguientes bajan; si se queda corta, suben.

**Valores esperados del primer reto** (inicial 40, sin contar el domingo 6-dic, cumpliendo justo cada semana):

| Semana | Días abiertos | Objetivo |
|---|---|---|
| 7–13 dic | 7 | 13 |
| 14–20 dic | 7 | 13 |
| 21–27 dic (cierra 25) | 6 | 11 |
| 28 dic – 3 ene (cierra 1) | 6 | 10 |
| 4–10 ene | 2 del reto + 5 sin reto | 3 + 10 = 13 |

### 3.4 Salud

- `semanas_fallidas` = semanas seguidas sin cumplir. Se pone a 0 al cumplir una semana **o** al curarse del todo.
- Transiciones al cerrar una semana fallida:
  - `semanas_fallidas == 2` y sana → **enferma**, `dosis_pendientes = 1`.
  - `semanas_fallidas >= 3` → **grave**, `dosis_pendientes = 2` (no se acumula más: grave es el peor estado).
- Cumplir una semana **no cura**; solo pone el contador a 0 (no empeora).
- **Medicina:** cada una resta 1 a `dosis_pendientes`. Si queda 1 estando grave, pasa a mostrarse como enferma. Con 0 → **sana** y `semanas_fallidas = 0`.
- La medicina solo se puede comprar si `dosis_pendientes > 0` y se aplica al momento.
- **Nunca muere.**

### 3.5 Ánimo (expresión diaria)

Se calcula con los datos registrados hasta el último día cerrado:

```
esperado = objetivo_semana × (días abiertos transcurridos / días abiertos de la semana)
ritmo = mPOS de la semana / esperado        (si esperado == 0 → normal)
ritmo ≥ 1      → feliz
ritmo ≥ 0,6    → normal
si no          → triste
```

- **Alegría:** la comida y los juguetes suman días de alegría (`alegria_dias`). Mientras `alegria_dias > 0`, el ánimo sube un escalón (máximo feliz). Se descuenta 1 por día abierto transcurrido.
- Si la salud no es `sana`, la expresión mostrada es `enfermo` o `grave`, aunque el ánimo se siga calculando.

### 3.6 Tienda y armario

| Tipo | Comportamiento |
|---|---|
| `medicina` | Solo si está enferma. Se aplica al instante (−1 dosis). |
| `consumible` | Comida o juguete. Se aplica al instante (+N días de alegría). Se puede repetir, salvo los marcados `una_al_dia`. Con `bonus_monedas`, los mPOS de ese día dan esas monedas extra cada uno, sumadas al combo (la galleta: +1, una al día). El bonus no se acumula y vale aunque se compre después del registro. |
| `cosmetico` | Se compra una vez y pasa al armario. Ocupa un hueco: `cabeza`, `cara`, `cuello`, `traje`, `espalda`, `fondo`. |

- Equipar o quitar un cosmético es gratis; solo uno por hueco.
- Un objeto puede tener `nivel_minimo`, y entonces aparece bloqueado hasta alcanzarlo.

**Catálogo inicial** (`config/tienda.json`, precios ajustables):

| id | Nombre | Tipo | Hueco | Precio | Efecto / nivel |
|---|---|---|---|---|---|
| medicina | Medicina | medicina | — | 8 | −1 dosis |
| galleta | Galleta | consumible | — | 3 | +1 día de alegría |
| pelota | Pelota | consumible | — | 5 | +2 días de alegría |
| gorra | Gorra | cosmetico | cabeza | 15 | — |
| gorro_navidad | Gorro navideño | cosmetico | cabeza | 20 | — |
| gafas_sol | Gafas de sol | cosmetico | cara | 20 | — |
| pajarita | Pajarita | cosmetico | cuello | 15 | — |
| bufanda | Bufanda | cosmetico | cuello | 20 | — |
| capa | Capa | cosmetico | espalda | 40 | nivel 7 |
| corona | Corona | cosmetico | cabeza | 60 | nivel 11 |
| fondo_nieve | Fondo nevado | cosmetico | fondo | 30 | — |

### 3.7 Retos y calendario

- El administrador crea, edita y cierra retos: `{id, nombre, inicio, fin, objetivo, progreso_inicial}`.
- Primer reto: `{nombre: "Reto 90", inicio: 2026-11-16, fin: 2027-01-05, objetivo: 90, progreso_inicial: 40 + mPOS del domingo 6-dic}`.
- **Inicio del juego:** lunes 2026-12-07. Los mPOS anteriores solo cuentan para el reto (vía `progreso_inicial`), no dan XP ni monedas.
- **Cierres iniciales:** 2026-12-25 y 2027-01-01. El administrador puede añadir o quitar cierres.

---

## 4. Modelo de datos (Cloudflare D1)

```sql
CREATE TABLE eventos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  creado_en   TEXT NOT NULL,          -- ISO con zona, momento real de la acción
  fecha       TEXT NOT NULL,          -- día de negocio al que aplica (YYYY-MM-DD, Madrid)
  tipo        TEXT NOT NULL,
  datos       TEXT NOT NULL,          -- JSON
  rol         TEXT NOT NULL CHECK (rol IN ('equipo','admin','sistema'))
);
```

| tipo | datos | Quién |
|---|---|---|
| `registro_dia` | `{mpos}` | admin. Si hay varios para la misma fecha, **vale el último**. |
| `compra` | `{item}` | equipo / admin |
| `equipar` | `{hueco, item \| null}` | equipo / admin |
| `reto_crear` / `reto_editar` | `{id, ...campos}` | admin |
| `cierre` / `apertura` | `{fecha}` | admin |
| `ajuste_monedas` | `{cuartos, motivo}` | admin / sistema (bono inicial) |
| `anular` | `{evento_id}` | admin. El evento anulado se ignora al recalcular. |

**Orden de reproducción en el motor:** por `fecha`, después por prioridad de tipo (acciones del día → `registro_dia` → cierre de semana, si es domingo), y después por `id`. Así las compras de un día se aplican antes de que lleguen las monedas de ese día (el registro se hace al cierre).

**Correcciones retroactivas:** si se corrige un día pasado y una compra queda sin saldo suficiente en la reproducción, el saldo puede quedar negativo y la web lo muestra. El administrador lo resuelve con un ajuste. Es un caso raro y se acepta.

**Días sin registrar:** cuentan como 0 al calcular, pero el estado marca `dias_pendientes` para que la web lo avise. Al registrarlos, todo se recalcula.

---

## 5. API (Cloudflare Worker)

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/estado` | ninguna | Estado calculado + catálogo + especie activa |
| POST | `/accion` | PIN equipo o admin | `{tipo, datos}` → valida, inserta el evento y devuelve el estado nuevo |
| GET | `/eventos` | PIN admin | Historial completo (para anular) |

- **PINs:** como secretos del Worker (`PIN_EQUIPO`, `PIN_ADMIN`), enviados en la cabecera `X-PIN`. Se comparan en tiempo constante.
- **Permisos:** el PIN del equipo solo permite `compra` y `equipar`. El de administrador, todo.
- **Validaciones del servidor** (con el estado recalculado en ese momento):
  - `compra`: el objeto existe, el saldo alcanza, el nivel mínimo se cumple, el cosmético no está ya en el armario y la medicina solo con dosis pendientes.
  - `equipar`: el objeto está en el armario y el hueco coincide.
  - `registro_dia`: `mpos` es un entero ≥ 0 y la fecha no es futura.
- **CORS:** solo el origen de GitHub Pages.
- **Límite de peticiones:** sencillo, por IP (p. ej. 30 acciones/minuto).
- Los datos del estado son públicos para quien tenga el enlace: **no contienen nombres**.

---

## 6. Estado calculado (`/estado`)

```json
{
  "hoy": "2026-12-08",
  "ultimo_dia_registrado": "2026-12-07",
  "dias_pendientes": [],
  "mascota": {
    "especie": "provisional",
    "nivel": 3, "xp": 7, "xp_nivel_actual": 6, "xp_siguiente": 12,
    "etapa": 1, "etapa_nombre": "Cría",
    "salud": "sana", "dosis_pendientes": 0, "semanas_fallidas": 0,
    "animo": "feliz", "expresion": "feliz", "alegria_dias": 0,
    "equipado": { "cabeza": null, "cara": null, "cuello": null, "espalda": null, "fondo": null }
  },
  "economia": { "monedas": 17, "cuartos": 68, "combo": 0, "multiplicador": 1 },
  "semana": { "inicio": "2026-12-07", "fin": "2026-12-13", "objetivo": 13, "mpos": 7, "dias_abiertos": 7, "dias_transcurridos": 1 },
  "reto": { "nombre": "Reto 90", "objetivo": 90, "progreso": 47, "fin": "2027-01-05", "dias_abiertos_restantes": 27 },
  "armario": [],
  "historial": [ { "fecha": "2026-12-07", "texto": "Se registraron 7 mPOS (+7 monedas)" } ],
  "logros_recientes": [ "¡La mascota ha eclosionado!" ]
}
```

El historial usa textos impersonales ("Se compró una gorra").

---

## 7. Web (GitHub Pages, HTML/CSS/JS sin frameworks)

Vistas por hash: `#inicio` (por defecto), `#tienda`, `#armario`, `#historial`, `#admin`.

- **Inicio:** mascota grande (canvas por capas), nivel y barra de XP, monedas, combo y multiplicador, salud (con botón "Curar" si hace falta), progreso de la semana respecto al objetivo, progreso del reto y aviso de días sin registrar.
- **Tienda:** catálogo con precio y estado (comprable, sin saldo, bloqueado por nivel, ya en el armario).
- **Armario:** cosméticos por hueco con vista previa sobre la mascota; equipar y quitar.
- **Historial:** últimos eventos en lenguaje natural.
- **Admin:** registrar día (fecha + mPOS, por defecto hoy), gestionar retos y cierres, anular eventos y **"Copiar mensaje para el chat"**.
- **PIN:** se pide la primera vez que alguien compra; se guarda en `localStorage` (con try/catch). El de administrador, solo en `#admin`.
- **Mensaje para el chat** (plantilla en config), por ejemplo:
  `🐣 Hoy: 3 mPOS (+3 🪙) · Semana 9/13 · Reto 52/90 · Combo x1 · Nivel 4`
- Animación: rebote suave en CSS; desactivada con `prefers-reduced-motion`.
- Al subir de etapa, la web muestra una animación de evolución una vez (lo recuerda en `localStorage`).

---

## 8. Sprites (pixel art por capas)

### 8.1 Formato
- Lienzo base de **32×32**. Paleta de ≤16 colores en `sprites/paleta.json`.
- **Fuente = texto:** cada sprite es una cuadrícula en `sprites/src/*.txt` (un carácter por píxel, mapeado a la paleta; `.` = transparente).
- `tools/build_sprites.py` (Python + Pillow) convierte las fuentes en PNG en `web/sprites/` y valida tamaño y paleta.
- Los PNG también se pueden retocar en Piskel; entonces el PNG pasa a ser la fuente de esa pieza.

### 8.2 Capas (orden de dibujo)
```
0 fondo → 1 espalda → 2 cuerpo (por etapa) → 3 traje (por etapa) → 4 expresión → 5 cuello → 6 cara → 7 cabeza → 8 efecto de salud
```

### 8.3 Anclajes
- `especies/<id>/especie.json` define por etapa los anclajes `cabeza`, `cara`, `cuello`, `espalda` como `{x, y}` sobre el lienzo de 32×32.
- Cada accesorio tiene en `tienda.json` su `pivote {x, y}` y su sprite. Se dibuja en `anclaje − pivote`.
- Las expresiones también son pequeñas y se colocan en el anclaje `cara` (o en uno propio, `expresion`).
- Resultado: **un accesorio sirve para todas las etapas y especies.**

### 8.3 bis Dónde se declara cada pieza (implementado)
- `especies/<id>/especie.json`: por etapa `sprite` y `anclajes` (`cabeza`, `cara`, `cuello`, `espalda`, `fondo`); además `caras` (una por ánimo y estado de salud, con `pivote` y `anclaje`) y `efectos` (lista de sprites por estado de salud).
- `config/tienda.json`: cada cosmético con `sprite` y `pivote`. Los trajes llevan `"por_etapa": true` (un sprite por etapa, `sprite_0` … `sprite_5`, recortado a la forma del cuerpo) e `icono` para la tienda.
- Regla de dibujo: cada pieza se pinta en `anclaje − pivote`, en el orden de capas de §8.2. El fondo y el cuerpo ocupan el lienzo entero (pivote y anclaje en 0,0).
- `npm run sprites` regenera los PNG y `docs/hoja_prueba.png`, una hoja con todas las combinaciones para revisarlas a ojo. `motor/test/sprites.test.js` comprueba que no falta ningún sprite ni anclaje.

### 8.4 Piezas mínimas
- 6 cuerpos (huevo + 5 etapas)
- 5 expresiones (feliz, normal, triste, enfermo, grave) y una variante para el huevo
- 2 efectos (enfermo, grave)
- Los cosméticos del catálogo inicial

### 8.5 Proceso de diseño
1. **Provisional:** Claude genera las cuadrículas de una especie sencilla para poder construir y probar.
2. **Definitivo:** se buscan ideas de personaje con un generador de imágenes, el equipo vota en el chat y, con el elegido como referencia, se generan todas las piezas como cuadrículas coherentes. Se retocan en Piskel si hace falta.
3. Revisar las condiciones de uso del generador de imágenes que se use.

---

## 9. Estructura del repo

```
/
├─ SPEC.md
├─ README.md
├─ config/
│  ├─ economia.json        curva, combo, ritmos, umbrales, bono
│  ├─ tienda.json          catálogo
│  ├─ juego.json           inicio del juego, especie activa, plantilla del mensaje
│  └─ semilla.json         eventos iniciales (reto, cierres, bono)
├─ motor/                  JS puro (ES modules), sin dependencias
│  ├─ estado.js            calcularEstado(eventos, config, hoy)
│  ├─ fechas.js            días de negocio, semanas, días abiertos
│  ├─ niveles.js  economia.js  salud.js  animo.js  tienda.js
│  └─ test/*.test.js       node --test
├─ api/                    Cloudflare Worker
│  ├─ worker.js            rutas, auth, validación, D1
│  ├─ schema.sql
│  └─ wrangler.toml
├─ web/                    GitHub Pages
│  ├─ index.html  app.css  app.js  render.js
│  └─ sprites/             PNG generados
├─ especies/<id>/especie.json
├─ sprites/
│  ├─ paleta.json
│  └─ src/*.txt
├─ tools/build_sprites.py
└─ .github/workflows/
   ├─ test.yml             tests del motor en cada push
   ├─ pages.yml            despliega web/ (con config y especie copiadas)
   └─ worker.yml           despliega el Worker (wrangler) con secretos de GitHub
```

---

## 10. Casos de test del motor (mínimos)

| # | Dado | Cuando | Entonces |
|---|---|---|---|
| 1 | Juego nuevo | — | nivel 1, XP 0, etapa huevo, 10 monedas, combo 0, sana |
| 2 | — | registro de 2 mPOS el lunes | XP 2 → nivel 2 → etapa Cría |
| 3 | — | registro de 6 mPOS con combo 0 | +6 monedas |
| 4 | Combo 1 (×1,25) | registro de 3 mPOS | +3,75 → saldo en cuartos +15, se muestra floor |
| 5 | Semana cumplida, sana | cierre del domingo | combo +1 |
| 6 | Combo 4 | otra semana cumplida | combo sigue en 4 |
| 7 | Combo 3 | semana fallida | combo 0 |
| 8 | 1 semana fallida | 2.ª semana fallida | enferma, 1 dosis |
| 9 | Enferma | 3.ª semana fallida | grave, 2 dosis |
| 10 | Grave | 4.ª semana fallida | sigue grave, 2 dosis (no muere) |
| 11 | Enferma | semana cumplida | sigue enferma, `semanas_fallidas = 0`, combo no sube |
| 12 | Grave | compra de medicina | 1 dosis pendiente, se muestra enferma |
| 13 | 1 dosis pendiente | compra de medicina | sana, contador a 0 |
| 14 | Sana | compra de medicina | rechazada |
| 15 | Saldo 5 | compra de un objeto de 15 | rechazada |
| 16 | Cosmético en el armario | compra del mismo | rechazada |
| 17 | Reto 90, progreso 40, semana del 7-dic | inicio de semana | objetivo semanal 13 |
| 18 | Semana del 21-dic con cierre el 25 | — | 6 días abiertos; el 25 no cuenta |
| 19 | Semana del 4-ene (reto acaba el 5) | — | 3 (reto) + 5 × 2 (por defecto) = 13 |
| 20 | Dos `registro_dia` para la misma fecha | — | vale el último |
| 21 | Evento anulado | recalcular | como si no existiera |
| 22 | Día sin registrar entre dos registrados | — | cuenta como 0 y aparece en `dias_pendientes` |
| 23 | Corrección retroactiva que deja sin saldo una compra pasada | recalcular | saldo negativo visible, sin error |
| 24 | Alegría 2 días, ritmo "normal" | — | ánimo feliz; al pasar 2 días abiertos vuelve a normal |
| 25 | XP 80 | — | nivel 11, etapa Adulto, la corona deja de estar bloqueada |

---

## 11. Plan de desarrollo

| Fase | Contenido | Hecho cuando |
|---|---|---|
| 0 | Repo, SPEC, `config/` con valores iniciales | Repo creado y SPEC revisado |
| 1 | Motor + tests (§3, §10) | Todos los casos de test pasan |
| 2 | Worker + D1 + PINs + semilla | `/estado` y `/accion` funcionan en local (wrangler dev) y desplegados |
| 3 | Sprites provisionales + `build_sprites.py` + especie provisional | PNG generados y anclajes probados con todos los accesorios |
| 4 | Web: inicio + admin + mensaje para el chat | Se registra un día y se ve la mascota cambiar |
| 5 | Web: tienda + armario | El equipo puede comprar y vestir con el PIN |
| 6 | Lanzamiento | Cargar los días desde el 7-dic, fijar el enlace en el chat y compartir el PIN |
| 7 | Personaje definitivo con el equipo | Votación y sustitución de los sprites |

**Hasta que esté listo:** anota los mPOS de cada día a partir del lunes 7-dic. Al lanzar se registran con su fecha y el estado será exactamente el mismo que si hubiera funcionado desde el principio.

---

## 12. Ideas para el futuro (fuera del alcance actual)

- Logros con insignias (semana perfecta, récord, X semanas de combo máximo).
- Misiones semanales con monedas extra.
- Eventos de temporada (rebajas, Navidad) con objetos exclusivos.
- Votaciones dentro de la web para decidir compras.
- Gráfica de evolución semanal.
- Varias especies desbloqueables.
- Lectura automática del chat, si algún día IT lo permite.

---

## 13. Valores ajustables (resumen de `config/economia.json`)

```json
{
  "niveles": { "a": 2, "b": 1.6 },
  "combo": { "multiplicadores": [1, 1.25, 1.5, 1.75, 2] },
  "objetivo": { "ritmo_minimo_diario": 1, "ritmo_por_defecto_diario": 2 },
  "salud": { "semanas_para_enfermar": 2, "semanas_para_grave": 3, "dosis_enferma": 1, "dosis_grave": 2 },
  "animo": { "umbral_feliz": 1.0, "umbral_normal": 0.6 }
}
```

El bono inicial no está aquí: es un evento `ajuste_monedas` en `config/semilla.json`, para que todo lo que mueve monedas pase por el registro de eventos.
