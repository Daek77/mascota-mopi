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
               "espalda": [16, round(cy - 1)], "fondo": [0, 0]}
        return g, anc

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
           "cuello": [16, round(cy + ry * 0.62)], "espalda": [16, round(cy - ry * 0.35)], "fondo": [0, 0]}
    return g, anc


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
    for i, etapa in enumerate(especie["etapas"]):
        g, anc = cuerpo(i)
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
        elif item["id"] in ICONOS:
            escribir(SRC / "iconos" / f"{item['id']}.txt", ICONOS[item["id"]])
            item["sprite"] = f"iconos/{item['id']}"
    tienda_path.write_text("[\n" + ",\n".join("  " + json.dumps(i, ensure_ascii=False) for i in tienda) + "\n]\n")
    print("Piezas provisionales generadas en", SRC.relative_to(RAIZ))


if __name__ == "__main__":
    main()
