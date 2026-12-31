# Citas y bibliografía (Fase 3, bloque 16)

Herramienta de CONTEXT §9.6. Funciona sin conexión salvo la búsqueda por DOI o ISBN. Esa búsqueda solo ocurre al pulsar
«Buscar» y envía únicamente el número (ADR-007). No hay dependencias nuevas: usa citeproc-js y los estilos CSL que ya
estaban vendorizados (ADR-008). Lo único añadido es APA 6, que es CC BY-SA 3.0, como el resto de estilos.

## Qué hace
- **Biblioteca de fuentes** guardada en el teléfono (IndexedDB, almacén `fuentes`, hasta 5000).
  - Se busca por autor, título, año, revista, etiqueta o nota, sin importar las tildes.
  - Cada fuente puede tener proyecto, etiquetas y notas.
  - Va en la **copia completa** de Ajustes. Al restaurarla, las fuentes repetidas no se duplican.
- **Añadir una fuente**, de tres maneras:
  - **Buscar por DOI o ISBN.** El DOI se busca en CrossRef. El ISBN se busca en Open Library y, si no aparece, en Google
    Books sin clave.
    - El aviso de red está siempre visible junto al botón.
    - Lo que llega se abre en el formulario para **revisarlo antes de guardar**, con lo que conviene mirar: las mayúsculas
      del título y los apellidos compuestos.
  - **Escribirla a mano.**
    - Hay 12 tipos: libro, capítulo, artículo de revista científica, periódico, magacín, página web, tesis, informe,
      ponencia, entrada de enciclopedia, video y otro documento.
    - Cada tipo pide solo sus campos.
    - Los autores se editan uno a uno, con la casilla «Es una institución».
    - La referencia se ve **en vivo** en el estilo elegido.
  - **Importar** BibTeX (.bib), RIS (.ris) o CSL JSON (.json), que son los formatos de Zotero, Mendeley, EndNote y Google
    Académico.
- **Duplicados:** dos fuentes son la misma si comparten DOI, ISBN o título + año. Por ejemplo, un libro escrito a mano sin
  ISBN se reconoce cuando después llega por búsqueda de ISBN. Al guardar a mano se pregunta; al importar se omiten.
- **Estilos:**

  | Estilo | Archivo CSL | Notas |
  |---|---|---|
  | **APA 7.ª edición (español)** | `apa-es.csl` | Por defecto (decisión del dueño). «y» entre autores, «Recuperado de»/«En», fechas en español. |
  | APA 7th edition (inglés) | `apa.csl` + `en-US` | El original, para trabajos en inglés. |
  | APA 6.ª edición (español) | `apa6-es.csl` | Algunas universidades aún la piden: lleva ciudad y editorial («Buenos Aires: Sudamericana»). |
  | IEEE | `ieee.csl` | Numérico: [1], [2]… en el orden en que se añadieron las fuentes. |
  | MLA 9.ª edición | `modern-language-association.csl` | |
  | Chicago 17.ª ed. (autor-fecha) | `chicago-author-date.csl` | |
  | Harvard (Cite Them Right) | `harvard-cite-them-right.csl` | |
  | Vancouver (NLM) | `nlm-citation-sequence.csl` | Numérico, para ciencias de la salud. |

  El estilo por defecto sale de Ajustes › Formato › Estilo de cita. El que se elige en la herramienta se recuerda.
- **Bibliografía:**
  - Entran las fuentes **marcadas** del proyecto elegido, o todas.
  - Se ordenan como pide el estilo y se muestran con sus cursivas y, en APA, MLA y Chicago, con sangría francesa.
  - **Copiar** pone en el portapapeles HTML con cursivas, que Word y Google Docs conservan, junto con texto plano.
  - **Descargar** en Word (.docx), **PDF**, Markdown o texto.
- **El .docx** es WordprocessingML escrito a mano, como en Portadas:
  - un párrafo por referencia, con sangría francesa de 1,27 cm;
  - cursivas como formato real de Word, no como asteriscos;
  - doble espacio en APA y MLA;
  - letra, tamaño, papel y márgenes de Ajustes › Formato.
- **El PDF** (bloque 18) sirve para unir portada + trabajo + bibliografía en «Unir y ordenar» (CONTEXT §3.3, paso 4):
  - misma maqueta que el .docx: título centrado en negrita, sangría francesa de 1,27 cm (o el número a la izquierda en
    IEEE y NLM), doble espacio en APA y MLA, y 6 pt entre entradas a espacio sencillo;
  - vectorial, con las fuentes estándar del PDF y sin incrustar ninguna, como en Portadas: Times para Times New Roman y
    Georgia, y Helvetica para Arial y Calibri, con su cursiva y negrita reales;
  - las URL y los DOI largos se cortan tras «/», «.» o «-», nunca en «htt|ps»; ninguna entrada deja un renglón suelto
    al pie de página;
  - las letras que no existen en esas fuentes (✓, griego…) salen como «?» y la ventana lo avisa: en el .docx sí salen.
- **Citas en el texto:** «Citar» da la cita entre paréntesis y la narrativa, con la página si se escribe, por ejemplo
  «(Kucsko y Maurer, 2013, p. 55)» y «Kucsko y Maurer (2013, p. 55)». En estilos numéricos solo hay una forma.
- **Exportar las fuentes** marcadas en BibTeX, RIS o CSL JSON, para llevarlas a Zotero o a otro teléfono.

## Cómo está hecho
| Pieza | Archivo |
|---|---|
| Modelo puro (tipos, campos, normalizar, duplicados, búsqueda) | `js/core/fuentes-modelo.js` |
| Biblioteca en IndexedDB (v4: almacén `fuentes`) e importación con duplicados | `js/core/fuentes.js` |
| DOI/ISBN: validación, URL y consulta con las reglas de ADR-007 | `js/core/net-guard.js` (`normalizarDOI`, `normalizarISBN`, `urlMetadatos`, `consultarMetadatos`) |
| DOI/ISBN → borrador CSL (traduce los tipos de CrossRef, quita el HTML de los títulos) | `js/modules/citas/lookup.js`, el **único** archivo que usa la excepción de red (lo vigila `tests/policy/net-guard-scope.test.mjs`) |
| citeproc-js, HTML → texto/Markdown/trozos | `js/engines/citas/cite.js` |
| Worker persistente: un motor por estilo, mientras la herramienta está abierta | `js/engines/citas/cite-worker.js` + `motor.js` (creado con `core/workers.js`) |
| Catálogo de estilos | `js/engines/citas/estilos.js` |
| BibTeX / RIS / CSL JSON | `js/engines/citas/formatos.js` |
| .docx de la bibliografía | `js/engines/citas/docx.js` |
| PDF de la bibliografía (renglones puros + pdf-lib) | `js/engines/pdf/bibliografia.js` |
| Pantalla | `js/modules/citas/index.js` |

- **Sin conexión:**
  - el módulo pesa unos 80 KB;
  - citeproc y los 8 estilos con sus 2 idiomas, unos 1,5 MB, se descargan con «Usar sin conexión».
- **Seguridad:**
  - el HTML de citeproc se pinta con nodos, nunca con `innerHTML`, y solo se reconocen `<i>`, `<b>`, `<sup>` y `<sub>`;
  - la consulta va sin cookies, sin `Referer` y sin caché, con 10 s de límite;
  - un 404 es «no encontrado»; un 429 dice que el servicio está saturado; sin red, se pide completar los datos a mano.
- **APA 6 en español:** `tools/make_apa6_es.py` genera `apa6-es.csl` a partir del oficial `apa-6th-edition.csl`, con las
  mismas adaptaciones que `apa-es.csl`. Cambios aplicados:
  - «y» en vez de «&», sin coma antes de la «y»;
  - fechas «2024, 15 de marzo»;
  - sin el sufijo «website:»;
  - guion largo en los rangos de páginas.

## Pruebas
- `node --test tests/core/citas.test.mjs`: 12 pruebas.
  - 20 fuentes de 12 tipos (`tests/fixtures/fuentes-20.json`) en APA 7, ordenadas, con cursivas y «y».
  - Los 8 estilos.
  - Ida y vuelta BibTeX, RIS y CSL JSON sin perder datos.
  - El .docx.
  - DOI/ISBN y la consulta con un `fetch` simulado.
- `tests/ui/bloque16.e2e.cjs`: 9 pasos en Chromium, Firefox y WebKit.
  - Importar, buscar DOI e ISBN, escribir a mano, citar, estilos, Word y BibTeX, copia completa, y sin conexión.
  - La red se simula: Chromium y Firefox usan `ctx.route` solo alrededor de cada búsqueda. WebKit sustituye `fetch` para
    esos tres hosts, porque Playwright no intercepta las peticiones de una página controlada por un service worker en
    WebKit.

## Límites conocidos
- Los apellidos compuestos no se pueden deducir de «Gabriel García Márquez» (Open Library y Google Books dan el nombre
  completo): se avisa y hay que corregirlos a mano.
- CrossRef devuelve los títulos con las mayúsculas de la revista; APA pide mayúscula solo al principio y en nombres propios.
  No se cambian solas porque romperían nombres propios y siglas: se avisa.
- Google Books sin clave puede responder 429 (cuota anónima agotada). Es solo un respaldo de Open Library.
