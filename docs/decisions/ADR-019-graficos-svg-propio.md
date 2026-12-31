# ADR-019: Gráficos con un motor SVG propio, sin Chart.js ni ECharts

- **Estado:** **decidida con la delegación del dueño** («elige la opción más lógica», 31-dic-2026).
  - **Pendiente de su visto bueno.** Si prefiere una librería, el cambio queda dentro de `js/engines/graficos/svg.js`:
    la pantalla, la lectura de datos y la exportación no cambian.
- **Contradicción que se señala:**
  - CONTEXT §9.12 dice «Decidir en la Fase 0 entre Chart.js (PNG) y ECharts (SVG)» y el spike S9 lo iba a medir.
  - **S9 nunca se hizo** (`docs/fase0-resumen.md`: «Sin empezar»).
  - Aquí se elige una **tercera opción**, la misma línea de ADR-017 (diff propio frente a jsdiff).

## Qué se necesita
- 8 tipos sencillos: barras agrupadas, apiladas y horizontales; líneas; áreas; circular; dispersión; histograma.
- Título, ejes, leyenda, cuadrícula y valores sobre los datos.
- Paletas aptas para daltonismo.
- **PNG 2×/3×**, **SVG** y copiar al portapapeles.
- Que funcione sin conexión y con la CSP actual (sin `unsafe-eval` ni estilos en línea).

## Opciones
| Opción | Peso | SVG | Riesgo |
|---|---|---|---|
| **A. Propio (elegida)** | unos 25 KB sin minificar, sin dependencias | sí: es lo que produce | mantener el código de los ejes y las etiquetas; lo cubren 16 pruebas en Node y la e2e en 3 motores |
| B. Chart.js 4 (MIT) | unos 200 KB | **no**: solo canvas (habría que añadir un adaptador) | el criterio pide SVG |
| C. ECharts 5 (Apache-2.0) | unos 1.000 KB completo; unos 400 KB a medida, con un build que el proyecto no tiene | sí | 40 veces más peso para 8 tipos de gráfico; otra dependencia que vendorizar, fijar y registrar |

## Decisión
A.
- `engines/graficos/datos.js` lee la tabla.
  - Formatos: TSV de Excel/Sheets, CSV con `,` `;` o `|` y comillas, JSON (lista de objetos o de listas) y columnas
    separadas por espacios.
  - Detecta encabezados y tipos de columna.
  - **Vota el separador decimal**: «1.234,56» frente a «1,234.56». Los casos ambiguos, como «1,500», pesan poco y no
    dan seguridad.
- `engines/graficos/svg.js` dibuja.
  - Marcas «bonitas»: 1, 2, 2,5 y 5 × 10ⁿ.
  - Números con el mismo separador que los datos.
  - Etiquetas del eje X giradas o saltadas cuando no caben.
  - Texto siempre escapado.
  - `<title>` y `aria-label` para lectores de pantalla.
- **El PNG sale del mismo SVG**: se dibuja como imagen (`img-src blob:`, que la CSP ya permite) en un canvas a 2× o
  3×. Lo que se ve es lo que se exporta.
- Límites: más de 2.000 puntos en líneas o dispersión → se dibuja 1 de cada k y se avisa. Más de 200 categorías en
  barras o circular → solo las primeras 200, con aviso. Datos de más de 2 MB o más de 20.000 filas → se avisa.

## Consecuencias
- No entra nada en `js/vendor/` ni en LICENSES.md.
- Si algún día hacen falta gráficos interactivos (zoom, tooltips) o de muchos miles de puntos, se reconsidera
  ECharts con su build a medida.
