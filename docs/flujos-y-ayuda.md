# Flujos conectados y ayuda corta (Fase 8, bloque 28)

## Flujos conectados (CONTEXT §10)
Al terminar un PDF, la ventana «PDF listo» muestra **«Seguir con este PDF:»** con **Comprimir** y **Unir con otro
PDF**. No aparece la herramienta de la que viene el PDF.
- **Escáner → Comprimir:** escaneas, y si pesa mucho, un toque lo lleva al Compresor.
- **Portada → Unir:** creas la portada y en Unir añades tu trabajo detrás.
- **Unir ↔ Comprimir:** el PDF unido va a comprimirse, y el comprimido, si hace falta, a unirse.
- **Bibliografía → copiar:** ya estaba en Citas, con «Copiar».
- **Office → Comprimir:** llegará con la Fase 7 (ADR-023, en propuesta).

**Cómo funciona.**
- `js/core/traspaso.js` guarda los archivos **en memoria** y abre la otra herramienta, que los recoge al montarse.
- Los módulos no se conocen entre sí.
- Nada se escribe en disco ni sale del dispositivo.
- El buzón se vacía al recogerlo y caduca a los 5 minutos, así que volver a la herramienta después no trae archivos viejos.

## Ayuda corta
- Cada herramienta muestra **«¿Cómo se usa?»** plegado bajo el título: de 1 a 3 pasos y el recordatorio de privacidad.
- Los textos están en `js/shell/ayuda.js`, sacados de la guía de cada herramienta en `docs/`.
- `tests/core/ayuda.test.mjs` impide publicar una herramienta sin ayuda.

## Pruebas
`tests/ui/bloque28.e2e.cjs` comprueba, en los 3 motores:
- Portada → Unir → Comprimir;
- el buzón vacío después;
- la ayuda en las 22 herramientas.
