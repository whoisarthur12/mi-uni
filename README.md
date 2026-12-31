# Mi Uni

Suite PWA gratuita, estática y 100 % local de herramientas universitarias (PDF, portadas, bibliografías, texto…). Ningún archivo sale del dispositivo.

- Qué se construye y por qué: [`CONTEXT.md`](CONTEXT.md)
- Cómo se trabaja (fases, reglas, aceptación): [`INSTRUCTIONS.md`](INSTRUCTIONS.md)
- Decisiones: [`docs/decisions/`](docs/decisions/)
- Pruebas de viabilidad (Fase 0): [`spikes/`](spikes/)

Estado: **Fase 1 mínima** (ADR-011). App: `https://whoisarthur12.github.io/mi-uni/` · Páginas de prueba de la Fase 0: `…/mi-uni/pruebas/` · Maqueta de diseño: `…/mi-uni/diseno/`.

## Estructura de la app
| Ruta | Qué es |
|---|---|
| `index.html`, `manifest.webmanifest`, `icons/` | Shell instalable (PWA). CSP por `<meta>` (ADR-004) |
| `sw.js`, `sw-config.js` | Service worker: shell en caché versionada, módulos livianos y descarga explícita de los pesados (ADR-005) |
| `css/ui.css` | ui-kit: tokens y componentes de la maqueta aprobada (ADR-013) |
| `js/app.js`, `js/shell/` | Router por hash, cabecera, pestañas, vistas y catálogo de herramientas |
| `js/core/` | Núcleo: `router`, `net-guard` (única salida de red: solo el propio sitio), `workers` (única fábrica de workers: `blob:` + `lockdown`), `offline`, `sw-client`, `theme`, `db` (IndexedDB versionada), `ajustes` (perfil), `proyectos` + `zip` + `respaldo` (ADR-006), `dialogo`, `events` (bus con catálogo), `diag` (diagnóstico local opt-in), `search` (buscador global) — ADR-014; `plantillas`, `files`, `backup`, `cifrado`, `almacen` — ADR-015 |
| `js/engines/pdf/` | Motor PDF compartido (ADR-010): único punto que importa pdf.js y @cantoo/pdf-lib; apertura con permiso, guardas, pesos por página |
| `js/modules/<id>/` | Herramientas; se cargan con `import()` al abrirlas. **Compresor:** `js/modules/compresor/` ([`docs/compresor.md`](docs/compresor.md)); **Unir y ordenar:** `js/modules/unir/` ([`docs/unir.md`](docs/unir.md)); **Dividir:** `js/modules/dividir/` ([`docs/dividir.md`](docs/dividir.md)); **Numerar** y **Marca de agua:** `js/modules/numerar/`, `js/modules/marca/` ([`docs/estampar.md`](docs/estampar.md)); **Firmar:** `js/modules/firmar/` ([`docs/firmar.md`](docs/firmar.md)); **Formulario:** `js/modules/formulario/` ([`docs/formulario.md`](docs/formulario.md)); **Imágenes ↔ PDF:** `js/modules/imagenes-pdf/`, `js/modules/pdf-imagenes/` ([`docs/imagenes.md`](docs/imagenes.md)); **Datos del PDF:** `js/modules/metadatos/` ([`docs/metadatos.md`](docs/metadatos.md)); **Contador de palabras:** `js/modules/contador/` y el motor de texto `js/engines/text/` ([`docs/contador.md`](docs/contador.md)); **Portadas:** `js/modules/portadas/` y `js/engines/portada/` ([`docs/portadas.md`](docs/portadas.md)); **Citas y bibliografía:** `js/modules/citas/` y `js/engines/citas/` ([`docs/citas.md`](docs/citas.md)); **Escáner:** `js/modules/escaner/` y `js/engines/escaner/` ([`docs/escaner.md`](docs/escaner.md), sin OpenCV por ADR-016); **Comparador:** `js/modules/comparador/` y `js/engines/text/diff.js` ([`docs/comparador.md`](docs/comparador.md), diff propio por ADR-017, pendiente) |
| `js/vendor/` | Dependencias fijadas (versiones en `js/vendor/VERSIONS.md`) |

## Pruebas
```bash
for t in tests/core/*.test.* tests/policy/*.test.mjs tests/compresor/*.test.mjs; do node --test "$t"; done
```
```bash
node spikes/s10-plataforma/runner/pages-server.cjs
```
```bash
node tests/ui/shell.e2e.cjs
```
```bash
node tests/ui/ajustes.e2e.cjs
```
```bash
node tests/ui/proyectos.e2e.cjs chromium,firefox,webkit --grande
```
```bash
FX_S12=/tmp/s12fx FX_S1=/tmp/s1fx node tests/ui/compresor.e2e.cjs
```
(PDFs sintéticos: `python3 -I spikes/s12-pdf/gen_fixtures.py /tmp/s12fx` y `python3 -I spikes/s1-ghostscript/gen_fixtures.py /tmp/s1fx`. Nunca PDFs del usuario.)

## Eventos, diagnóstico y buscador ([ADR-014](docs/decisions/ADR-014-eventos-diagnostico-buscador.md))
- **Eventos** (`js/core/events.js`): solo los nombres del catálogo de CONTEXT §8.7. El payload lleva identificadores y cifras; si no cumple, no se publica. Cada módulo recibe `ctx.events`, que se cierra solo al desmontarlo.
- **Diagnóstico local** (`js/core/diag.js`): opt-in, en IndexedDB, últimos 500 registros, sin texto libre ni red. Se consulta en **Ajustes → Diagnóstico**, con «Copiar reporte» y «Borrar».
- **Buscador** (`js/core/search.js`): en Inicio, busca herramientas, proyectos y archivos guardados, sin importar tildes. Entiende sinónimos y tolera un error de tecleo.
```bash
node tests/ui/bloque5.e2e.cjs
```
```bash
node tools/auditar.cjs tests/ui/app.auditoria.cjs
```
## Cursos, papelera, archivos y copias ([ADR-015](docs/decisions/ADR-015-cursos-papelera-copias.md))
- **Cursos** en *Ajustes → Cursos* (se archivan al terminar el semestre). **Plantillas** al crear un proyecto: sugieren herramientas.
- **Papelera** (`#/proyectos/papelera`): quitar un archivo o un proyecto no borra nada hasta vaciarla.
- **`js/core/files.js`**: elegir o soltar archivos, «Guardar en…» (donde el navegador lo permite) y compartir con la hoja del sistema.
- **Copia completa** (`js/core/backup.js`): *Ajustes → Copia de todo*; un ZIP con perfil, cursos y todos los proyectos, o un `.miuni` cifrado con contraseña (`js/core/cifrado.js`).
- **Ajustes → Almacenamiento y Red**: lo que ocupa cada cosa y a dónde se conecta la app (solo a su sitio).
- Publicar en Pages: [`docs/despliegue.md`](docs/despliegue.md) (documentado, no configurado).
```bash
FX_S12=/tmp/s12fx node tests/ui/bloque6.e2e.cjs
```
## Unir y ordenar PDF ([`docs/unir.md`](docs/unir.md))
Primera herramienta de la Caja PDF: juntar PDF, ordenar arrastrando, girar, duplicar, quitar y extraer páginas. El PDF se arma en un worker (`js/engines/pdf/editor-worker.js`) y pasa la guarda de salida antes de entregarse.
```bash
LANG=C.UTF-8 FX_S12=/tmp/s12fx node tests/ui/bloque7.e2e.cjs
```
(`LANG=C.UTF-8`: en Linux, sin él, Chromium descarga «download» en vez de un nombre con tildes.)

## Dividir PDF ([`docs/dividir.md`](docs/dividir.md))
Por rangos («1-3, 5, 8-»), cada N páginas o por tamaño máximo (cada parte se mide de verdad). Cada parte pasa la guarda de salida; se descargan sueltas o en ZIP, se comparten o se guardan en un proyecto.
```bash
LANG=C.UTF-8 FX_S12=/tmp/s12fx node tests/ui/bloque8.e2e.cjs
```

## Numerar páginas y Marca de agua ([`docs/estampar.md`](docs/estampar.md))
«Página X de Y» en 6 posiciones, sin número en la portada; marca de agua de texto o imagen, con opacidad, giro y mosaico. La vista previa es real: una página estampada y pintada con pdf.js. Respeta las páginas giradas y la CropBox.
```bash
LANG=C.UTF-8 FX_S12=/tmp/s12fx node tests/ui/bloque9.e2e.cjs
```

## Firmar PDF ([`docs/firmar.md`](docs/firmar.md))
Dibuja la firma con el dedo o sube una imagen, guárdala en el teléfono y colócala arrastrándola (o con el teclado) en una o varias páginas. Es una firma visible, no un certificado digital.
```bash
LANG=C.UTF-8 node tests/ui/bloque10.e2e.cjs
```

## Rellenar formulario ([`docs/formulario.md`](docs/formulario.md))
Llena los campos de un PDF (texto, casillas, opciones, listas) y, si quieres, aplánalo para que ya no se pueda editar. Avisa si el formulario es XFA o si el PDF no tiene campos.
```bash
LANG=C.UTF-8 node tests/ui/bloque11.e2e.cjs
```

## Imágenes ↔ PDF ([`docs/imagenes.md`](docs/imagenes.md))
Junta fotos o capturas en un PDF (sin recomprimir los JPG y quitando el GPS de las fotos) o saca las páginas de un PDF como JPG o PNG a 72, 150 o 300 DPI.
```bash
LANG=C.UTF-8 node tests/ui/bloque12.e2e.cjs
```

Tras cambiar un archivo pesado de un módulo: `node tools/gen-assets.mjs`. Tras cambiar un archivo del shell: subir `SHELL_VERSION` en `sw-config.js` y en `js/core/version.js` (una prueba exige que coincidan).

Licencia: [AGPL-3.0](LICENSE). Licencias de terceros: [`LICENSES.md`](LICENSES.md).

## Datos del PDF ([`docs/metadatos.md`](docs/metadatos.md))
Mira y cambia el título, el autor, el asunto y las palabras clave de un PDF, y quita los datos ocultos (programa, fechas, XMP, datos privados) antes de entregarlo.

## Contador de palabras ([`docs/contador.md`](docs/contador.md))
Palabras (como Word), caracteres, oraciones, párrafos, páginas aproximadas, tiempo de lectura y de exposición, legibilidad (INFLESZ y Fernández-Huerta, con sus fuentes), palabras repetidas, oraciones largas y muletillas. Lee .txt, .md, .docx y .pdf; aguanta 100.000 palabras sin congelarse.

## Portadas ([`docs/portadas.md`](docs/portadas.md))
APA 7 (portada de estudiante), universitaria, sobria y con logo. Se llenan solas con tu perfil y tu materia; exportan a PDF vectorial y a .docx editable; puedes guardar tus propias plantillas.

## Citas y bibliografía ([`docs/citas.md`](docs/citas.md))
Tu biblioteca de fuentes en el teléfono, con bibliografía y citas en APA 7 (español por defecto, también en inglés), APA 6, IEEE, MLA, Chicago, Harvard y Vancouver. Añade fuentes buscando un DOI o un ISBN (solo se envía ese número), escribiéndolas a mano o importando BibTeX, RIS o CSL JSON. Copia con cursivas o descarga en Word, Markdown o texto; funciona sin conexión salvo la búsqueda.

## Privacidad, créditos y estado del MVP
- Dentro de la app: **Privacidad** (`#/privacidad`), **Créditos y licencias** (`#/creditos`, generados desde [`js/vendor/VERSIONS.md`](js/vendor/VERSIONS.md) con `node tools/gen-creditos.mjs`) y enlace al código fuente (AGPL-3.0).
- Ajustes es un panel de secciones (`#/ajustes/perfil`, `formato`, `apariencia`, `copias`, `almacenamiento`, `red`, `app`; Cursos y Diagnóstico tienen su pantalla).
- Las búsquedas DOI/ISBN se pueden apagar en Ajustes › Red y privacidad.
- Estado del hito MVP: [`docs/hito-mvp.md`](docs/hito-mvp.md).
