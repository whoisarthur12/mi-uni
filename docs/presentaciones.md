# Presentaciones (bloque 27, Fase 6.3)

Diapositivas desde texto. Todo se hace en el dispositivo y funciona sin conexión una vez descargada la herramienta
(ADR-022).

## Sintaxis
| Escribes | Sale |
|---|---|
| `---` o `***` en una línea sola | Una diapositiva nueva |
| `# Título` / `## Subtítulo` | El título de la diapositiva y un subtítulo |
| `- punto`, `1. punto` (2 niveles con sangría) | Una lista con viñetas o numerada |
| `**negrita**`, `*cursiva*`, `` `código` `` | Formato dentro del texto |
| ```` ```python ```` … ```` ``` ```` | Código resaltado en js, py, java, c, sql, sh, css o html |
| `$$ … $$` | Una fórmula en LaTeX (MathJax) |
| `> cita` | Una cita |
| `![nombre](img-1)` | Una imagen añadida con el botón «Imagen» o soltada en el texto |
| `Notas:` (hasta el final de la diapositiva) o `<!-- … -->` | Notas del orador |

## Opciones
- **Temas:**
  - **claro** (blanco, acento azul);
  - **papel** (crema);
  - **oscuro** (sirve para proyectores en sala iluminada).
- **Formato:** 16:9 (960 × 540) o 4:3 (960 × 720).
- **Número de diapositiva en el pie.**
- **Portada automática:** toma el título de la primera diapositiva, la materia o el subtítulo que escribas, el nombre del
  perfil y la fecha de hoy (es-DO, America/Santo_Domingo).
  - Si la primera diapositiva ya es una portada (solo títulos o un párrafo corto), la reemplaza.

## Presentar
- **Presentar:** a pantalla completa.
  - Avanza con →, espacio, Enter o PageDown, o con un toque en el tercio derecho de la diapositiva.
  - Retrocede con ← o PageUp, o con un toque en el tercio izquierdo.
  - También se puede deslizar.
  - Inicio y Fin van a la primera y a la última.
- **Modo presentador:** además de la diapositiva actual, muestra la siguiente, las notas y un cronómetro.
- **Para salir:** «Salir» o Escape. En Firefox y Safari, Escape primero sale de la pantalla completa, y eso ya cierra la
  presentación.

## Exportar
- **PDF:** vectorial y del tamaño exacto de la diapositiva. Se ve igual en cualquier proyector o computadora.
  - **No usa la impresión del navegador**, que en el iPhone ignora el tamaño de página.
  - Las fórmulas van como imagen de alta resolución (×3).
- **HTML:** un solo archivo que funciona sin internet, con las notas, las flechas y la tecla F para la pantalla completa.
  Se imprime una diapositiva por página.
- **Guardar en un proyecto:** guarda el PDF como un recurso de tipo documento.

## Límites
- Hasta 120 diapositivas y 40 imágenes por presentación. Las imágenes se reducen a 1600 px de lado.
- No hay tablas, columnas, HTML incrustado ni temas propios.
- En el PDF, el texto usa Helvetica (WinAnsi): español, griego común y µ funcionan, y los caracteres raros se sustituyen.
- No hay PPTX (§9.14 lo deja como experimental posterior).

## Guardado
- El texto y las opciones se guardan en IDB `ajustes/presentaciones`, y las imágenes en `ajustes/presentaciones-imagenes`
  como data URL.
- Las imágenes que ya no aparecen en el texto se borran al volver a abrir la herramienta, no mientras escribes, así que
  cortar y pegar no las pierde.
