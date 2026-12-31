# ADR-022: Presentaciones con motor propio y PDF vectorial con pdf-lib, sin imprimir

- **Estado:** **decidida con la delegación del dueño** («elige la opción más lógica», 31-dic-2026).
  - **Pendiente de su visto bueno.**
  - **Dos cambios sobre CONTEXT §9.14 que señalo:** el PDF no se hace imprimiendo, y las fórmulas usan MathJax en lugar de KaTeX.

## Contexto
CONTEXT §9.14 e INSTRUCTIONS 6.3 piden:
- diapositivas desde Markdown, 2–3 temas, 16:9 y 4:3;
- imágenes, código resaltado, fórmulas (KaTeX), notas, modo presentador y portada con el perfil;
- exportar a **PDF por impresión** con `@page` del tamaño de la diapositiva, y a HTML autónomo.

El propio §9.14 avisa del riesgo: la impresión depende del navegador, sobre todo en iOS (spike S6).
- En Safari iOS, `window.print()` ignora `@page size` o lo aplica a medias, y el usuario termina en Carta con márgenes.
- Además, el diálogo de imprimir del iPhone no es un «Guardar como PDF» directo.
- **Marp** (marp-core) da HTML+CSS; para el PDF solo tiene la impresión o Chromium en servidor, que no tenemos.
- **KaTeX** da HTML+CSS: no entra en un PDF de pdf-lib ni en un SVG sin `foreignObject` (mismo problema que ADR-020/021).

## Decisión
- **Motor propio** en `js/engines/presentaciones/`:
  - `markdown.js`: un subconjunto de Markdown pensado para diapositivas;
  - `maquetar.js`: la maqueta medida con las métricas de Helvetica que ya usa Diagramas;
  - `resaltado.js`: el resaltado de código de 8 familias;
  - `html.js`: el HTML autónomo.
- **Una sola maqueta, dos salidas:**
  - **SVG** para la vista previa, el modo presentador y el HTML;
  - **PDF vectorial con pdf-lib** (ya vendorizada) para la exportación, de **960 × 540 pt (16:9) o 960 × 720 pt (4:3)
    exactos**. Sale igual en todos los navegadores, sin pasar por el diálogo de imprimir.
- **Fórmulas con MathJax** (ADR-021), en el mismo worker de Ecuaciones:
  - en la vista y en el HTML van como SVG de trazos;
  - en el PDF van como PNG ×3, que al tamaño de una diapositiva no se distingue de un vector.
- **Si no cabe**, el texto se reduce de forma escalonada (100 % → 60 %). Si aun así no cabe, se avisa: «no cabe… Divídela
  con «---»». Nunca se corta en silencio.
- **PPTX:** queda fuera, como §9.14 ya preveía («experimental posterior»).

## Consecuencias
- **A favor:**
  - el PDF es del tamaño correcto y sin cortes en los 3 motores y en el iPhone;
  - **no hay dependencia nueva**: pdf-lib y MathJax ya están vendorizadas;
  - el HTML funciona sin conexión y no tiene `foreignObject`.
- **En contra:**
  - es un subconjunto de Markdown: no hay tablas, columnas ni HTML incrustado;
  - solo hay 3 temas fijos y no se puede usar CSS propio, como sí permitiría Marp;
  - el texto del PDF usa Helvetica (WinAnsi): los caracteres fuera de ese juego se sustituyen.
- **Medido:**
  - **15 diapositivas** con imágenes, código y fórmula dan un PDF de **42 KB** (Chromium) o **33 KB** (WebKit), con 15
    páginas de 960 × 540 o 960 × 720;
  - el HTML autónomo pesa **67–83 KB**;
  - la maqueta de 15 diapositivas tarda **4–8 ms**, y el PDF de 16 diapositivas **101 ms** en Node.
