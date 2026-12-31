# Office a PDF (Fase 7, Bloque 29)

Convierte **Word (.docx)**, **Excel (.xlsx)** y **PowerPoint (.pptx)** a PDF en el propio teléfono. Ningún archivo sale
del dispositivo. Decisión: **ADR-023** (revisión aprobada: lector propio + Typst, sin pandoc). Ruta: `#/m/office`.

## Cómo funciona
1. **Leer.** Un worker abre el ZIP y lo convierte a una representación intermedia con el lector propio del formato:
   - `js/engines/office/docx.js`;
   - `js/engines/office/xlsx.js`;
   - `js/engines/office/pptx.js`.
2. **Traducir a Typst.** `js/engines/office/typst.js` genera el código. El texto va siempre entre comillas: nada del
   documento se ejecuta como código.
3. **Preparar.** La página trae **solo las fuentes que el documento usa** y compila el WASM de Typst. La fuente de emojis
   se trae únicamente si hay emojis.
4. **Componer.** Un segundo worker, sin red, compone el PDF.
5. **Comprobar.** pdf.js abre el PDF (guarda de salida: tiene que abrir y tener páginas) y pinta las 3 primeras páginas
   como vista previa.
6. **Avisar.** La lista «Qué cambió respecto a Office» enseña las fuentes sustituidas y lo que no se dibuja.
7. **Seguir.** «Seguir con este PDF» lleva a Comprimir o Unir.

**Memoria (ADR-003), medida en la Fase 8.**
- **Pico en Chromium:** +202–230 MB sobre la pantalla abierta, con documentos de 9–39 KB. Casi todo es Typst compilado
  (28 MB de WASM) y las fuentes.
- **Modelo `office`:** 200 MB de arranque, 30 MB por trabajo, 6 × el tamaño del archivo (provisional, falta un Word
  con muchas imágenes) y un margen de 1,5.
- **Límites resultantes:**
  - iPhone con 3 GB supuestos: aviso desde 18 MB y bloqueo (con «Intentar de todos modos») desde 75 MB;
  - escritorio: 37 MB y 113 MB.
- **Al salir de la herramienta** se suelta Typst compilado (unos 40 MB menos medidos). Volver a entrar lo recompila
  desde la caché, en ~1 s.
- **Si la pestaña se cierra a mitad**, el dispositivo aprende su límite.

## Descarga
| Pieza | Bruto | gzip | Cuándo |
|---|---|---|---|
| Typst 0.7.0 (WASM + JS) | 28,5 MB | 10,8 MB | La primera conversión, o «Descargar» para usar sin conexión |
| Fuentes (Liberation, Carlito, Caladea, EB Garamond) | 8,2 MB | 4,3 MB | Ídem; en línea se traen solo las del documento |
| Noto Color Emoji | 10,8 MB | 10,0 MB | **Solo** si el documento tiene emojis. Se guarda en la caché `mi-uni-office-emoji-v1` |

## Fidelidad medida (31-dic-2026)
**Referencia:** LibreOffice 24.2 (`soffice --convert-to pdf`), con las mismas fuentes libres. Todavía no hay PDFs
exportados desde Word.

**Columnas:**
- **Págs.:** Mi Uni / LibreOffice.
- **Líneas iguales:** líneas de texto que salen idénticas en los dos (mismo corte de línea). Basta que una línea corte una
  palabra antes para que el resto del párrafo cuente como distinto.

**Veredictos (INSTRUCTIONS):** *fiel* = mismas páginas y aspecto; *aceptable* = mismas páginas o ±1, con diferencias
menores de corte; *falla* = contenido perdido o ilegible.

| Doc. | Contenido | Fuentes | Págs. | Líneas iguales | Veredicto |
|---|---|---|---|---|---|
| informe.docx (sintético) | Estilos, justificado a 1,5, sangrías, tabla con fusión, imagen, listas, cabecera y pie con «Página X de Y», emojis, salto de página | Times, Calibri, Arial | 3/3 | 45/50 | **fiel** (difieren los emojis y dónde se corta la tabla) |
| hoja.xlsx (sintético) | 2 hojas + 1 oculta, fusión, formatos #,##0.00, %, fecha, relleno, bordes | Calibri, Cambria | 2/2 | 8/10 | **fiel** |
| hoja-sin-valores.xlsx | Fórmulas sin valor guardado | Calibri | 2/2 | — | **aceptable**: celdas vacías **con aviso** |
| presentacion.pptx (sintético) | Título, viñetas de 2 niveles, imagen, tabla con estilo, notas | Calibri | 4/4 | 13/13 | **fiel** |
| D1 (real) | Texto con formato directo | Times New Roman | 2/2 | 17/35 | aceptable |
| D2 (real) | Texto | Garamond | 2/2 | 4/40 | aceptable* |
| D3 (real) | Texto largo | Garamond | 4/5 | 4/100 | aceptable* |
| D4 (real) | Texto | Times New Roman | 1/1 | 22/28 | aceptable |
| D5 (real) | Texto con emojis y líneas separadoras | Segoe UI Emoji → Carlito | 3/3 | 59/68 | aceptable |
| D6 (real) | Texto justificado a 1,5 | Arial | 1/1 | 13/22 | aceptable |
| D7 (real) | Texto | Garamond + Times | 2/2 | 2/46 | aceptable* |
| D8 (real) | Texto | Garamond | 2/2 | 9/54 | aceptable* |
| D9 (real) | Texto | Garamond | 3/4 | 6/85 | aceptable* |

\* **Garamond:** LibreOffice la cambia por DejaVu Serif, que es bastante más ancha; Mi Uni usa EB Garamond, más
parecida a la Garamond de Word. Con Garamond, LibreOffice **no sirve como referencia**: hace falta el PDF exportado desde
Word.

**En las fuentes de métrica compatible** (Times, Arial, Calibri), el interlineado y el espacio entre párrafos salen
**idénticos** (20,7 pt por línea a 12 pt × 1,5 en los dos). Los cortes difieren a veces por una palabra cuando la línea
está al límite: LibreOffice deja que el texto sobresalga 0,2 pt.

**Tiempos.**
- **En Node:** leer 6–112 ms; leer + componer 28–245 ms.
- **En el navegador** (con WASM ya en caché, incluye compilarlo):
  - Word: 1,0–1,4 s en Chromium y Firefox; 2,0 s en WebKit.
  - Excel y PowerPoint: 0,35–0,95 s.

## Qué no se reproduce (sale en la lista de avisos cuando aparece)
- Gráficos, SmartArt, formas complejas (salen como rectángulos), formas giradas (salen derechas).
- Ecuaciones de Word (salen como texto en cursiva).
- Notas al pie (queda su marca), cuadros de texto (van en el flujo), imágenes flotantes (van en línea donde están
  ancladas), recortes de imagen de PowerPoint, imágenes EMF/WMF.
- Excel: no recalcula fórmulas, usa el valor que guardó Excel; no respeta el «área de impresión»; tope de 3000 filas y
  40 columnas por hoja.
- Archivos antiguos (.doc, .xls, .ppt): se rechazan y se explica cómo guardarlos en el formato nuevo.
- Documentos con macros: las macros nunca se ejecutan (solo se lee el XML).

## Seguridad (INSTRUCTIONS §0, entradas no confiables)
- **Aislamiento:** el documento solo se lee como XML en un worker sin red (`lockdown.js`).
- **El texto nunca es código:** va a Typst en literales de cadena (`tests/core/office.test.mjs` lo prueba con `"`, `\`,
  `#` y `$`).
- **CSP sin cambios.**
  - El compilador de Typst (wasm-bindgen) crea 5 funciones con `new Function`.
  - El worker las sustituye por cierres equivalentes y rechaza cualquier otro cuerpo.
  - No se usa `unsafe-eval`.

## Pruebas
- **Node** (`tests/core/office.test.mjs`, 9 pruebas):
  - XML, formatos de Excel, fuentes;
  - los 3 lectores con los documentos sintéticos;
  - el escapado;
  - una compilación real con Typst;
  - los documentos reales, si `tests/real/office/` existe.
- **e2e** (`tests/ui/bloque29.e2e.cjs`, 7 pasos × 3 navegadores):
  - Word, Excel y PowerPoint;
  - emojis bajo demanda;
  - Office → Comprimir;
  - errores útiles (.doc antiguo, ZIP dañado);
  - uso sin conexión.
- **Auditoría:** pantallas `office` y `office-resultado`.
- **Documentos sintéticos:** `tests/fixtures/office/generar.py`. Son propios, sin datos de usuarios.

## Pendiente
- Documentos reales de Excel y PowerPoint, y Word con tablas e imágenes.
- Los PDF exportados desde Word, para medir contra la referencia exacta.
- Si con ellos algo importante «falla», se reabre LibreOffice WASM (ADR-023, aplazado).
