# Comparador de versiones (Fase 4, bloque 20)

INSTRUCTIONS 4.2 y CONTEXT §9.9: ver exactamente qué cambió entre dos borradores. Diff propio, sin jsdiff
([ADR-017](decisions/ADR-017-comparador-diff-propio.md), **pendiente de aprobar**). No hay dependencias nuevas: pdf.js
para leer PDF y pdf-lib para el informe, que ya estaban.

## Qué hace
- **Entrada:** dos cajas, «Versión anterior» y «Versión nueva».
  - Se pega el texto, o se abre un .txt, .md, .docx o .pdf, o se elige uno de un proyecto. También se pueden soltar
    archivos: dos a la vez van uno a cada lado.
  - «⇅ Intercambiar» cambia los lados.
- **Comparar por:** palabra (predeterminado), oración o párrafo.
- **Qué no contar como cambio:**
  - mayúsculas;
  - espacios repetidos (marcado de serie);
  - signos de puntuación;
  - saltos de línea: solo una línea en blanco separa párrafos. Útil al comparar un PDF con un .docx.
- **Resultado:**
  - **Cifras:** palabras añadidas y quitadas, % del texto que cambió, número de cambios; además, párrafos modificados,
    nuevos, quitados e iguales, y las palabras de cada versión.
  - **Vista en línea** (lo quitado tachado y lo añadido subrayado, en el orden del texto) o **lado a lado** (anterior y
    nueva en dos columnas, párrafo con párrafo).
  - **Solo los párrafos con cambios:** los iguales se pliegan («… 12 párrafos sin cambios (mostrar) …»).
  - **Recorrer los cambios:** «‹ Anterior» y «Siguiente ›» resaltan cada cambio y lo llevan a la vista
    («Cambio 3 de 17»).
  - Al cambiar una opción se vuelve a comparar solo.
- **Informe** (con la vista «Solo los párrafos con cambios» si está marcada):
  - **PDF:** vectorial, con las fuentes estándar del PDF. Lo añadido va en verde, negrita y subrayado; lo quitado, en
    rojo, negrita y tachado, así que se distingue también en blanco y negro. Los párrafos nuevos y quitados llevan una
    barra al margen, y cada página su número.
  - **HTML:** un solo archivo con su estilo dentro, sin scripts ni enlaces, que abre cualquier navegador sin conexión.
  - Los dos se descargan, se comparten o se guardan en un proyecto (origen `comparador`).
- **Límites:**
  - no es un detector de plagio: compara solo los dos textos que das;
  - un .docx se compara sin su formato (negritas, tablas);
  - en un PDF, los párrafos se adivinan por la posición del texto.

## Cómo está hecho
| Pieza | Archivo |
|---|---|
| Myers, unidades, normalización, emparejamiento de párrafos, comparación y cifras | `js/engines/text/diff.js` |
| Worker (`runOnce`) | `js/engines/text/comparar-worker.js` |
| Resumen, texto de opciones e informe HTML | `js/engines/text/informe.js` |
| Informe PDF | `js/engines/pdf/informe-comparacion.js`, con `renglones()` ahora en `js/engines/pdf/renglones.js` (antes dentro de `bibliografia.js`, que lo reexporta; así el informe no carga citeproc) |
| Pantalla | `js/modules/comparador/index.js` |

- **Algoritmo** (detalle en ADR-017):
  1. Myers sobre los párrafos.
  2. Los párrafos quitados y añadidos se emparejan por parecido, con programación dinámica.
  3. Myers por palabra u oración dentro de cada pareja.
  4. Dentro de cada cambio va primero lo quitado y luego lo añadido. Un espacio suelto entre dos cambios se une a ellos
     para que no quede picado.
- **Cifras:** las palabras se cuentan como en el Contador (lo que tiene letras o números). «% del texto cambió» =
  (añadidas + quitadas) / (palabras de las dos versiones).

## Medido (31-dic-2026, Playwright de escritorio)
| | Chromium | Firefox | WebKit |
|---|---|---|---|
| **Aceptación: 20.000 palabras contra 20.000** (5 % cambiadas, 4 párrafos quitados, 1 nuevo) | **244 ms** | **305 ms** | **1.084 ms** |
| .docx contra .txt (5 párrafos) | 7 cambios: 26 palabras añadidas y 15 quitadas | igual | igual |

- La e2e (`tests/ui/bloque20.e2e.cjs`) recorre:
  - recorrer los cambios hacia delante y atrás;
  - lado a lado y «solo cambios»;
  - ignorar mayúsculas: un cambio menos;
  - por párrafo: 4 cambios;
  - informe PDF (abre) e informe HTML, que abre solo desde `file://`;
  - guardar en un proyecto;
  - las 20.000 palabras;
  - el uso sin conexión tras «Descargar».
- 7 pruebas Node (`tests/core/comparador.test.mjs`): Myers contra fuerza bruta en 3.000 casos, unidades y opciones,
  niveles, emparejamiento, las 20.000 palabras en menos de 3 s, y los informes.
