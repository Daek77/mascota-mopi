"""Genera las piezas PROVISIONALES de Mopi como cuadrículas de texto (sprites/src/).

Los cuerpos y el fondo se dibujan con formas geométricas (elipses con contorno,
sombra y brillo); las caras, efectos y accesorios están escritos a mano abajo.
Cuando exista el diseño definitivo, se sustituyen los .txt (o se dibujan en Piskel)
y este script deja de hacer falta.

Uso:  python3 tools/generar_provisional.py
Escribe también los anclajes de cada etapa en especies/provisional/especie.json.
"""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SRC = RAIZ / "sprites" / "src"
L = 32          # lienzo de 32×32
CX = 16.0       # eje de simetría: entre las columnas 15 y 16


def lienzo():
    return [["." for _ in range(L)] for _ in range(L)]


def elipse(cx, cy, rx, ry):
    """Conjunto de píxeles (x, y) cuyo centro cae dentro de la elipse."""
    return {(x, y) for y in range(L) for x in range(L)
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1}


def contorno(mascara):
    return {(x, y) for (x, y) in mascara
            if any((x + dx, y + dy) not in mascara for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))}


def pintar(g, mascara, cx, cy, rx, ry):
    """Relleno con sombra abajo-derecha, brillo arriba-izquierda y contorno oscuro."""
    borde = contorno(mascara)
    for (x, y) in mascara:
        u, v = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
        if (x, y) in borde:
            g[y][x] = "k"
        elif 0.55 * u + 0.85 * v > 0.55:
            g[y][x] = "s"
        else:
            g[y][x] = "b"
    hx, hy = cx - rx * 0.45, cy - ry * 0.5
    for (x, y) in mascara - borde:
        if (x + 0.5 - hx) ** 2 + (y + 0.5 - hy) ** 2 <= 1.6:
            g[y][x] = "l"


def cuerpo(etapa):
    """Devuelve (cuadrícula, anclajes) de una etapa."""
    g = lienzo()
    if etapa == 0:  # huevo
        base, w, h = 29, 12.6, 17
        rx, ry, cy = w / 2, h / 2, base - h / 2
        def dentro(x, y):  # elipse que se estrecha hacia arriba
            v = (y + 0.5 - cy) / ry
            rxv = rx * (0.72 + 0.28 * (v + 1)) if v < 0 else rx
            return ((x + 0.5 - CX) / rxv) ** 2 + v ** 2 <= 1
        m = {(x, y) for y in range(L) for x in range(L) if dentro(x, y)}
        borde = contorno(m)
        for (x, y) in m:
            g[y][x] = "k" if (x, y) in borde else ("E" if (x + 0.5 - CX) / rx * 0.5 + (y + 0.5 - cy) / ry * 0.9 > 0.5 else "e")
        for (x, y) in ((12, 19), (13, 19), (19, 15), (18, 24), (19, 24), (13, 25)):
            if (x, y) in m - borde:
                g[y][x] = "p"
        top = min(y for _, y in m)
        anc = {"cabeza": [16, top], "cara": [16, round(cy + 1)], "cuello": [16, round(cy + ry * 0.55)],
               "espalda": [16, round(cy - 1)], "traje": [0, 0], "fondo": [0, 0]}
        return g, anc, m

    w, h = {1: (14, 11), 2: (17, 14), 3: (19, 16), 4: (21, 19), 5: (23, 21)}[etapa]
    base = 28
    rx, ry, cy = w / 2, h / 2, base - h / 2
    top = base - h
    m = set(elipse(CX, cy, rx, ry))
    if etapa >= 2:  # pies
        for s in (-1, 1):
            m |= elipse(CX + s * rx * 0.42, base + 0.2, 2.6, 1.6)
    if etapa >= 3:  # orejas y bracitos
        for s in (-1, 1):
            ex = int(CX + s * rx * 0.48)          # columna central de la oreja (simétrica)
            for y, (a, z) in ((top - 2, (0, 0)), (top - 1, (-1, 1)), (top, (-1, 1))):
                for d in range(a, z + 1):
                    m.add((ex + d, y))
            m |= elipse(CX + s * (rx + 0.3), cy + 1.5, 1.6, 2.2)
    if etapa >= 4:  # colita
        m |= elipse(CX + rx + 0.8, cy + ry * 0.45, 2.0, 1.6)
    pintar(g, m, CX, cy, rx, ry)
    if etapa == 5:  # leyenda: estrella en la frente y destellos
        sx, sy = 15, top + 3
        for (x, y) in ((sx, sy - 1), (sx - 1, sy), (sx, sy), (sx + 1, sy), (sx, sy + 1),
                       (sx + 1, sy - 1), (sx + 1, sy + 1), (sx + 2, sy)):
            g[y][x] = "y"
        for (x, y) in ((2, 6), (3, 5), (3, 7), (4, 6), (28, 12), (27, 11), (27, 13), (26, 12)):
            g[y][x] = "y"
    anc = {"cabeza": [16, top], "cara": [16, round(cy - ry * 0.05)],
           "cuello": [16, round(cy + ry * 0.62)], "espalda": [16, round(cy - ry * 0.35)],
           "traje": [0, 0], "fondo": [0, 0]}
    return g, anc, m


def fondo_nieve():
    g = [["i"] * L for _ in range(L)]
    for y in range(26, L):
        for x in range(L):
            g[y][x] = "w"
    for x in range(L):  # borde ondulado del suelo
        if x % 6 in (0, 1, 5):
            g[25][x] = "w"
    for (x, y) in ((3, 3), (9, 7), (14, 2), (22, 5), (28, 9), (5, 13), (26, 17), (11, 18), (2, 21), (20, 12), (29, 22)):
        g[y][x] = "w"
    return g


# ---- trajes: se recortan a la forma del cuerpo de cada etapa ----
# Cada patrón recibe (x, y, fila relativa 0..1 desde arriba del traje) y devuelve un color o "." (se ve el cuerpo).

def _chaleco(x, y, f, rx):
    """Chaleco de trabajo: azul, cerrado con cremallera y sin mangas (los bracitos quedan fuera)."""
    d = abs(x + 0.5 - CX)
    if d > rx - 0.5:
        return "."                        # sin mangas
    if x == 15 and y % 2 == 0:
        return "i"                        # cremallera
    if 0.15 <= f <= 0.3 and 5 <= d <= 6.5 and x > CX:
        return "i"                        # bolsillo en el pecho
    return "n"

def _rayas(x, y, f, rx):
    return "n" if y % 2 == 0 else "w"

def _sudadera(x, y, f, rx):
    d = abs(x + 0.5 - CX)
    if f < 0.25 and d in (1.5,) :
        return "w"                        # cordones
    if f > 0.6 and d <= 3:
        return "R"                        # bolsillo
    return "r"

def _jersey(x, y, f, rx):
    if 0.35 <= f <= 0.6:
        return "w" if (x + y) % 2 == 0 else "r"   # franja navideña
    return "g"

def _heroe(x, y, f, rx):
    d = abs(x + 0.5 - CX)
    if f > 0.75:
        return "Y"                        # cinturón
    if f < 0.5 and d <= 1.5:
        return "y"                        # emblema
    return "r"

TRAJES = {"chaleco_azul": _chaleco, "camiseta_rayas": _rayas, "sudadera": _sudadera,
          "jersey_navideno": _jersey, "traje_heroe": _heroe}


RADIO_X = {0: 6.3, 1: 7, 2: 8.5, 3: 9.5, 4: 10.5, 5: 11.5}   # medio ancho del cuerpo en cada etapa


def traje(patron, g_cuerpo, mascara, anc, etapa):
    """Traje de una etapa: cubre el cuerpo desde justo debajo de los ojos (sin pies ni colita).
    La cara se dibuja encima, así que la boca queda sobre el traje."""
    g = lienzo()
    arriba = anc["cara"][1] + 2
    abajo = 28 if etapa == 0 else 27
    xs = [x for x, _ in mascara]
    izq, der = min(xs), max(xs)
    if etapa >= 4:
        der -= 3                          # sin la colita
    zona = [(x, y) for (x, y) in mascara if arriba <= y <= abajo and izq <= x <= der]
    # escote: hueco alrededor de la boca (filas cara+2 y cara+3) para que siempre se vea
    boca = anc["cara"][1] + 2
    zona = [(x, y) for (x, y) in zona if not (boca <= y <= boca + 1 and abs(x + 0.5 - CX) <= 3.5)]
    for (x, y) in zona:
        if g_cuerpo[y][x] == "k":
            if patron(x, y, 0.5, RADIO_X[etapa]) != "." or abs(x + 0.5 - CX) <= RADIO_X[etapa]:
                g[y][x] = "k"             # se mantiene el contorno
        else:
            c = patron(x, y, (y - arriba) / max(1, abajo - arriba), RADIO_X[etapa])
            if c != ".":
                g[y][x] = c
    return g


def recortar(g):
    """Recorta una cuadrícula a su contenido (para los iconos de la tienda)."""
    filas = [y for y in range(L) if any(c != "." for c in g[y])]
    cols = [x for x in range(L) if any(g[y][x] != "." for y in range(L))]
    return [g[y][min(cols):max(cols) + 1] for y in range(min(filas), max(filas) + 1)]


def fondo_parque():
    g = [["i"] * L for _ in range(L)]
    for (cx, cy, r) in ((7, 5, 2.2), (10, 5, 2.6), (13, 6, 2), (23, 9, 2), (26, 8, 2.5)):
        for (x, y) in elipse(cx, cy, r, r * 0.6):
            g[y][x] = "w"                  # nubes
    for y in range(24, L):
        for x in range(L):
            g[y][x] = "G" if (x * 7 + y * 3) % 11 == 0 else "g"
    for y in range(15, 24):
        g[y][4] = g[y][5] = "t"            # tronco
    for (x, y) in elipse(4.5, 12, 4.5, 4.5):
        g[y][x] = "G" if (x + y) % 5 == 0 else "g"
    return g


def fondo_playa():
    g = [["i"] * L for _ in range(L)]
    for (x, y) in elipse(25.5, 5.5, 3.2, 3.2):
        g[y][x] = "y"
    for y in range(17, 23):
        for x in range(L):
            g[y][x] = "w" if (y in (18, 21) and (x + y) % 6 < 2) else "n"
    for y in range(23, L):
        for x in range(L):
            g[y][x] = "E" if (x * 5 + y * 7) % 13 == 0 else "e"
    return g


def fondo_noche():
    g = [["k"] * L for _ in range(L)]
    luna = elipse(6.5, 6.5, 3.5, 3.5) - elipse(8, 5.5, 3, 3)
    for (x, y) in luna:
        g[y][x] = "e"
    for (x, y) in ((14, 3), (20, 6), (27, 2), (24, 12), (11, 10), (29, 9), (17, 14), (3, 15), (28, 18)):
        g[y][x] = "y" if (x + y) % 2 else "w"
    for x in range(L):
        h = 27 - (2 if 6 <= x <= 13 else 0) - (1 if 20 <= x <= 27 else 0)
        for y in range(h, L):
            g[y][x] = "M"
    return g


def fondo_espacio():
    g = [["k"] * L for _ in range(L)]
    for (x, y) in ((2, 2), (9, 4), (15, 1), (29, 3), (5, 11), (28, 15), (12, 26), (3, 29), (26, 28), (20, 19), (8, 18)):
        g[y][x] = "w" if (x * y) % 3 else "y"
    for (x, y) in elipse(24.5, 8.5, 4, 4):
        g[y][x] = "M" if (x - 21) + (y - 5) > 5 else "m"
    for x in range(18, 31):
        if g[9][x] == "k" or abs(x - 24.5) > 4:
            g[9][x] = "o"
    for (x, y) in elipse(5.5, 23.5, 2, 2):
        g[y][x] = "o"
    return g


def capa():
    filas = []
    for i in range(12):
        ancho = 14 + i
        ancho -= ancho % 2
        pad = (26 - ancho) // 2
        fila = "." * pad + "R" + "r" * (ancho - 2) + "R" + "." * pad
        filas.append(fila)
    filas[-1] = filas[-1].replace("r", "R")
    return filas


# ---- piezas escritas a mano (pivote: punto que se coloca sobre el anclaje) ----

CARAS = {  # 10×5, pivote (5, 1): fila de los ojos
    "feliz":   ["..k....k..", ".k.k..k.k.", "..........", "c..k..k..c", "....kk...."],
    "normal":  ["..........", "..k....k..", "..k....k..", "..........", "....kk...."],
    "triste":  [".k......k.", "..k....k..", "..k....k..", "....kk....", "...k..k..."],
    "enfermo": ["..........", ".kkk..kkk.", "..........", "..k.kk.k..", "...k..k..."],
    "grave":   [".k.k..k.k.", "..k....k..", ".k.k..k.k.", "....kk....", "...k..k..."],
    # fotograma de parpadeo (para la animación): ojos cerrados, boca neutra
    "parpadeo": ["..........", ".kk....kk.", "..........", "..........", "....kk...."],
}

CORAZON = [".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."]

EFECTOS = {
    "gota":  ([".n.", "nin", "nin", ".n."], [-6, 3], "cara"),
    "hielo": (["..nnnnnn..", ".niiiiiin.", "niiwiiiiin", "nnnnnnnnnn"], [5, 3], "cabeza"),
}

ACCESORIOS = {
    "gorra": ([
        "....nnnn....",
        "..nnnnnnnn..",
        ".nnnnwwnnnn.",
        ".nnnnnnnnnn.",
        "kkkkkkkkkkkk",
    ], [6, 4]),
    "gorro_navidad": ([
        "........ww",
        ".......rww",
        "......rrr.",
        ".....rrrr.",
        "....rrrrr.",
        "..rrrrrrr.",
        ".rrrrrrrr.",
        "wwwwwwwwww",
    ], [5, 7]),
    "corona": ([
        "y...yy...y",
        "yy.yyyy.yy",
        "yyyyyyyyyy",
        "yyRyyyyRyy",
        "YYYYYYYYYY",
    ], [5, 4]),
    "gafas_sol": ([
        "kkkkkkkkkkkk",
        ".kkkk..kkkk.",
        "..kk....kk..",
    ], [6, 1]),
    "pajarita": ([
        "rr....rr",
        "rrrRRrrr",
        "rr....rr",
    ], [4, 1]),
    "bufanda": ([
        "rwrwrwrwrwrwrw",
        "rrrrrrrrrrrrrr",
        "..........rw..",
        "..........wr..",
    ], [7, 1]),
    "capa": (capa(), [13, 0]),
    "fondo_nieve": ([("".join(f)) for f in fondo_nieve()], [0, 0]),
    "fondo_parque": ([("".join(f)) for f in fondo_parque()], [0, 0]),
    "fondo_playa": ([("".join(f)) for f in fondo_playa()], [0, 0]),
    "fondo_noche": ([("".join(f)) for f in fondo_noche()], [0, 0]),
    "fondo_espacio": ([("".join(f)) for f in fondo_espacio()], [0, 0]),
    "gorro_fiesta": ([
        "...cc...",
        "...yy...",
        "...rr...",
        "..yyyy..",
        "..rrrr..",
        ".yyyyyy.",
        ".rrrrrr.",
        "yyyyyyyy",
    ], [4, 7]),
    "gorro_lana": ([
        "....ww....",
        "...wwww...",
        "..mmmmmm..",
        ".mmmmmmmm.",
        ".mMmMmMmM.",
        "mmmmmmmmmm",
        "MMMMMMMMMM",
    ], [5, 6]),
    "sombrero_vaquero": ([
        "....tttttt....",
        "...tttttttt...",
        "...tYYYYYYt...",
        "...tttttttt...",
        "tttttttttttttt",
    ], [7, 4]),
    "sombrero_copa": ([
        "..kkkkkk..",
        "..kkkkkk..",
        "..kkkkkk..",
        "..kkkkkk..",
        "..rrrrrr..",
        "..kkkkkk..",
        "kkkkkkkkkk",
    ], [5, 6]),
    "casco_vikingo": ([
        "k............k",
        "EE..nnnnnn..EE",
        ".EEnnnnnnnnEE.",
        "..nnniinnnnn..",
        "..nnnnnnnnnn..",
        "..YYYYYYYYYY..",
    ], [7, 5]),
}


ICONOS = {  # para la tienda: objetos que no se llevan puestos
    "medicina": [
        ".kkkkkkkkkk.",
        "kwwwwkrrrrrk",
        "kwwwwkrrrrrk",
        "kEEEEkRRRRRk",
        ".kkkkkkkkkk.",
    ],
    "galleta": [
        "...kkkk...",
        ".kkEEEEkk.",
        ".kEEkEEEk.",
        "kEEEEEEEEk",
        "kEkEEEEkEk",
        "kEEEEEEEEk",
        "kEEEkEEEEk",
        ".kEEEEEEk.",
        ".kkEEEEkk.",
        "...kkkk...",
    ],
    "pelota": [
        "...kkkk...",
        ".kkrrrrkk.",
        ".kwrrrrrk.",
        "krwrrrrrrk",
        "kyyyyyyyyk",
        "kyyyyyyyyk",
        "kRrrrrrrRk",
        ".kRrrrrRk.",
        ".kkRRRRkk.",
        "...kkkk...",
    ],
}


def escribir(ruta, filas):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text("\n".join("".join(f) for f in filas) + "\n")


def main():
    especie_path = RAIZ / "especies" / "provisional" / "especie.json"
    especie = json.loads(especie_path.read_text())
    cuerpos = []
    for i, etapa in enumerate(especie["etapas"]):
        g, anc, m = cuerpo(i)
        cuerpos.append((g, anc, m))
        escribir(SRC / "provisional" / f"cuerpo_{i}.txt", g)
        etapa["sprite"] = f"provisional/cuerpo_{i}"
        etapa["anclajes"] = anc
    for nombre, filas in CARAS.items():
        escribir(SRC / "provisional" / f"cara_{nombre}.txt", filas)
    for nombre, (filas, _, _) in EFECTOS.items():
        escribir(SRC / "provisional" / f"efecto_{nombre}.txt", filas)
    especie["caras"] = {n: {"sprite": f"provisional/cara_{n}", "pivote": [5, 1], "anclaje": "cara"} for n in CARAS}
    escribir(SRC / "provisional" / "corazon.txt", CORAZON)
    especie["animacion"] = {"corazon": "provisional/corazon"}
    especie["efectos"] = {
        "enferma": [{"sprite": "provisional/efecto_gota", "pivote": EFECTOS["gota"][1], "anclaje": "cara"}],
        "grave": [{"sprite": "provisional/efecto_hielo", "pivote": EFECTOS["hielo"][1], "anclaje": "cabeza"},
                  {"sprite": "provisional/efecto_gota", "pivote": EFECTOS["gota"][1], "anclaje": "cara"}],
    }
    especie_path.write_text(json.dumps(especie, indent=2, ensure_ascii=False) + "\n")

    tienda_path = RAIZ / "config" / "tienda.json"
    tienda = json.loads(tienda_path.read_text())
    for item in tienda:
        if item["id"] in ACCESORIOS:
            filas, pivote = ACCESORIOS[item["id"]]
            escribir(SRC / "accesorios" / f"{item['id']}.txt", filas)
            item["sprite"] = f"accesorios/{item['id']}"
            item["pivote"] = pivote
        elif item["id"] in TRAJES:
            # un sprite por etapa (sprite_0 … sprite_5) + un icono recortado para la tienda
            for i, (g, anc, m) in enumerate(cuerpos):
                t = traje(TRAJES[item["id"]], g, m, anc, i)
                escribir(SRC / "trajes" / f"{item['id']}_{i}.txt", t)
                if i == 2:
                    # icono de la tienda: Mopi (etapa Peque) con el traje y la cara normal
                    icono = [fila[:] for fila in g]
                    for y in range(L):
                        for x in range(L):
                            if t[y][x] != ".":
                                icono[y][x] = t[y][x]
                    cx, cy = anc["cara"]
                    for dy, fila in enumerate(CARAS["normal"]):
                        for dx, c in enumerate(fila):
                            if c != ".":
                                icono[cy - 1 + dy][cx - 5 + dx] = c
                    escribir(SRC / "iconos" / f"{item['id']}.txt", recortar(icono))
            item["sprite"] = f"trajes/{item['id']}"
            item["por_etapa"] = True
            item["pivote"] = [0, 0]
            item["icono"] = f"iconos/{item['id']}"
        elif item["id"] in ICONOS:
            escribir(SRC / "iconos" / f"{item['id']}.txt", ICONOS[item["id"]])
            item["sprite"] = f"iconos/{item['id']}"
    tienda_path.write_text("[\n" + ",\n".join("  " + json.dumps(i, ensure_ascii=False) for i in tienda) + "\n]\n")
    print("Piezas provisionales generadas en", SRC.relative_to(RAIZ))


if __name__ == "__main__":
    main()
