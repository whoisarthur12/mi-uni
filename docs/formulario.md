# Rellenar formulario (Caja PDF, bloque 11)

Herramienta 6 de la Caja PDF (CONTEXT §9.3).
- **Código:** la interfaz en `js/modules/formulario/index.js`.
- **Motor:** `js/engines/pdf/formulario.js`, que se usa dentro del worker editor (ops `campos` y `rellenar`).
- **Librería:** @cantoo/pdf-lib, ya vendorizada. No hay dependencias nuevas.

## Qué hace
1. **Elegir el PDF.** Se muestran sus campos AcroForm agrupados por página, con una etiqueta legible: `/TU` si el
   campo la trae; si no, el nombre del campo arreglado (`datos.nombre_completo` → «Nombre completo»).
2. **Cada tipo de campo tiene su control:**
   - **texto:** `input`, o `textarea` si el campo es multilínea; respeta el máximo de caracteres;
   - **casilla:** checkbox;
   - **grupo de opciones:** radios;
   - **desplegable:** select;
   - **lista:** checkboxes si admite varias opciones, radios si no.

   Los campos de solo lectura se ven, pero no se pueden cambiar. Los campos de firma digital remiten a «Firmar PDF».
3. **Aplanar** (casilla desmarcada por defecto): los valores pasan a ser parte de la página y ya no se pueden editar.
   Sirve para entregar el documento.
4. **Guardar el PDF relleno** crea `X (relleno).pdf` o `X (relleno y aplanado).pdf`. Se puede descargar, guardar en…,
   compartir o guardar en un proyecto (`origen: 'formulario'`), y se ve una vista previa de la página. Pasa la guarda
   de salida, y el original no se toca.

## Casos que se explican
- **PDF sin campos** (impreso o escaneado): la pantalla dice que no hay casillas que la app pueda llenar.
- **Formulario solo XFA** (Adobe LiveCycle): pdf-lib no puede rellenarlo. La pantalla recomienda Adobe Acrobat
  Reader o pedir una versión normal.
- **Formulario híbrido** (AcroForm más XFA): pdf-lib quita el XFA al rellenar, y así lo avisa la ventana del
  resultado. Sin quitarlo, Acrobat mostraría la versión XFA vacía en vez de lo que se rellenó.
- **Caracteres que Helvetica no escribe** (✓, emojis…): pdf-lib los cambiaría por «?» sin decir nada (medido en el
  bloque 9). Aquí se detectan antes, y el aviso nombra el campo y el carácter. No se crea nada.

## Decisiones
- **Copia del documento.** Se rellena una copia hecha con `save()` y `load()` del documento abierto. No se usa
  `copyPages`, porque no lleva el formulario.
- **Apariencias.** Se regeneran con Helvetica (`updateFieldAppearances`) para que cualquier lector muestre los valores.
- **Opciones con «ñ».** pdf-lib nombra por su índice (`/1` y `/Opt`) las opciones de un grupo cuando el nombre lleva
  caracteres fuera de ASCII. Es válido según la especificación. Medido con pdfium: aplanado, se ve marcada la opción
  correcta.

## Pruebas
- **`node --test tests/core/formulario.test.mjs`:**
  - etiquetas;
  - lista de campos con tipo, opciones, página, máximo y solo lectura;
  - rellenar y aplanar, leído con pypdf;
  - el error de carácter;
  - la opción con «ñ» marcada, vista con pdfium.
- **`LANG=C.UTF-8 node tests/ui/bloque11.e2e.cjs`** en Chromium, Firefox y WebKit:
  - los 8 campos;
  - rellenar y guardar, y pypdf lee cada valor;
  - aplanar: sin campos, los valores en el texto de la página y vista previa;
  - el aviso de carácter;
  - PDF sin campos y XFA;
  - rellenar sin red tras la descarga.
- **Los formularios de prueba son sintéticos** (`tests/core/formulario-fx.mjs`). Falta probar con formularios reales
  de la universidad: pendiente de los PDFs del dueño en `tests/real/`.
