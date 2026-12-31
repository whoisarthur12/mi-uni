# ADR-023: Office → PDF con pandoc.wasm + Typst como motor liviano; LibreOffice WASM aplazado

- **Estado:** **aceptada por el dueño** (31-dic-2026):
  - **A, aprobada:** la descarga opcional de ~28 MB (pandoc.wasm + Typst) y las fuentes Liberation (OFL), Carlito (OFL)
    y Caladea (Apache-2.0).
  - **El .pptx va por el motor de Presentaciones:** aprobado.
  - **C, LibreOffice WASM:** aplazado. Se reabre si los documentos reales salen mal con el motor liviano.
  - **Licencia de pandoc** (GPL-2.0-or-later, compatible con AGPL-3.0): aprobada. Se anota en `LICENSES.md` al
    vendorizarla.
  - **B, los 15 documentos reales:** pendientes de que el dueño los envíe.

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

## Lo que necesito del dueño
- **A:** visto bueno a la descarga opcional de ~28 MB (pandoc + Typst) y a las fuentes de licencia OFL/Apache.
- **B:** los 15 documentos reales en `tests/real/office/`. Nunca van al repo: `tests/real/` está en `.gitignore`.
- **C:** confirmar que LibreOffice WASM se aplaza, o bien que se estudie el aislamiento COOP/COEP.
