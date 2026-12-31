# ADR-023: Office → PDF con lector propio + Typst (sin pandoc); LibreOffice WASM aplazado

- **Estado:** **aceptada por el dueño** (31-dic-2026), en dos pasos:
  1. Primero aprobó la propuesta original (pandoc.wasm + Typst, más abajo) y aplazó LibreOffice WASM.
  2. Con sus 9 documentos reales de Word a la vista, **aprobó el cambio** («Apruebo todo»):
     - **sin pandoc**;
     - un **lector propio** de .docx, .xlsx y .pptx;
     - **Typst** para componer el PDF;
     - la fuente de **emojis solo bajo demanda**.
  - **LibreOffice WASM:** sigue aplazado.
  - **Documentos reales:** faltan los de Excel y PowerPoint, más PDFs exportados desde Word como referencia exacta.

## Revisión aprobada: lector propio + Typst (implementada en el Bloque 29)
**Por qué se dejó pandoc.** Con los 9 .docx reales del dueño (alias D1–D9, en `tests/real/office/`, fuera de git):
- pandoc + Typst sacó el texto a la **mitad de tamaño**;
- **perdió el centrado** y los **emojis**;
- coincidió en páginas con LibreOffice en **3 de 9** documentos.

Pandoc convierte el *contenido*, no el *formato directo* (tamaños, alineación, interlineado puestos a mano), y los
trabajos de los estudiantes son casi todo formato directo.

**Qué se hizo:**
- **Lectores propios** en `js/engines/office/`, sobre un tokenizador XML mínimo (en un worker no hay DOMParser):
  - **`docx.js`** lee:
    - estilos con su cadena `basedOn`, `docDefaults` y fuentes del tema;
    - formato directo de párrafo y de texto;
    - listas (numeración multinivel y viñetas Symbol/Wingdings → Unicode);
    - tablas con fusiones horizontales y verticales;
    - imágenes en línea y flotantes (VML incluido);
    - cabecera y pie con campos PAGE/NUMPAGES, saltos de página y bordes y sombreado de párrafo.
  - **`xlsx.js`:**
    - una tabla por hoja visible, con los **valores que guardó Excel**;
    - formatos de número y fecha, con el punto decimal de RD;
    - fusiones, anchos de columna, negrita, color y relleno;
    - aviso si hay fórmulas sin valor guardado;
    - tope de 3000 filas y 40 columnas por hoja;
    - página apaisada si no cabe.
  - **`pptx.js`:** cada diapositiva es **una página del tamaño real** (no pasa por Markdown), con sus formas en su
    posición:
    - herencia de posición y estilo del diseño y del patrón;
    - colores del tema con `lumMod`, `lumOff`, `tint` y `shade`;
    - viñetas por nivel, autoajuste (`normAutofit`), imágenes, tablas, líneas, grupos y fondos.

    Es la consecuencia directa de «lector propio + Typst»: la versión por Markdown perdía el diseño.
- **`typst.js`** genera el código Typst.
  - El texto va **siempre en literales de cadena**, así que nada del documento se ejecuta como código (lo comprueba una
    prueba).
  - **Ajustes medidos contra LibreOffice:**
    - **Bordes de línea:** con la métrica de Word de cada fuente (ascendente + descendente + interlineado externo).
      Typst usaba las métricas «typo» y daba 0,909 em en vez de 1,149 em.
    - **Interlineado:** el espacio extra también va tras la última línea del párrafo, como en Word.
    - **Saltos de línea:** voraces (`linebreaks: "simple"`), sin estrechar espacios.
    - **Resultado:** las mismas líneas que LibreOffice en el informe sintético (44 de 50 iguales; las 6 restantes son
      emojis y el corte de la tabla).
- **Fuentes:** de los paquetes de Ubuntu 24.04, sin modificar.
  - **Liberation, Carlito y Caladea** miden igual que Times, Arial, Courier, Calibri y Cambria.
  - **EB Garamond** se parece a Garamond.
  - **Noto Color Emoji** (10,8 MB) se descarga **solo** si el documento tiene emojis, y se guarda en
    `mi-uni-office-emoji-v1`.
- **CSP intacta.**
  - wasm-bindgen crea 5 funciones con `new Function` (medido: `return 0`, `return true`, `path => path` y dos `throw`).
  - El worker sustituye `Function` por una versión que devuelve el cierre equivalente para esos cuerpos exactos y
    rechaza cualquier otro.
  - No se añadió `unsafe-eval`.
- **Descarga:** Typst 28,3 MB (10,8 MB gzip) más fuentes 8,2 MB (4,3 MB gzip), en total **~15 MB gzip**. Es menos que
  los ~28 MB aprobados para pandoc + Typst.

## Propuesta original (aprobada y luego sustituida por la revisión de arriba)
## Contexto
CONTEXT §9 (Office → PDF) y §7, puntos 2 y 3, más INSTRUCTIONS Fase 7, piden dos motores:
- uno **liviano**, por defecto;
- **LibreOffice WASM** de alta fidelidad, opcional y troceado.

El spike S3 (`spikes/s3-office/README.md`) midió lo siguiente:
- **pandoc.wasm 3.14 + Typst 0.7:**
  - convierte docx, pptx, xlsx, odt y rtf en **los 3 navegadores**, sin SharedArrayBuffer y sin red;
  - el PDF sale en menos de 1 s una vez cargado;
  - pesa **~28 MB en gzip**.
- **LibreOffice WASM (ZetaOffice):**
  - necesita **hilos, es decir COOP/COEP**, que GitHub Pages no da;
  - pesa unos 150 MB;
  - se distribuye desde un host externo.

## Propuesta
1. **El motor liviano es pandoc.wasm (GPL-2.0-or-later) + typst.ts (Apache-2.0).**
   - Se descarga bajo demanda, como Ghostscript.
   - Corre en un worker.
   - Lleva fuentes métricamente compatibles: Liberation, Carlito y Caladea.
2. **El .pptx va por el motor de Presentaciones (ADR-022):** pandoc pptx → Markdown → diapositivas → PDF de 16:9. Una
   página por diapositiva; no sale un documento corrido.
3. **El .xlsx toma los valores guardados** en el archivo. Se avisa si una celda tiene fórmula y no tiene valor.
4. **Siempre se avisa** de que no es idéntico a Word, con una vista previa de las primeras páginas (pdf.js) y el atajo al
   Compresor.
5. **LibreOffice WASM se aplaza.**
   - **Exigiría:**
     - aislar toda la app con COOP/COEP desde el service worker;
     - trocear y alojar unos 150 MB;
     - aceptar 200–300 MB de RAM, algo que el iPhone difícilmente da.
   - **Se reabre si** los 15 documentos reales muestran que el motor liviano «falla» en casos que importan.

## Pendiente del dueño
- Documentos reales de **Excel** y **PowerPoint**, y Word con **tablas e imágenes**.
- Los **PDF exportados desde Word** de esos mismos documentos: son la referencia exacta (LibreOffice cambia Garamond
  por una fuente más ancha y no sirve para medir esos casos).
