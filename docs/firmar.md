# Firmar PDF (Caja PDF, bloque 10)

Herramienta 5 de la Caja PDF (CONTEXT §9.3).
- **Código:** `js/modules/firmar/`. Tiene tres partes:
  - `index.js`: la interfaz;
  - `trazo.js`: el lienzo para dibujar;
  - `firmas.js`: las firmas guardadas.
- **Motor:** operación `firmar` del worker editor y `dibujarFirma` en `engines/pdf/estampar.js`.
- **Ventana de resultado:** `js/core/resultado.js`, compartida con Numerar y Marca de agua.

## Qué hace
1. **Elegir el PDF.** Se abre en la **última página**, porque la firma suele ir al final.
2. **Tu firma:**
   - **Dibujarla** con el dedo, un lápiz o el ratón (Pointer Events, trazos suavizados), en azul o negro, con
     «Deshacer trazo» y «Borrar todo»;
   - **o subir una imagen** (PNG o JPG; un PNG con fondo transparente queda mejor).

   La firma dibujada se recorta y se guarda como PNG transparente a 2× o más, para que se vea nítida impresa.
3. **Guardarla en este teléfono** (casilla marcada por defecto). Se guardan hasta 5; cada una se puede borrar.
4. **Colocarla.** Se navega por las páginas («Página 2 de 3») y en cada una se pone o se quita la firma. Se puede:
   - **arrastrar** para moverla;
   - usar la **esquina** para cambiar el tamaño (asa de 44×44 px);
   - usar el **teclado**: flechas para moverla (Mayús para pasos largos), + y − para el tamaño;
   - usar los botones «Más grande» y «Más pequeña»;
   - elegir «**Mismo sitio en todas las páginas**».
5. **Firmar PDF (N páginas).** El resultado se puede descargar, guardar en…, compartir o guardar en un proyecto
   (`origen: 'firmar'`). Pasa la guarda de salida, y el original no se toca.

La pantalla dice que es **una firma visible, como la de tinta, y no una firma digital con certificado**.

## Decisiones
- **Las firmas guardadas no entran en la copia completa** (`backup.js`). Están en IndexedDB, almacén `ajustes`, clave
  `firmas`, fuera del objeto de ajustes. Una firma es un dato sensible y se vuelve a dibujar en segundos.
  **Aceptado por el dueño (30-dic-2026)**, igual que «Guardarla en este teléfono» marcada por defecto.
- **Coordenadas.** Las de la colocación son fracciones de la página **tal como se ve**, con la esquina superior
  izquierda como origen, igual que en la pantalla. `rectFirma` y `aPagina` las llevan a la página teniendo en cuenta
  `/Rotate` y la CropBox, y la imagen se gira con la página. Medido con pdfium en 0°, 90°, 180° y 270°: cae donde se
  colocó.
- **Soltar fuera de la ventana.** En Firefox, si se suelta fuera, no llega el `pointerup` (medido) y la firma seguía al
  puntero. Ahora el gesto también termina con `lostpointercapture` o con un movimiento sin botones pulsados. La prueba
  `3b` falla sin el arreglo: la firma se iba 0,68 de la página.
- **Salir con el diálogo abierto.** Si se sale de la herramienta con el diálogo de dibujo abierto, se cierra. El shell
  ya cerraba los `dialog.dialogo` al cambiar de ruta; aquí se cubre además el caso del lienzo.

## Pruebas
- **`node --test tests/core/estampar.test.mjs`:** `rectFirma` y, con pypdfium2, la firma (un PNG rojo) en 4 giros con
  la CropBox desplazada.
- **`LANG=C.UTF-8 node tests/ui/bloque10.e2e.cjs`** en Chromium, Firefox y WebKit:
  - dibujar con el puntero;
  - salir con el diálogo abierto;
  - colocar arrastrando, con la esquina y con el teclado;
  - soltar fuera de la ventana;
  - firmar las páginas 2 (girada) y 3, y comprobar que la tinta azul cae dentro del recuadro que se veía;
  - la firma sigue guardada al volver a entrar, y se puede borrar;
  - imagen en todas las páginas;
  - descargar para usar sin conexión y firmar sin red.
- **No probado con el dedo en un teléfono real.** Playwright solo simula el ratón. Pendiente en el iPhone del dueño.
