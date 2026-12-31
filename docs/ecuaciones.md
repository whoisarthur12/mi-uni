# Editor de ecuaciones (Fase 6, bloque 26)

INSTRUCTIONS 6.4 y CONTEXT §9.15. MathJax 3.2.2 en un worker (ADR-021). Sin MathLive, por la CSP: ver el ADR.

## Qué hace
- **Escribe en LaTeX** con vista previa en vivo, 120 ms después de dejar de escribir.
- Los errores salen **en español** («Falta cerrar una llave «}».», «Comando desconocido: \raiz.»), y se conserva la
  última vista correcta.
- **Plantillas y símbolos** en 7 grupos: Básico, Cálculo, Matrices, Estadística, Griego, Conjuntos y lógica, Fórmulas.
  - Cada botón muestra la fórmula dibujada y tiene un nombre para lectores de pantalla.
  - **«⬚»** marca lo que falta llenar: lo seleccionado entra en la primera casilla, y **Tab** o «Siguiente casilla»
    salta a la siguiente.
  - Los botones no quitan el foco ni el teclado del celular.
- **Opciones:**
  - en bloque o en línea;
  - tamaño de 24, 36, 48 o 72 px;
  - color negro, azul oscuro o blanco;
  - fondo transparente o blanco.
- **Copiar y exportar:**
  - **Copiar imagen** (PNG a 2×), **Copiar LaTeX** y **Copiar MathML**;
  - descargar **PNG** (transparente) o **SVG**, ambos de trazos;
  - **Guardar en un proyecto**: tipo `grafico`.
- **Favoritos** (con nombre) e **historial**: las últimas 20 fórmulas copiadas o descargadas.
- Funciona sin conexión cuando se descarga la herramienta (622 KB gzip).

## Medido (31-dic-2026, Node)
- MathJax arranca en 91–137 ms.
- La integral de aceptación (`\int_0^\infty \frac{x^2}{e^x-1}dx = \frac{\pi^4}{15}`) se dibuja en 4 ms y sale de
  512 × 149 px a 48 px de letra.
- Las 106 plantillas se dibujan sin errores, como botón y una vez insertadas (212 renders).

## Pruebas
- `tests/core/ecuaciones.test.mjs` (5):
  - aceptación;
  - tamaño, color y fondo;
  - errores y que no haya red;
  - todas las plantillas;
  - inserción con casillas.
- `tests/ui/bloque26.e2e.cjs` (3 motores):
  - integral de aceptación;
  - PNG transparente, SVG y MathML, y copiar en Chromium;
  - errores;
  - plantillas con selección y Tab;
  - favoritos e historial tras recargar;
  - guardar en un proyecto y uso sin conexión.

## Falta (del dueño, spike S8)
- Pegar el MathML en Word (Windows y Mac) y ver si queda como ecuación editable.
- Escribir una fórmula en el iPhone con el teclado y las plantillas.
