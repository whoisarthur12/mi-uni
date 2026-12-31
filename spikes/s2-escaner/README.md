# S2: Escáner (detección de la hoja y corrección de perspectiva)

**Veredicto: ⚠️ viable sin OpenCV, con condiciones.** Hay una propuesta de cambio en
[ADR-016](../../docs/decisions/ADR-016-escaner-sin-opencv.md), **pendiente del dueño**: CONTEXT §9.2 y §5 nombran
OpenCV.js, y este spike propone no usarlo.

## Pregunta
INSTRUCTIONS Fase 0 pide medir sobre 10 fotos para el Escáner:
- el tamaño de la librería;
- el tiempo por foto;
- la memoria en iPhone y Android;
- la tasa de aciertos de la detección de bordes y la corrección de perspectiva.

## Método
- **Fotos sintéticas** `[SINT]`, fuera del repo, generadas con `python3 -I spikes/s2-escaner/tools/fotos_sinteticas.py
  pagina.png … spikes/s2-escaner/fotos`:
  - 16 fotos de 4032×3024 (12 MP, como un iPhone) de páginas de texto reales;
  - hoja girada ±25°, en perspectiva y con un 45–85 % del encuadre;
  - sobre 4 mesas: madera, oscura, tela azul con trama y **gris claro**, el caso difícil por el poco contraste;
  - con sombra, luz desigual, ruido y desenfoque;
  - 12 con la hoja entera y 4 con una esquina fuera de la foto;
  - `verdad.json` guarda las 4 esquinas verdaderas.
- **Banco** (`index.html` + `js/banco.js`), con **la misma CSP que la app**:
  - cada foto se reduce al cargar (lado ≤ 3500 px, tope de canvas de iOS);
  - se detecta la hoja y se compara con la verdad (error de cada esquina en % de la diagonal de la hoja);
  - se endereza a Carta a 150 ppp y se pasa a blanco y negro.
- Corrido con `node spikes/s2-escaner/test/banco.cjs [motores] [--opencv]` contra `pages-server.cjs`, en Chromium,
  Firefox y WebKit (Playwright, escritorio).

## Resultados (31-dic-2026)
**OpenCV.js** (`@techstark/opencv-js` 5.0.0, Apache-2.0):
- pesa 13,3 MB (3,8 MB en gzip);
- **no arranca con la CSP de la app en ningún motor**. Su capa embind crea funciones con `new Function`, lo que exige
  `'unsafe-eval'` en `script-src`:

  | Motor | Error |
  |---|---|
  | Chromium | «Evaluating a string as JavaScript violates … 'unsafe-eval' is not an allowed source» |
  | Firefox | «call to Function() blocked by CSP» |
  | WebKit | «Refused to evaluate a string as JavaScript because 'unsafe-eval' …» |

- Usarlo obligaría a una de dos cosas:
  - abrir la CSP a `'unsafe-eval'` en toda la app, que es la barrera contra código inyectado;
  - compilar OpenCV.js a medida con emsdk (`-sDYNAMIC_EXECUTION=0`, solo los módulos `imgproc`).

**Detección propia en JS** (`js/escaner.js`, unos 10 KB sin dependencias):
- **Cómo detecta:** gris reducido a 512 px → umbral de Otsu → fondo = lo oscuro conectado con el borde, así los huecos
  de las letras quedan dentro → componente mayor → envolvente convexa → cuadrilátero de área máxima.
- **Cómo endereza:** homografía con muestreo bilineal.
- **Blanco y negro:** umbral adaptativo con imagen integral.

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| Hoja entera bien detectada (las 4 esquinas a ≤ 2 % de la diagonal) | **12/12** | **12/12** | **12/12** |
| Peor error en hojas enteras | 1,04 % | 1,04 % | 1,04 % |
| Hoja cortada avisada (confianza < 0,6 → «revisa las esquinas») | 4/4 | 4/4 | 4/4 |
| Avisos innecesarios en hojas enteras | 0/12 | 0/12 | 0/12 |
| Mediana: cargar y reducir la foto | 115 ms | 124 ms | 173 ms |
| Mediana: detectar | 258 ms | 104 ms | 142 ms |
| Mediana: enderezar a Carta 150 ppp | 80 ms | 96 ms | 72 ms |
| Mediana: blanco y negro | 39 ms | 42 ms | 53 ms |

- **Peso por página** (Carta 150 ppp, 1275×1650): unos 236 KB en color con JPEG de calidad 0,8, así que 10 páginas ≈
  2,4 MB, por debajo de 5 MB.
  - El B/N en JPEG pesa más (unos 500 KB) por el ruido de bordes: en el módulo debe ir como PNG en gris o de 1 bit.
- **Memoria (estimada, no medida):** foto reducida a 3500×2625 = 36,8 MB de RGBA; página enderezada = 8,4 MB; la gris
  de 512 px es despreciable.
  - Con «una página a la vez y liberar», el pico ronda los 60 MB más el decodificado de la foto.
  - **Hay que medirlo en el iPhone del dueño**: las fotos HEIC de iOS se convierten a JPEG al elegirlas en Safari,
    pero el decodificado de 12 MP sigue pesando.

## Límites
- Las fotos son sintéticas: faltan **10 fotos reales del dueño** (un libro sobre su mesa, con su luz) para la tasa de
  aciertos de verdad.
- La detección asume una **hoja más clara que la mesa**. Una hoja blanca sobre una mesa blanca fallará: por eso el
  ajuste manual de las 4 esquinas es **obligatorio** (CONTEXT §9.2) y la confianza avisa.
- Una hoja curvada, como un libro grueso abierto, no queda plana con 4 esquinas. Corregir la curvatura queda fuera de
  la versión 1.
- Falta el enderezado fino (*deskew*) del texto tras la perspectiva: con esquinas a ≤ 1 % el texto ya sale derecho
  en las pruebas. Se valorará con las fotos reales.

## Para el dueño
1. **Decidir ADR-016:** detección propia sin OpenCV (recomendado) o compilar OpenCV a medida.
2. **10 fotos reales** de páginas de un libro o cuaderno sobre tu mesa, tomadas con el iPhone. Van a `tests/real/`,
   nunca al repo, y se usan por alias.
