# Spike S3 · Office → PDF (31-dic-2026)

**Pregunta:** ¿qué motor convierte Word, PowerPoint y Excel a PDF dentro del navegador, sin servidor, sin
SharedArrayBuffer (Pages no da COOP/COEP) y con archivos ≤ 100 MB?

**Estado:**
- Están medidos el **motor liviano** y su funcionamiento en los 3 navegadores.
- **Falta:**
  - **los 15 documentos reales del dueño** (INSTRUCTIONS §8), que son los que deciden la fidelidad;
  - **su visto bueno a las descargas grandes** (regla de la conversación inicial).

## Candidatos
| Motor | Qué es | Licencia | Peso | SAB / COOP-COEP | Medido |
|---|---|---|---|---|---|
| **pandoc.wasm 3.14** (`pandoc-wasm` 1.2.0) + **Typst** (`typst.ts` 0.7.0) | El documento se lee como estructura (títulos, párrafos, tablas, imágenes, listas) y se recompone con Typst | GPL-2.0-or-later (compatible con AGPL-3.0) + Apache-2.0 | 62,5 MB + 28,3 MB (**16,9 + 10,8 MB en gzip**), más ~2 MB de fuentes | **No los necesita**: es WASI de un solo hilo | Sí |
| **LibreOffice WASM** (ZetaOffice) | La suite completa compilada; maqueta como Word | MPL-2.0 | ~150 MB (CONTEXT §7) | **Sí los necesita** (hilos): en Pages solo se conseguiría con un service worker que inyecte COOP/COEP en toda la app | **No**: se distribuye desde `zetaoffice.net` (fuera de la lista permitida) |
| mammoth / docx-preview | DOCX → HTML | BSD-2 / Apache-2.0 | ~1 MB | No | Descartado: el PDF exigiría imprimir HTML, que en iOS falla (S6, ADR-022) |

## Resultados del motor liviano (documentos sintéticos de `gen_fixtures.py`)
Los tiempos son sin la descarga (servidor local). La primera conversión incluye compilar el WASM.

| Paso | Chromium | Firefox | WebKit | Node |
|---|---|---|---|---|
| Iniciar pandoc (compilar 62 MB) | 390 ms | 974 ms | 2.062 ms | 252 ms |
| informe.docx → Typst (1.ª / 2.ª vez) | 552 / 298 ms | 314 / 206 ms | 409 / 208 ms | 2.103 ms |
| Iniciar Typst con 3 fuentes | 135 ms | 489 ms | 443 ms | 82 ms |
| Typst → PDF (3 páginas, 66 KB) | 326 ms | 64 ms | 212 ms | 164 ms |

- **Memoria:** el proceso de Node completo ocupa **380 MB** de RSS, y pandoc arranca con `-H64m`.
  - **Riesgo en iPhone:** es probable que entre, por debajo del tope de unos 1,4 GB de S1, pero hay que medirlo en el
    aparato.
- **Fidelidad con los sintéticos.** La referencia es LibreOffice de escritorio.

| Documento | Resultado | Qué se pierde |
|---|---|---|
| Informe .docx (títulos, 6 párrafos, tabla 13 × 4, imagen, listas, salto de página) | **Aceptable** | Los colores y tamaños de los estilos de título, los bordes de la tabla y la maqueta exacta: Typst recompone el texto a su manera |
| Presentación .pptx (7 diapositivas, una con imagen) | **Falla como presentación** | Sale como un documento corrido. **Ruta propuesta:** pandoc pptx → Markdown → el motor de Presentaciones (ADR-022), una página por diapositiva en 16:9 |
| Hoja .xlsx (2 hojas, fórmulas) | **Aceptable con un límite** | Las fórmulas salen vacías si el archivo no guarda los valores calculados. Excel y Sheets sí los guardan; `openpyxl`, que generó el sintético, no |

## Conclusión provisional
1. **El motor liviano es viable en los 3 motores, sin SAB y sin red.**
   - **Costo:** **~28 MB comprimidos** de descarga opcional, que caben en Pages sin trocear.
   - **Fidelidad:** de **estructura**, no de maqueta. Sirve para entregar el contenido en PDF, no para que se vea idéntico
     a Word.
2. **LibreOffice WASM, aplazado.**
   - **Exigiría:**
     - aislar toda la app con COOP/COEP inyectados por el service worker, un cambio de seguridad que afecta a todo;
     - trocear unos 150 MB;
     - alojar los binarios: no se pueden pedir a `zetaoffice.net`, porque la CSP y el net-guard no lo permiten.
   - **Esto lo decide el dueño:** ADR-023 (propuesta).
3. **Antes de construir la Fase 7 hacen falta:**
   - los 15 documentos reales en `tests/real/office/`, con informes con tablas e imágenes, presentaciones, hojas con
     gráficos y uno con fuentes raras;
   - el visto bueno a la descarga de ~28 MB;
   - el visto bueno a las fuentes métricamente compatibles:
     - Liberation (OFL), para Arial, Times y Courier;
     - Carlito (OFL), para Calibri;
     - Caladea (Apache-2.0), para Cambria.

## Cómo repetirlo
```bash
cd spikes/s3-office && npm i && python3 gen_fixtures.py
node pandoc.mjs && node typst.mjs        # Node: tiempos y PDFs en fixtures-gen/
# Navegador: servir esta carpeta y abrir pandoc-navegador.html / typst-navegador.html; window.res trae las cifras
```
Las fuentes de `typst.mjs` salen de `/usr/share/fonts/truetype` (Liberation y Carlito). En el navegador hay que copiarlas
a `fixtures-gen/`.
