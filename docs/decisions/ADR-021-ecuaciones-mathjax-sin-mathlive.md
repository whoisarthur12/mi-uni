# ADR-021: Ecuaciones con MathJax (SVG en un worker) y editor propio, sin MathLive

- **Estado:** **decidida con la delegación del dueño** («elige la opción más lógica», 31-dic-2026).
  - **Pendiente de su visto bueno.**
  - **Contradicción que señalo:** CONTEXT §9.15 pide MathLive y KaTeX, pero MathLive no funciona con nuestra CSP.

## Contexto
CONTEXT §9.15 e INSTRUCTIONS 6.4 piden:
- editor visual MathLive con teclado táctil;
- render con KaTeX;
- exportar LaTeX, MathML, SVG y PNG transparente.

Lo comprobé en el código de MathLive 0.112.1:
- **MathLive dibuja con `innerHTML` y atributos `style="height:…em"`** (8 plantillas de marcado: cajas, líneas de
  fracción, delimitadores).
- La CSP de la app (`style-src 'self'`, sin `'unsafe-inline'`; ADR-004) **bloquea esos atributos**, así que el editor se
  vería roto.
- Para usarlo habría que añadir `'unsafe-inline'` a `style-src` en **toda** la app (la CSP va en un `<meta>` único).
  Eso es cambiar la política de seguridad, y lo decide el dueño.

**KaTeX** produce HTML+CSS. Para el PNG o el SVG habría que meterlo en un SVG con `foreignObject`: el mismo problema que
ADR-020 evitó en Diagramas, y en Safari las fuentes web no cargan dentro de una imagen.

## Decisión
- **Render: MathJax 3.2.2** (Apache-2.0), salida **SVG de trazos**:
  - Cada glifo es un `<path>`: sin fuentes web, sin `foreignObject` y sin estilos en línea. El PNG es ese SVG en un
    canvas.
  - Da **MathML** con `tex2mml`, para Word.
  - Corre en un **worker sin red** (lockdown, ADR-004) con el adaptador liteDOM, sin tocar el `document`.
  - Seis componentes `es5/` **sin modificar**, sin el lector de voz SRE. Pesan 1,89 MB / **622 KB gzip** y solo se
    descargan al usar la herramienta.
  - Arranca en unos 100–140 ms; una fórmula compleja tarda menos de 5 ms (en Node).
- **Editor propio:**
  - LaTeX con vista previa en vivo.
  - **Plantillas y teclado de símbolos táctil**: 7 grupos y más de 100 botones, cada uno dibujado con MathJax.
  - **Casillas «⬚»** como las de un editor visual: lo seleccionado entra en la primera; Tab o «Siguiente casilla» salta
    a la próxima.
  - Errores de LaTeX en español.
- **Sin paquetes que pidan red** (`autoload`, `require`) y sin `noundefined`: un comando mal escrito se señala.

## Alternativas, para que decida el dueño
| Opción | Qué cambia | Coste |
|---|---|---|
| **A. Actual** | Editor de LaTeX con plantillas y casillas; la CSP no se toca | No es WYSIWYG: se ve el LaTeX y la fórmula al lado |
| B. MathLive + `style-src 'unsafe-inline'` | WYSIWYG y teclado virtual de MathLive. MathJax sigue para exportar | +854 KB (232 KB gzip) + 300 KB de fuentes; CSP más débil en toda la app. El riesgo real es bajo, porque `img-src`, `font-src` y `connect-src` impiden sacar datos por CSS, pero es una concesión |

## Consecuencias
- Nueva dependencia: `js/vendor/mathjax-3.2.2/` (VERSIONS.md y LICENSES.md, con SHA-256).
- Presentaciones (6.3) usará este mismo motor para las fórmulas (`$…$`), así no hay dos librerías de matemáticas.
- Se pega en Word:
  - como imagen (seguro);
  - como MathML, que suele volverse ecuación editable en Word para Windows: **sin comprobar** (spike S8, lo prueba el
    dueño).
