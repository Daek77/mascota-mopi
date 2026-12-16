"""Hoja de prueba: compone la mascota por capas, igual que lo hará la web, para
comprobar a ojo que caras, accesorios y efectos encajan en todas las etapas.

Uso:  python3 tools/hoja_prueba.py   ->  docs/hoja_prueba.png
Orden de capas (SPEC §8.2): fondo, espalda, cuerpo, expresión, cuello, cara, cabeza, efectos.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
SPR = RAIZ / "web" / "sprites"
ESC = 6                       # cada píxel se ve como 6×6
CELDA = 32 * ESC + 12
ORDEN = ["fondo", "espalda", "cuerpo", "traje", "expresion", "cuello", "cara", "cabeza", "efectos"]

especie = json.loads((RAIZ / "especies" / "provisional" / "especie.json").read_text())
tienda = {i["id"]: i for i in json.loads((RAIZ / "config" / "tienda.json").read_text())}


def sprite(nombre):
    return Image.open(SPR / f"{nombre}.png").convert("RGBA")


def componer(etapa, cara="normal", salud="sana", equipado=None):
    """Devuelve la imagen 32×32 de la mascota con todas sus capas."""
    e = especie["etapas"][etapa]
    anc = e["anclajes"]
    capas = {k: [] for k in ORDEN}
    capas["cuerpo"].append((e["sprite"], [0, 0], [0, 0]))
    nombre_cara = {"enferma": "enfermo", "grave": "grave"}.get(salud, cara)
    c = especie["caras"][nombre_cara]
    capas["expresion"].append((c["sprite"], c["pivote"], anc[c["anclaje"]]))
    for hueco, item_id in (equipado or {}).items():
        it = tienda[item_id]
        nombre = f'{it["sprite"]}_{etapa}' if it.get("por_etapa") else it["sprite"]
        capas[hueco].append((nombre, it["pivote"], anc[hueco]))
    for ef in especie["efectos"].get(salud, []):
        capas["efectos"].append((ef["sprite"], ef["pivote"], anc[ef["anclaje"]]))
    img = Image.new("RGBA", (32, 32))
    for capa in ORDEN:
        for nombre, piv, a in capas[capa]:
            img.alpha_composite(sprite(nombre), (a[0] - piv[0], a[1] - piv[1]))
    return img


def main():
    filas = []
    filas.append(("Etapas", [(componer(i, "feliz"), e["nombre"]) for i, e in enumerate(especie["etapas"])]))
    filas.append(("Caras (Joven)", [(componer(3, c), c) for c in ["feliz", "normal", "triste"]]
                  + [(componer(3, salud="enferma"), "enferma"), (componer(3, salud="grave"), "grave")]))
    for hueco_items in (["gorra", "gorro_navidad", "corona", "gorro_fiesta", "gorro_lana", "sombrero_vaquero",
                         "sombrero_copa", "casco_vikingo"],
                        ["chaleco_azul", "camiseta_rayas", "sudadera", "jersey_navideno", "traje_heroe"],
                        ["gafas_sol", "pajarita", "bufanda"]):
        for item in hueco_items:
            h = tienda[item]["hueco"]
            filas.append((item, [(componer(i, "normal", equipado={h: item}), especie["etapas"][i]["nombre"])
                                 for i in range(6)]))
    filas.append(("capa / fondo", [(componer(i, "feliz", equipado={"espalda": "capa", "fondo": "fondo_nieve"}),
                                    especie["etapas"][i]["nombre"]) for i in range(6)]))
    filas.append(("Fondos", [(componer(3, "feliz", equipado={"fondo": f}), f.replace("fondo_", ""))
                             for f in ["fondo_nieve", "fondo_parque", "fondo_playa", "fondo_noche", "fondo_espacio"]]))
    filas.append(("Combinado", [
        (componer(1, "feliz", equipado={"cabeza": "gorro_navidad", "cuello": "bufanda", "fondo": "fondo_nieve"}), "Navidad"),
        (componer(3, "normal", equipado={"cabeza": "gorra", "cara": "gafas_sol", "cuello": "pajarita"}), "Chulo"),
        (componer(5, "feliz", equipado={"cabeza": "corona", "espalda": "capa", "cuello": "pajarita"}), "Rey"),
        (componer(2, salud="grave", equipado={"cuello": "bufanda"}), "Grave+bufanda"),
        (componer(0, "triste"), "Huevo triste"),
        (componer(0, salud="enferma", equipado={"cabeza": "gorra"}), "Huevo enfermo"),
    ]))
    ancho = 150 + 6 * CELDA
    alto = len(filas) * (CELDA + 22)
    hoja = Image.new("RGBA", (ancho, alto), (245, 245, 245, 255))
    d = ImageDraw.Draw(hoja)
    try:  # fuente con tildes si está disponible
        d.font = ImageFont.truetype("DejaVuSans.ttf", 13)
    except OSError:
        pass
    for r, (titulo, celdas) in enumerate(filas):
        y = r * (CELDA + 22)
        d.text((8, y + CELDA // 2), titulo, fill=(40, 40, 40, 255))
        for c, (img, etiqueta) in enumerate(celdas):
            x = 150 + c * CELDA
            d.rectangle([x, y, x + 32 * ESC, y + 32 * ESC], fill=(255, 255, 255, 255), outline=(220, 220, 220, 255))
            hoja.alpha_composite(img.resize((32 * ESC, 32 * ESC), Image.NEAREST), (x, y))
            d.text((x, y + 32 * ESC + 4), etiqueta, fill=(90, 90, 90, 255))
    salida = RAIZ / "docs" / "hoja_prueba.png"
    salida.parent.mkdir(exist_ok=True)
    hoja.save(salida)
    print("Hoja de prueba en", salida.relative_to(RAIZ))


if __name__ == "__main__":
    main()
