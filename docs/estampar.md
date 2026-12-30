# Numerar páginas y Marca de agua (Caja PDF, bloque 9)

Herramientas 3 y 4 de la Caja PDF (CONTEXT §9.3). Las dos estampan algo sobre cada página y comparten código.

## Dónde está el código
- **Módulos:** `js/modules/numerar/` y `js/modules/marca/`.
- **Flujo común:** `js/modules/estampar/comun.js` (elegir el PDF, vista previa, aplicar, resultado).
- **Motor:** `js/engines/pdf/estampar.js` (geometría y dibujo), usado por la operación `estampar` del worker editor.

## Qué hacen
- **Numerar:**
  - formatos «3», «Página 3», «Página 3 de 10», «3 / 10» y «– 3 –»;
  - 6 posiciones (arriba o abajo; izquierda, centro o derecha) y 3 tamaños;
  - un número inicial y la opción «Sin número en la primera página (portada)».

  La portada cuenta como página. Para que la siguiente sea la 1 se empieza en 0 y se marca la casilla; la ayuda lo dice.
- **Marca de agua:**
  - de **texto** o de **imagen** (PNG o JPG, de hasta 15 MB);
  - opacidad del 5 al 100 %;
  - en diagonal, horizontal o vertical;
  - opción de **mosaico** para repetirla por toda la página.

  El texto se escala solo para ocupar un 62 % del ancho, o de la diagonal si va en diagonal.
- **Vista previa real:** el worker estampa solo la página elegida, en una copia, y pdf.js la pinta.
  - Se puede elegir qué página ver.
  - Los números son los del documento entero: la página 3 muestra «Página 2 de 4» si así quedará.
  - En cuanto cambia una opción, la vista previa se atenúa y dice «Actualizando…» hasta que llega la nueva.
- **Resultado:**
  - descargar, guardar en… o compartir;
  - guardar en un proyecto (`origen: 'numerar'` o `'marca'`).

  Antes de entregarlo pasa la guarda de salida. El original no se toca.

## Cómo
- **Coordenadas visuales.** Todo se coloca en coordenadas **tal como se ve la página**: la CropBox y el `/Rotate` ya
  aplicados. `aPagina()` las traduce al sistema de la página.
  - El texto se gira con el mismo ángulo que la página, así que sale derecho.
  - Medido con pdfium en páginas giradas 0°, 90°, 180° y 270° y con la CropBox desplazada: el número cae donde se
    pidió y se lee derecho.
- **Contenido que no restaura la matriz.** pdf-lib aísla el contenido original. Medido: una página que escala ×2 y
  deja el relleno blanco sin `q`/`Q` recibe el número en su sitio, a su tamaño y en gris oscuro.
- **Caracteres.** La fuente es Helvetica estándar (WinAnsi), así que las tildes, la ñ, «» y – funcionan.
  - @cantoo/pdf-lib **cambia en silencio por «?»** lo que no puede escribir (medido con ✓ y emojis).
  - Por eso se comprueba antes con la codificación de la fuente y se avisa: «Estos caracteres no se pueden escribir en
    el PDF: ✓».
- **Sin conexión.** Cada herramienta descarga solo los motores PDF, unos 2,3 MB.
  - El worker importa ahora `estampar.js`. Por eso entró en las listas de Unir (v3) y Dividir (v2), además de las de
    Numerar y Marca.
  - `SHELL_VERSION` 9.

## Pruebas
- **`node --test tests/core/estampar.test.mjs`:**
  - plan de números;
  - esquinas visuales en cada giro;
  - caracteres no válidos;
  - con pypdfium2, la posición real en 4 giros con CropBox y la marca centrada.
- **`LANG=C.UTF-8 FX_S12=… node tests/ui/bloque9.e2e.cjs`** en Chromium, Firefox y WebKit, 8 pasos. Lee el texto con
  pypdf y la posición con pdfium en una rejilla de 3×3:
  - vista previa y error del número inicial;
  - «Página X de Y» abajo a la derecha, sin número en la portada y empezando en 0, también en la página girada;
  - números arriba en el centro y guardar en un proyecto;
  - marca de texto en diagonal y texto con «✓»;
  - imagen en mosaico (se cuentan los píxeles rojos);
  - cancelar con 100 páginas;
  - descargar para usar sin conexión y numerar sin red.
