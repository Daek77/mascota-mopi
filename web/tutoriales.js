// Tutoriales: cada función nueva de Mopi añade aquí su tutorial (regla del proyecto, ver CLAUDE.md).
// Cada móvil recuerda qué tutoriales ha visto; al entrar se muestran los que falten, en orden.
// Siempre se pueden saltar con el botón de arriba.
import { dibujar, dibujarObjeto } from './render.js?v=__VERSION__';

const SIN_ROPA = { cabeza: null, cara: null, cuello: null, traje: null, espalda: null, fondo: null };
const mopi = (etapa, extra = {}) => ({ tipo: 'mopi', mascota: { etapa, expresion: 'feliz', animo: 'feliz', salud: 'sana', equipado: SIN_ROPA, ...extra } });

/**
 * Lista de tutoriales. Para añadir uno: { id único, pasos: [{ titulo, texto, dibujo }] }.
 * `texto` puede ser una función (ctx) => string, con ctx = { nombre, tienda }.
 * `dibujo`: mopi(etapa, {...}) o { tipo: 'objeto', id } (un objeto de la tienda) o null.
 */
export const TUTORIALES = [
  {
    id: 'bienvenida',
    pasos: [
      {
        titulo: ({ nombre }) => `¡Hola! Soy ${nombre}`,
        texto: ({ nombre }) => `Soy la mascota del equipo. Crezco con los cobros que hacemos con mPOS: cada mPOS me da de comer. ${nombre} es de todos, ¡así que me cuidamos entre todos!`,
        dibujo: mopi(1),
      },
      {
        titulo: () => 'Cada mPOS cuenta',
        texto: () => 'Cada cobro con mPOS me da experiencia (XP) y monedas. Con la XP subo de nivel y, de vez en cuando, evoluciono: de huevo hasta leyenda. Lo ganado nunca se pierde.',
        dibujo: mopi(3),
      },
      {
        titulo: () => 'El objetivo de la semana',
        texto: () => 'Cada semana hay un objetivo de mPOS para todo el equipo. Si lo cumplimos, sube el combo y cada mPOS da más monedas (hasta el doble). Si no, el combo vuelve a empezar.',
        dibujo: mopi(4, { equipado: { ...SIN_ROPA, cabeza: 'corona' } }),
      },
      {
        titulo: () => 'Cuídame',
        texto: ({ tienda }) => `Si pasamos 2 semanas seguidas sin cumplir, me pongo enfermo; con 3, grave. No me muero, pero necesito medicina de la tienda (${tienda.find(i => i.tipo === 'medicina')?.precio ?? '?'} monedas) para curarme.`,
        dibujo: mopi(2, { expresion: 'enfermo', salud: 'enferma' }),
      },
      {
        titulo: () => 'Tienda y armario',
        texto: () => 'Con las monedas podéis comprarme comida y juguetes (me alegran) y ropa para el armario. La galleta, además, da una moneda extra por cada mPOS de ese día. Para comprar hace falta el PIN del equipo.',
        dibujo: mopi(3, { equipado: { ...SIN_ROPA, cabeza: 'gorra', cara: 'gafas_sol', cuello: 'pajarita' } }),
      },
      {
        titulo: () => 'Cada día, un parte',
        texto: ({ nombre }) => `Al cerrar se apuntan los mPOS del día y por la mañana veréis cómo estoy. Seguid escribiendo "+1mpos" en el chat como siempre. ¡Y tocadme en la pantalla para saludarme! Este tutorial se puede volver a ver con el botón «?» de arriba.`,
        dibujo: mopi(5, { equipado: { ...SIN_ROPA, cuello: 'bufanda', fondo: 'fondo_nieve' } }),
      },
    ],
  },
  {
    id: 'trajes',
    pasos: [
      {
        titulo: () => '¡Novedad: trajes!',
        texto: ({ nombre }) => `Ahora ${nombre} puede llevar trajes, como un chaleco azul o un jersey navideño. Se adaptan a su tamaño en cada etapa, así que le seguirán valiendo cuando evolucione.`,
        dibujo: mopi(3, { equipado: { ...SIN_ROPA, traje: 'chaleco_azul' } }),
      },
      {
        titulo: () => 'Más gorros y fondos',
        texto: () => 'También han llegado gorros nuevos (de fiesta, de lana, vaquero, de copa y un casco vikingo) y fondos de parque, playa, noche y espacio. Los encontrarás en la tienda, ordenados por tipo.',
        dibujo: mopi(4, { equipado: { ...SIN_ROPA, cabeza: 'sombrero_vaquero', traje: 'camiseta_rayas', fondo: 'fondo_playa' } }),
      },
    ],
  },
  {
    id: 'galleta-bonus',
    pasos: [
      {
        titulo: () => 'La galleta da monedas',
        texto: ({ tienda }) => {
          const g = tienda.find(i => i.id === 'galleta');
          return `Ahora la galleta, además de alegrarme, da +${g?.bonus_monedas ?? 1} moneda extra por cada mPOS de ese día, sumada al combo. Cuesta ${g?.precio ?? 3} monedas y solo se puede comprar una al día: compensa los días que hagamos 3 mPOS o más.`;
        },
        dibujo: { tipo: 'objeto', id: 'galleta' },
      },
    ],
  },
];

/** Tutoriales que este móvil aún no ha visto. */
export function pendientes(vistos) {
  return TUTORIALES.filter(t => !vistos.includes(t.id));
}

/** Muestra un tutorial. Se resuelve al terminarlo o saltarlo. */
export function mostrarTutorial(tutorial, ctx) {
  const { especie, tienda } = ctx;
  return new Promise(terminar => {
    let i = 0;
    const capa = document.createElement('div');
    capa.className = 'tutorial';
    capa.setAttribute('role', 'dialog');
    capa.setAttribute('aria-modal', 'true');
    capa.innerHTML = `
      <div class="tutorial-caja">
        <div class="tutorial-cabecera">
          <span class="tutorial-puntos" aria-hidden="true"></span>
          <button class="mini secundario" data-saltar>Saltar tutorial</button>
        </div>
        <canvas class="tutorial-dibujo" width="32" height="32"></canvas>
        <h2 class="tutorial-titulo" tabindex="-1"></h2>
        <p class="tutorial-texto"></p>
        <div class="tutorial-pie">
          <button class="secundario" data-atras>Atrás</button>
          <button data-siguiente>Siguiente</button>
        </div>
      </div>`;
    document.body.appendChild(capa);
    const q = s => capa.querySelector(s);
    const val = v => (typeof v === 'function' ? v(ctx) : v);

    async function pintar() {
      const paso = tutorial.pasos[i];
      const ultimo = i === tutorial.pasos.length - 1;
      q('.tutorial-puntos').innerHTML = tutorial.pasos.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      q('.tutorial-titulo').textContent = val(paso.titulo);
      q('.tutorial-texto').textContent = val(paso.texto);
      q('[data-atras]').style.visibility = i === 0 ? 'hidden' : 'visible';
      q('[data-siguiente]').textContent = ultimo ? '¡Empezar!' : 'Siguiente';
      q('[data-saltar]').style.visibility = ultimo ? 'hidden' : 'visible';
      q('.tutorial-titulo').focus();
      const lienzo = q('.tutorial-dibujo');
      lienzo.width = lienzo.height = 32;
      const d = paso.dibujo;
      lienzo.hidden = !d;
      if (d?.tipo === 'mopi') await dibujar(lienzo, d.mascota, especie, tienda);
      else if (d?.tipo === 'objeto') await dibujarObjeto(lienzo, tienda.find(it => it.id === d.id));
    }
    function cerrar() {
      document.removeEventListener('keydown', teclas);
      capa.remove();
      terminar();
    }
    function teclas(e) {
      if (e.key === 'ArrowRight') q('[data-siguiente]').click();
      if (e.key === 'ArrowLeft' && i > 0) q('[data-atras]').click();
      if (e.key === 'Escape') cerrar();
    }
    q('[data-saltar]').addEventListener('click', cerrar);
    q('[data-atras]').addEventListener('click', () => { if (i > 0) { i--; pintar(); } });
    q('[data-siguiente]').addEventListener('click', () => {
      if (i < tutorial.pasos.length - 1) { i++; pintar(); } else cerrar();
    });
    document.addEventListener('keydown', teclas);
    pintar();
  });
}
