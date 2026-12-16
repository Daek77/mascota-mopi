// Comprueba que la configuración y los sprites encajan: cada sprite referenciado
// existe, cada anclaje usado está definido en todas las etapas y no hay huecos raros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { config } from './ayuda.js';
import { HUECOS } from '../tienda.js';

const existe = nombre => existsSync(new URL(`../../web/sprites/${nombre}.png`, import.meta.url));
const { especie, tienda } = config;

test('cada etapa tiene sprite y todos los anclajes', () => {
  for (const e of especie.etapas) {
    assert.ok(existe(e.sprite), `falta ${e.sprite}`);
    for (const h of HUECOS) assert.ok(Array.isArray(e.anclajes[h]), `${e.nombre} sin anclaje ${h}`);
  }
});

test('hay cara para cada ánimo y estado de salud, con su sprite', () => {
  for (const c of ['feliz', 'normal', 'triste', 'enfermo', 'grave']) {
    assert.ok(especie.caras[c], `falta la cara ${c}`);
    assert.ok(existe(especie.caras[c].sprite), `falta ${especie.caras[c].sprite}`);
  }
  for (const capas of Object.values(especie.efectos)) for (const ef of capas) assert.ok(existe(ef.sprite));
});

test('cada cosmético tiene hueco válido, sprite y pivote', () => {
  for (const it of tienda.filter(i => i.tipo === 'cosmetico')) {
    assert.ok(HUECOS.includes(it.hueco), `${it.id}: hueco ${it.hueco}`);
    const nombres = it.por_etapa ? especie.etapas.map((_, i) => `${it.sprite}_${i}`) : [it.sprite];
    for (const n of nombres) assert.ok(existe(n), `${it.id}: falta ${n}`);
    if (it.icono) assert.ok(existe(it.icono), `${it.id}: falta ${it.icono}`);
    assert.equal(it.pivote.length, 2, `${it.id}: pivote`);
  }
});
