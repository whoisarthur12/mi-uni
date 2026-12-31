# ADR-018: Corrector con nspell y el diccionario es_DO de RLA-ES

- **Estado:** **aceptada por el dueño** (31-dic-2026), opción A. Vendorizado en el bloque 21; VERSIONS.md y LICENSES.md al día.
- **Contexto:** CONTEXT §9.7 prevé `nspell` en un worker con un diccionario Hunspell en español. El spike S4
  ([`spikes/s4-corrector/`](../../spikes/s4-corrector/README.md)) lo midió con la CSP de la app.

## Qué se añadiría (matriz de admisión, INSTRUCTIONS §13)
| Pieza | Versión | Licencia | Peso | Red |
|---|---|---|---|---|
| nspell | 2.1.5 | MIT | 29 KB empaquetado como módulo ES (con is-buffer 2.0.5, MIT) | ninguna |
| Diccionario **es_DO** (RLA-ES, LibreOffice/dictionaries commit `79195b0`) | 2.9 | GPL-3.0+ **o** LGPL-3.0+ **o** MPL-1.1+ (a elegir): se usa bajo **GPL-3.0+**, compatible con AGPL-3.0 | 862 KB (unos 230 KB con gzip) | solo al descargar el módulo; después, sin conexión |

- Se vendoriza una vez y se fija en VERSIONS.md, como el WASM de Ghostscript (ADR-002). En LICENSES.md va el enlace al
  commit exacto.
- La conversión de nspell a módulo ES se hace con un script del repo, que es reproducible. No hay build en la app.
- Se carga solo al abrir el Corrector, nunca al arrancar.

## Opciones
| Opción | Pros | Contras |
|---|---|---|
| **A. nspell + es_DO 2.9 de LibreOffice (recomendada)** | variante dominicana, la más nueva (reconoce más palabras, como «pingüino»); medido en los 3 motores | 75 MB de memoria en Node |
| B. nspell + `dictionary-es-do` 2.0.0 de npm (RLA-ES 2.8) | 51 MB; paquete de npm con versión | más viejo; le faltan palabras |
| C. Sin corrector ortográfico (solo los avisos de confusión) | cero dependencias | no cumple §9.7 |

## Plan si se acepta A (bloque 21)
- `engines/text/ortografia.js` en un worker:
  - se carga una vez por sesión;
  - revisa por trozos y devuelve palabras con posición y sugerencias;
  - reordena las sugerencias: primero las que solo cambian tildes, luego por distancia.
- Lista propia de **dominicanismos** frecuentes (guagua, chinola, mangú, motoconcho, yipeta…), revisada, que se suma
  al diccionario.
- **Diccionario personal** del usuario (añadir, quitar, exportar) en IndexedDB.
- Pantalla:
  - el texto con las palabras dudosas marcadas en una capa sobre el área de texto;
  - recorrer las dudas una a una (sugerencias, «Ignorar», «Añadir al diccionario»);
  - abrir .txt, .md, .docx o .pdf, o tomarlo de un proyecto, y copiar o guardar el texto corregido;
  - **aviso visible de que no revisa gramática**;
  - avisos de confusión frecuente (haber/a ver, echo/hecho…), opcionales y desactivados de serie.
- Falta medir la memoria en el iPhone 14 Pro Max (lo hace el dueño).
