# Datos del PDF (metadatos) — Caja PDF, bloque 13

Herramienta 9 de la Caja PDF (CONTEXT §9.3: «Metadatos: ver, editar, limpiar»). Sin dependencias nuevas: usa el worker
editor de la Caja PDF (`engines/pdf/editor-worker.js`) y @cantoo/pdf-lib.

## Para qué sirve
Un PDF lleva datos que el estudiante no ve y que el profesor sí puede ver en «Propiedades»:
- un **autor** con el nombre de la cuenta del ordenador («PC-JUAN\Usuario») o el de quien hizo la plantilla;
- un **título** como «Documento1»;
- el programa, las fechas de creación y de cambio;
- datos **XMP** (a menudo repiten lo mismo) y datos privados de programas (`/PieceInfo`, p. ej. la ruta del archivo de Word).

## Qué hace
1. **Ver.** «Lo que dice ahora» lista título, autor, asunto, palabras clave, programa, productor y fechas (en
   America/Santo_Domingo), otras claves raras, si hay XMP y si hay datos privados.
2. **Editar.** Título, autor, asunto y palabras clave. Un campo vacío **se quita**. «Usar mi nombre del perfil» pone el
   nombre de Ajustes › Mi perfil; si no hay, lo explica.
3. **Limpiar** (marcado por defecto): «Quitar también los datos ocultos». Quita todas las demás claves de Info y todos los
   `/Metadata` (XMP), `/PieceInfo` y `/LastModified` del documento (catálogo, páginas, imágenes, fuentes…). Si Info queda
   vacío, se quita entero.
4. **Resultado.** Mismo nombre de archivo, «Así quedó» con lo que de verdad tiene el PDF nuevo (el worker lo vuelve a leer)
   y cuántos datos ocultos se quitaron.

## Detalles
- El PDF se copia con `save`/`load` y `updateMetadata: false`: pdf-lib **no** pone su productor ni fechas nuevas.
- Pasa por la guarda de salida (ADR-010): mismas páginas, sin páginas en blanco nuevas.
- Un PDF con restricciones (cifrado por el propietario) se abre como en las otras herramientas y se avisa de que las
  restricciones no se conservan.
- Lo que esta herramienta **no** toca: el texto de las páginas, los datos EXIF dentro de las fotos incrustadas (para fotos
  nuevas ya los quita «Imágenes a PDF»), los comentarios y los nombres de los campos de formulario.

## Pruebas
- `tests/core/metadatos.test.mjs`: fechas PDF; lectura de Info, claves raras, XMP y PieceInfo; editar sin limpiar; limpiar (solo queda lo escrito, el contenido sigue). Lo comprueba pypdf.
- `tests/ui/bloque13.e2e.cjs` (Chromium, Firefox, WebKit): el PDF descargado lo lee pypdf: solo quedan las claves escritas,
  sin XMP ni datos privados; sin limpiar se conservan programa, fechas y XMP; funciona sin conexión.
