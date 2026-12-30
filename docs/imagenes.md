# Imágenes ↔ PDF (Caja PDF, bloque 12)

Las herramientas 7 y 8 de la Caja PDF (CONTEXT §9.3: «Imágenes → PDF y PDF → imágenes, a un DPI elegido, descarga en
ZIP»). No hay dependencias nuevas.

## Imágenes a PDF (`js/modules/imagenes-pdf/`)
- **Entrada.** JPG, PNG, WebP, GIF y BMP; también HEIC o AVIF si el navegador los abre. Hasta 200 imágenes por PDF.
  Lo que no es imagen se rechaza con un aviso.
- **Orden.** Cada imagen tiene botones para subir, bajar y quitar (accesibles por teclado), y se pueden añadir más.
- **Página:**
  - **tamaño:** Carta (predeterminado), A4, o del tamaño de cada imagen (lado largo de 11 pulgadas);
  - **orientación:** automática (horizontal si la imagen es apaisada), vertical u horizontal;
  - **margen:** sin margen, pequeño (¼ pulgada, el predeterminado) o normal (½ pulgada).
- **Calidad:**
  - **Original.** Un JPG va **tal cual**, sin recomprimir. Un PNG también, y conserva la transparencia.
  - **Más liviano.** Todo se recomprime a JPEG con calidad 0,8, hasta 2000 px por lado. Medido: 730 KB → 193–254 KB
    según el navegador.
- **Motor:**
  - `engines/pdf/imagenes.js`: lógica pura;
  - `engines/pdf/imagenes-worker.js`: un worker nuevo por tarea (`runOnce`), que se termina al acabar y libera la
    memoria de las fotos. Las imágenes se procesan una a una.
  - Lo demás (WebP, GIF…, o si incrustar falla) se dibuja en un `OffscreenCanvas` (iOS 16.4+) sobre fondo blanco, sin
    pasar de 16 Mpx.

### Privacidad: EXIF y GPS
Una foto del teléfono suele llevar la **ubicación GPS**, el modelo de la cámara y la fecha. Si el JPG se incrustara tal
cual, todo eso viajaría dentro del PDF. Al incrustarlo se quitan, sin recomprimir:
- APP1 (EXIF y XMP);
- APP13 (IPTC);
- los comentarios.

Se conservan APP0 (JFIF), APP2 (perfil de color ICC) y APP14 (Adobe: lo necesitan los JPEG CMYK). La ventana del
resultado lo avisa: «Se quitaron … los datos de la cámara y de ubicación (EXIF)». Medido con pypdf: en el PDF no
queda «Exif» ni el nombre de la cámara.

### Orientación EXIF sin recomprimir
Un teléfono guarda la foto «acostada» y marca en el EXIF cómo girarla. Si la orientación es 3, 6 u 8 (media vuelta o
un cuarto de vuelta), la imagen se incrusta tal cual y se **gira el dibujo** en la página (`dibujoOrientado`).
Comprobado con pdfium en los 4 casos (`tests/core/imagenes.test.mjs`). Las orientaciones espejadas (2, 4, 5 y 7) se
recomprimen, y entonces el navegador aplica la orientación.

### HEIC
Ni Chromium ni Firefox abren HEIC; Safari sí. Una imagen que no se puede leer **se salta**: el PDF se crea con las
demás y el aviso la nombra y explica cómo sacar JPG del iPhone (Ajustes › Cámara › Formatos › «Más compatible»).
Si no se puede leer ninguna, no se crea nada.

## PDF a imágenes (`js/modules/pdf-imagenes/`)
- **Páginas:** todas, o «desde–hasta». Un rango imposible desactiva el botón.
- **Resolución:** 72, 150 (predeterminada) o 300 DPI.
- **Formato:** JPG (predeterminado; calidad 0,9) o PNG.
- **Salida.** Una página da una imagen suelta (`Apuntes - página 02.png`). Varias van en un ZIP sin comprimir, porque
  las imágenes ya lo están (`Apuntes (3 imágenes, 150 DPI).zip`). Los nombres llevan ceros a la izquierda para que se
  ordenen bien.
- **Tope de iOS.** Si una página no cabe en un lienzo de 16 Mpx al DPI pedido (por ejemplo, A3 a 300 DPI), solo esa
  página baja su DPI y se avisa.
- **Contraseña y restricciones.** Se pide la contraseña de apertura. Si el autor puso restricciones, se pregunta si se
  tiene permiso (ADR-010).
- **Motor:** `engines/pdf/raster.js`.

### Desviación de «todo lo pesado en workers»
pdf.js **lee** el PDF en su worker, pero **dibuja** cada página en el hilo principal: no ofrece dibujar en un worker.
Es lo mismo que ya hacen las vistas previas y miniaturas. Para que la pantalla siga respondiendo (y «Cancelar»
funcione), se dibuja una página a la vez y se cede el turno entre páginas. **Aceptado por el dueño el 30-dic-2026**
(INSTRUCTIONS §0: se avisó antes en vez de cambiarlo en silencio).

## Versiones
Las dos herramientas tienen sus propios archivos de motor: ni el worker editor ni las otras 6 herramientas cambian, y no
hubo que subir sus versiones. `imagenes-pdf` descarga solo pdf-lib (unos 0,6 MB) y `pdf-imagenes` solo pdf.js (unos
2,2 MB). `core/resultado.js` acepta ahora título, tipo, cifra y nota, para servir también a una imagen o un ZIP.

## Pruebas
- **`node --test tests/core/imagenes.test.mjs`:**
  - tipo por firma;
  - maqueta;
  - datos del JPEG;
  - quitar EXIF/GPS con los datos de la imagen idénticos byte a byte;
  - orientación 1, 3, 6 y 8 con pdfium.
- **`LANG=C.UTF-8 node tests/ui/bloque12.e2e.cjs`** en Chromium, Firefox y WebKit, 9 pasos:
  - rechazar lo que no es imagen;
  - ordenar y quitar;
  - la foto de 4000×3000 va tal cual (DCTDecode) y sin EXIF;
  - la foto se ve derecha;
  - «Más liviano»;
  - HEIC saltado con aviso;
  - ZIP de 3 JPG de 1275×1650;
  - una página en PNG de 2550×3300;
  - las dos herramientas sin red.
- **No probado con fotos reales de un iPhone** (HEIC, 48 Mpx). Queda pendiente en el teléfono del dueño.
