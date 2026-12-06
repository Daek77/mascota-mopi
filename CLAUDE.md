# Mascota Mopi — reglas del proyecto

Lee `SPEC.md` antes de cambiar nada. Resumen de cómo está montado: `README.md`.

## Reglas obligatorias
1. **Cada función nueva lleva su tutorial.** Añade una entrada en `web/tutoriales.js` (`TUTORIALES`) con
   un `id` nuevo y unos pocos pasos. Los móviles muestran al entrar los tutoriales que no han visto,
   y siempre se pueden saltar.
2. **Los artículos nuevos de la tienda se anuncian solos.** Basta con añadirlos a `config/tienda.json`
   (con su sprite): la web los detecta, avisa al entrar y los marca como "Nuevo". No borres ni
   renombres el `id` de un artículo existente: el armario y el historial lo usan.
3. **Sin nombres de personas ni de la empresa** en código, datos, textos o commits.
4. Las reglas del juego viven en `motor/` (JS puro, con tests). La web y la API no deciden reglas.
5. Todo cambio pasa `npm test`. Las reglas nuevas llevan casos de test.
6. Los sprites se editan en `sprites/src/*.txt` y se generan con `npm run sprites`
   (revisa `docs/hoja_prueba.png`).
7. Mopi se trata en masculino en los textos ("está sano", "está enfermo").
