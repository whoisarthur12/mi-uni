# Spike S4: corrector ortográfico (nspell + diccionario es_DO)

Mide si el Corrector (INSTRUCTIONS 4.3, CONTEXT §9.7) puede usar **nspell** con un diccionario Hunspell en español
dentro de un worker, con la CSP de la app, y cuánto pesa. Resultado y propuesta: [ADR-018](../../docs/decisions/ADR-018-corrector-nspell-es-do.md).

## Cómo repetirlo
1. Descargar (no van al repo; `dic/` está en `.gitignore`):
   - `es_DO.aff` y `es_DO.dic` de LibreOffice/dictionaries en el commit `79195b0` (RLA-ES 2.9):
     `https://raw.githubusercontent.com/LibreOffice/dictionaries/79195b017e6d70151337856c59e7d13d311d6630/es/es_DO.{aff,dic}`
   - para comparar, `dictionary-es-do` 2.0.0 de npm (RLA-ES 2.8) como `npm-es_DO.{aff,dic}`.
2. `js/nspell.mjs` sale de `tools/empaquetar-nspell.mjs` a partir de `nspell` 2.1.5 e `is-buffer` 2.0.5 de npm (los
   dos MIT). nspell es CommonJS; el script lo envuelve en un único módulo ES sin build y sin `eval`.
3. Servir el repo con `spikes/s10-plataforma/runner/pages-server.cjs` y abrir `spikes/s4-corrector/index.html` (con la
   CSP de la app, sin los hosts de DOI/ISBN): un worker módulo descarga el diccionario, lo carga, revisa 10.400
   palabras y pide sugerencias.

## Medido (31-dic-2026)
| | Chromium | Firefox | WebKit | Node |
|---|---|---|---|---|
| Cargar el diccionario es_DO 2.9 | 797 ms | 937 ms | 713 ms | 717 ms |
| Revisar 10.400 palabras | 4 ms | 3 ms | 5 ms | — |
| 11 sugerencias | 179 ms | 130 ms | 157 ms | 2–20 ms cada una |
| Memoria del diccionario cargado | — | — | — | **75 MB** (2.9) · 51 MB (2.8 de npm) |

- Peso: `nspell.mjs` 29 KB; `es_DO.dic` 700 KB más `es_DO.aff` 162 KB (unos 230 KB con gzip, que GitHub Pages aplica).
- Funciona igual en los 3 motores y no choca con la CSP.
- Aciertos: fotosintesis → fotosíntesis, nesesario → necesario, exepción → excepción, preveer → prever,
  dijistes → dijiste. La 2.9 reconoce «pingüino»; la 2.8 de npm no.
- **A mejorar:**
  - el orden de las sugerencias: tambien → «cambien, también». Se arregla poniendo primero lo que solo difiere en
    tildes;
  - faltan dominicanismos frecuentes (guagua, chinola, mangú, motoconcho, yipeta…). Se arregla con una lista propia
    pequeña, revisada, que se suma al diccionario.
- Hunspell no revisa gramática: «haber/a ver», «echo/hecho» y «vaca/baca» pasan como correctas. Eso lo cubren los
  «avisos de confusión frecuente» de §9.7, opcionales y desactivados de serie.
- **Sin medir:** la memoria en el iPhone. 75 MB en Node: en el teléfono debería caber en un worker, pero es el dato que
  falta.
