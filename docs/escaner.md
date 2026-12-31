# Escáner de bolsillo (Fase 4, bloque 19)

INSTRUCTIONS 4.1 y CONTEXT §9.2: fotos de páginas → un PDF derecho, limpio y liviano, sin apps de terceros. **Sin
OpenCV** ([ADR-016](decisions/ADR-016-escaner-sin-opencv.md)): la detección y el enderezado son JS propio, porque
OpenCV.js exige `'unsafe-eval'` y no arranca con nuestra CSP (spike S2). No hay dependencias nuevas: solo pdf-lib, que
ya estaba.

## Qué hace
- **Entrada:**
  - **Tomar foto** abre la cámara trasera del teléfono (`<input capture="environment">`, la vía fiable en iOS y
    Android: usa la cámara del sistema, con su enfoque y su flash);
  - **Elegir fotos** acepta varias a la vez desde la galería;
  - también se pueden soltar fotos en la pantalla. Hasta 60 páginas por escaneo.
- **Esquinas (obligatorio):**
  - para cada foto, la app propone las 4 esquinas de la hoja y abre el editor;
  - cada esquina es un botón de 44 px que se arrastra con el dedo o el ratón, o se mueve con las flechas del teclado
    (Mayús para pasos largos);
  - tocar fuera de una esquina lleva la más cercana a ese punto;
  - «Las detectadas» y «Toda la foto» reponen esas esquinas;
  - si la detección no se fía (confianza < 0,6, por ejemplo una hoja cortada por el borde), el editor lo dice y la
    página queda marcada «revisa las esquinas».
- **Filtros** para todo el escaneo:
  - **Mejorado** (predeterminado): el papel queda blanco y parejo aunque la luz no lo sea, y el texto, oscuro, con
    color;
  - **Gris**;
  - **Blanco y negro** adaptativo, el más nítido para texto;
  - **Original**.
- **Páginas:** subir, bajar, girar 90°, volver a ajustar las esquinas, repetir la foto o quitarla.
- **Tamaño de página:**
  - Carta (predeterminado) o A4, en vertical u horizontal según la hoja;
  - o el de la hoja fotografiada.
  - La página se endereza a 200 ppp.
- **Salida:**
  - PDF con una página por foto, con «Que pese 5 MB como máximo» marcado de serie;
  - si no cabe, se vuelven a codificar las páginas con menos calidad y luego menos resolución, de a un paso, sin
    Ghostscript, porque el escáner controla la codificación (CONTEXT §9.2);
  - la ventana dice si hubo que bajar la calidad y si aun así no cupo.
- **Integración:** guardar en un proyecto (origen `escaner`, evento `documento:generado`), descargar o compartir. Si
  hace falta, de ahí al Compresor o a Unir con «Usar PDF de un proyecto».
- **Privacidad:** las páginas se vuelven a codificar desde un lienzo, así que **no llevan los datos EXIF de la
  cámara** (GPS, modelo, fecha).

## Cómo está hecho
| Pieza | Archivo |
|---|---|
| Visión pura: detección, homografía, enderezado, filtros, giro, medida de salida, validación de esquinas | `js/engines/escaner/vision.js` |
| Worker por tarea (`runOnce`): `preparar` (decodificar, reducir, detectar, vista), `procesar` (enderezar, filtro, codificar), `armar` (PDF y tamaño objetivo) | `js/engines/escaner/escaner-worker.js` |
| Pantalla y editor de esquinas | `js/modules/escaner/index.js` |

- **Detección:**
  1. gris reducido a 512 px y desenfoque;
  2. umbral de Otsu (con mesa clara, se repite sobre lo más claro);
  3. el fondo es lo oscuro conectado con el borde, así las letras quedan dentro de la hoja;
  4. componente mayor, envolvente convexa y cuadrilátero de área máxima.
- **Memoria:**
  - una foto a la vez, en un worker que se termina al acabar;
  - la foto se reduce al cargarla (lado ≤ 3500 px, bajo el tope de canvas de iOS);
  - la lista guarda solo las páginas ya codificadas (≈ 0,2–0,5 MB cada una) y la foto original como `File`, que el
    navegador no carga en memoria;
  - las vistas y miniaturas son JPEG pequeños.
- **Blanco y negro** va en PNG: en JPEG pesaba el doble por el ruido de los bordes (spike S2).

## Medido (31-dic-2026, Playwright de escritorio, fotos sintéticas de 12 MP)
| | Chromium | Firefox | WebKit |
|---|---|---|---|
| Esquinas propuestas vs. verdaderas (3 fotos: madera, gris claro, tela) | ≤ 0,88 % de la diagonal | ≤ 0,88 % | ≤ 0,88 % |
| **Aceptación: 10 páginas con «Mejorado»** | **4,08 MB**, 10 páginas | **4,24 MB** | **4,14 MB** |
| Armar el PDF de 10 páginas | 1,3 s | 1,4 s | 2,4 s |

- Banco del spike con 16 fotos: 12/12 hojas enteras a ≤ 1,04 %, y las 4 cortadas avisadas.
- La e2e (`tests/ui/bloque19.e2e.cjs`) recorre:
  - elegir, arrastrar y aceptar esquinas;
  - ordenar, girar y B/N: 3 páginas, 2 Carta verticales y 1 horizontal;
  - guardar en un proyecto;
  - las 10 páginas de la aceptación;
  - el uso sin conexión tras «Descargar»;
  - el aviso de hoja cortada.

## Pendiente del dueño
- **10 fotos reales** con el iPhone (un libro o cuaderno sobre tu mesa). Van a `tests/real/`, nunca al repo. Con ellas
  se mide la tasa de aciertos de verdad.
- **Memoria y tiempo en el iPhone 14 Pro Max:** 10 páginas sin que la pestaña se cierre (aceptación de INSTRUCTIONS).
- Limitaciones conocidas:
  - una hoja blanca sobre una mesa blanca no se detecta, y para eso está el editor;
  - las páginas curvadas de un libro grueso no quedan planas con 4 esquinas;
  - las fotos HEIC solo se abren donde el navegador las abre; Safari las convierte al elegirlas.
