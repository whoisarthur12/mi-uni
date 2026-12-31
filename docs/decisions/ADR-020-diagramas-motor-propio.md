# ADR-020: Diagramas con un motor propio (sin Mermaid ni markmap)

- **Estado:** **decidida con la delegación del dueño** («elige la opción más lógica», 31-dic-2026).
  - **Pendiente de su visto bueno.** Si se prefiere Mermaid, el cambio queda dentro de `js/engines/diagramas/`: la
    pantalla y la exportación no cambian.
- **Contexto (CONTEXT §9.13 e INSTRUCTIONS 6.2):**
  - El documento nombra Mermaid y markmap.
  - Advierte que Mermaid es pesado y que el PNG puede fallar por `foreignObject`: Mermaid escribe las etiquetas como
    HTML dentro del SVG, y al dibujar ese SVG en un canvas el texto se pierde o el navegador bloquea el canvas.
  - Pide que la solución quede validada.

## Opciones
| Opción | Peso | PNG/PDF | Riesgo |
|---|---|---|---|
| **A. Propio (elegida)** | unos 40 KB sin minificar, sin dependencias | **texto como `<text>`**: el PNG es el mismo SVG en un canvas; el PDF se dibuja con pdf-lib (vectorial) | la maquetación es nuestra: se cubre con pruebas (sin solapes, 30 nodos, ciclos) |
| B. Mermaid 11 (MIT) + markmap (MIT, con d3) | unos 2,5–3 MB minificado, más d3 | `htmlLabels: false` reduce el problema de `foreignObject` pero no en todos los diagramas | **descarga grande**: hay que avisar al dueño antes (INSTRUCTIONS §0); el PDF quedaría como imagen |

## Decisión
A. Tres modos que salen de texto:
- **Flujo:** acepta un **subconjunto de la sintaxis de Mermaid**, para quien ya la conoce. Lo admitido:
  - formas `[ ]`, `( )`, `([ ])`, `(( ))`, `{ }`, `[/ /]` y `[[ ]]`;
  - flechas `-->`, `-.->`, `==>` y `---`, con `|texto|` o `-- texto -->`;
  - cadenas `A --> B --> C`, `%%` para comentarios, y `flowchart TD/LR`.

  También acepta **texto llano** («Inicio -> Leer datos -> ¿Son válidos?»). Una pregunta entre `¿?` se dibuja como
  rombo. Lo que no se admite (`subgraph`, `classDef`…) se señala con su número de línea y se ignora.

  La maquetación es un Sugiyama simplificado:
  - los ciclos se invierten (las vueltas atrás van por un costado);
  - las capas salen del camino más largo;
  - las aristas largas pasan por nodos ficticios;
  - el orden dentro de cada capa sale de los baricentros, con una pasada de enderezado.
- **Mapa mental:** desde un esquema en Markdown (títulos y listas con sangría). Las ramas se reparten a los dos lados
  según su alto.
- **Línea de tiempo:** vertical, «fecha: hito», con descripción por sangría o `|`.
- **Métricas exactas de Helvetica** (`engines/comun/helvetica.js`, generado desde las AFM que trae pdf-lib): el texto
  cabe en sus cajas igual en SVG, PNG y PDF.
- **PDF:**
  - Helvetica estándar (WinAnsi).
  - Los símbolos que no tiene se escriben con letras (≥ → `>=`, → → `->`) y la pantalla lo avisa. El SVG y el PNG los
    conservan.
  - Páginas «A la medida», Carta o A4 (escala para caber, nunca se agranda).

## Consecuencias
- Nada nuevo en `js/vendor/` ni en LICENSES.md. Las métricas de Helvetica son datos de las AFM de Adobe, de
  redistribución libre, que pdf-lib ya incluye (MIT).
- No hay arrastrar y soltar: la edición es solo por texto, decisión de alcance de §9.13.
