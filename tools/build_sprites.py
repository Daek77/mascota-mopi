"""Convierte las cuadrículas de texto de sprites/src/ en PNG para la web (web/sprites/).

Cada .txt es una cuadrícula: un carácter por píxel, según sprites/paleta.json
("." = transparente). El script comprueba que:
  - todas las filas miden lo mismo y el sprite cabe en 32×32,
  - solo se usan colores de la paleta.
Si un PNG se ha retocado a mano en Piskel, basta con borrar su .txt: el PNG se respeta.

Uso:  python3 tools/build_sprites.py
"""
import json
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
SRC = RAIZ / "sprites" / "src"
OUT = RAIZ / "web" / "sprites"
MAX = 32


def hex_a_rgba(h):
    return (0, 0, 0, 0) if h is None else (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 255)


def cargar(ruta, paleta):
    filas = [f for f in ruta.read_text().splitlines() if f]
    errores = []
    if not filas:
        errores.append("está vacío")
        return None, errores
    ancho = len(filas[0])
    if any(len(f) != ancho for f in filas):
        errores.append("las filas no miden todas lo mismo")
    if ancho > MAX or len(filas) > MAX:
        errores.append(f"mide {ancho}×{len(filas)}, el máximo es {MAX}×{MAX}")
    raros = {c for f in filas for c in f} - paleta.keys()
    if raros:
        errores.append(f"usa caracteres fuera de la paleta: {''.join(sorted(raros))}")
    return filas, errores


def main():
    paleta = json.loads((RAIZ / "sprites" / "paleta.json").read_text())
    colores = {c: hex_a_rgba(h) for c, h in paleta.items()}
    total, fallos = 0, []
    for txt in sorted(SRC.rglob("*.txt")):
        rel = txt.relative_to(SRC).with_suffix("")
        filas, errores = cargar(txt, paleta)
        if errores:
            fallos.append(f"{rel}: " + "; ".join(errores))
            continue
        img = Image.new("RGBA", (len(filas[0]), len(filas)))
        img.putdata([colores[c] for f in filas for c in f])
        destino = OUT / rel.with_suffix(".png")
        destino.parent.mkdir(parents=True, exist_ok=True)
        img.save(destino)
        total += 1
    for f in fallos:
        print("ERROR", f, file=sys.stderr)
    print(f"{total} sprites generados en {OUT.relative_to(RAIZ)}")
    sys.exit(1 if fallos else 0)


if __name__ == "__main__":
    main()
