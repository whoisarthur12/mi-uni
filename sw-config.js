// Configuración y lógica pura del service worker de la app (ADR-005). Script clásico: lo carga sw.js con
// importScripts() y las pruebas de Node con require(). Sin DOM ni Cache API aquí.
(function (root) {
  'use strict';

  // Subir SHELL_VERSION en cada publicación que cambie un archivo del shell (si no, los teléfonos
  // con la app instalada seguirían con la versión vieja hasta que se borre la caché).
  const SHELL_VERSION = 32;
  const PRECACHE_MODE = 'reload'; // salta la caché HTTP de Pages (max-age=600)

  const SHELL_FILES = [
    './', './index.html', './manifest.webmanifest', './sw-config.js',
    './css/ui.css', './js/theme-boot.js', './js/app.js',
    './js/core/router.js', './js/core/net-guard.js', './js/core/workers.js', './js/core/lockdown.js',
    './js/core/sw-client.js', './js/core/offline.js', './js/core/theme.js', './js/core/dom.js', './js/core/icons.js',
    './js/core/events.js', './js/core/events-modelo.js', './js/core/diag.js', './js/core/diag-modelo.js', './js/core/search.js', './js/core/version.js', './js/core/plantillas.js', './js/core/files.js', './js/core/backup.js', './js/core/fuentes.js', './js/core/fuentes-modelo.js', './js/core/almacen.js', './js/core/cifrado.js', './js/core/elegir-proyecto.js', './js/core/resultado.js', './js/core/svg-png.js', './js/core/traspaso.js', './js/core/horario-fijado.js', './js/core/db.js', './js/core/ajustes.js', './js/core/ajustes-modelo.js',
    './js/core/proyectos.js', './js/core/zip.js', './js/core/respaldo.js', './js/core/dialogo.js', './js/core/memoria.js', './js/core/memoria-modelo.js',
    './js/shell/shell.js', './js/shell/registry.js', './js/shell/ayuda.js',
    './js/shell/vistas/inicio.js', './js/shell/vistas/privacidad.js', './js/shell/vistas/creditos.js', './js/shell/creditos-datos.js', './js/shell/vistas/proyectos.js', './js/shell/vistas/ajustes.js', './js/shell/vistas/modulo.js', './js/shell/vistas/proyecto.js', './js/shell/vistas/diagnostico.js', './js/shell/vistas/papelera.js', './js/shell/vistas/cursos.js',
    './js/vendor/inter-4.001/inter-latin-wght-normal.woff2',
    './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  ];

  // files: código liviano del módulo (se precachea en install; luego stale-while-revalidate).
  // assets: archivos pesados; nada se guarda hasta que el usuario pulsa «Descargar para usar sin conexión».
  //         `manifest` lista tamaño y SHA-256 de cada uno; se guarda al final = descarga completa.
  const MODULES = {
    compresor: {
      version: 3, // 2: rasterizado con pdf.js y guarda nueva (bloque 13); 3: flujos conectados (bloque 28)
      // Código liviano del módulo y del motor PDF compartido (js/engines/pdf, INSTRUCTIONS 2.1).
      files: [
        'js/modules/compresor/index.js', 'js/modules/compresor/motor.js', 'js/modules/compresor/busqueda.js',
        'js/modules/compresor/escala.js', 'js/modules/compresor/gs-args.js', 'js/modules/compresor/gs-worker.js', 'js/modules/compresor/rasterizar.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js', 'js/engines/pdf/raster.js',
      ],
      assets: {
        manifest: 'js/modules/compresor/assets.json',
        files: [
          'js/vendor/ghostpdl-wasm-1.1.0/gs.js', 'js/vendor/ghostpdl-wasm-1.1.0/gs.wasm',
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    unir: {
      version: 7, // 2: partes/porTamano y abrir-ui.js (bloque 8); 3: el worker importa estampar.js (bloque 9); 4: op firmar (bloque 10); 5: formulario.js (bloque 11); 6: guarda nueva y op metadatos (bloque 13); 7: flujos conectados (bloque 28)
      files: [
        'js/modules/unir/index.js', 'js/modules/unir/modelo.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/pesos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      // Solo los motores PDF (sin Ghostscript): unos 2,3 MB.
      assets: {
        manifest: 'js/modules/unir/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    dividir: {
      version: 5, // 2: el worker importa estampar.js (bloque 9); 3: op firmar (bloque 10); 4: formulario.js (bloque 11); 5: guarda nueva y op metadatos (bloque 13)
      files: [
        'js/modules/dividir/index.js', 'js/modules/dividir/modelo.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      assets: {
        manifest: 'js/modules/dividir/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    numerar: {
      version: 4, // 2: comun.js usa core/resultado.js y el worker trae firmar (bloque 10); 3: formulario.js (bloque 11); 4: guarda nueva y op metadatos (bloque 13)
      files: [
        'js/modules/numerar/index.js', 'js/modules/estampar/comun.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      assets: {
        manifest: 'js/modules/numerar/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    marca: {
      version: 4, // 2: comun.js usa core/resultado.js y el worker trae firmar (bloque 10); 3: formulario.js (bloque 11); 4: guarda nueva y op metadatos (bloque 13)
      files: [
        'js/modules/marca/index.js', 'js/modules/estampar/comun.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      assets: {
        manifest: 'js/modules/marca/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    firmar: {
      version: 3, // 2: el worker importa formulario.js (bloque 11); 3: guarda nueva y op metadatos (bloque 13)
      files: [
        'js/modules/firmar/index.js', 'js/modules/firmar/firmas.js', 'js/modules/firmar/trazo.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      assets: {
        manifest: 'js/modules/firmar/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    formulario: {
      version: 2, // 2: guarda nueva y op metadatos (bloque 13)
      files: [
        'js/modules/formulario/index.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      assets: {
        manifest: 'js/modules/formulario/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    metadatos: {
      version: 1,
      files: [
        'js/modules/metadatos/index.js',
        'js/engines/pdf/motores.js', 'js/engines/pdf/pdf-open.js', 'js/engines/pdf/output-guard.js', 'js/engines/pdf/pesos.js',
        'js/engines/pdf/editor.js', 'js/engines/pdf/editor-worker.js', 'js/engines/pdf/metadatos.js', 'js/engines/pdf/abrir-ui.js', 'js/engines/pdf/estampar.js', 'js/engines/pdf/formulario.js',
      ],
      assets: {
        manifest: 'js/modules/metadatos/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    portadas: {
      version: 2,
      files: [
        'js/modules/portadas/index.js',
        'js/engines/portada/modelo.js', 'js/engines/portada/docx.js', 'js/engines/pdf/portada.js', 'js/engines/pdf/motores.js',
      ],
      assets: {
        manifest: 'js/modules/portadas/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    citas: {
      version: 4, // 4: renglones.js aparte (bloque 20)
      files: [
        'js/modules/citas/index.js', 'js/modules/citas/lookup.js',
        'js/engines/citas/cite.js', 'js/engines/citas/cite-worker.js', 'js/engines/citas/motor.js', 'js/engines/citas/estilos.js',
        'js/engines/citas/formatos.js', 'js/engines/citas/docx.js', 'js/engines/pdf/bibliografia.js', 'js/engines/pdf/renglones.js', 'js/engines/pdf/motores.js',
      ],
      assets: {
        manifest: 'js/modules/citas/assets.json',
        files: [
          'js/vendor/citeproc-2.4.63/citeproc.mjs',
          'js/vendor/csl/apa-es.csl', 'js/vendor/csl/apa.csl', 'js/vendor/csl/apa6-es.csl', 'js/vendor/csl/ieee.csl',
          'js/vendor/csl/modern-language-association.csl', 'js/vendor/csl/chicago-author-date.csl', 'js/vendor/csl/harvard-cite-them-right.csl',
          'js/vendor/csl/nlm-citation-sequence.csl', 'js/vendor/csl/locales-es-ES.xml', 'js/vendor/csl/locales-en-US.xml',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    horarios: {
      version: 3, // 3: publica el contrato horario-fijado (Fase 8)
      files: [
        'js/modules/horarios/index.js',
        'js/engines/horario/modelo.js', 'js/engines/horario/generar.js', 'js/engines/horario/generar-worker.js', 'js/engines/horario/ics.js', 'js/engines/horario/maqueta.js',
        'js/engines/pdf/horario.js', 'js/engines/pdf/motores.js',
      ],
      // pdf-lib para el PDF del horario (unos 0,6 MB). El PNG y el .ics no necesitan nada más.
      assets: { manifest: 'js/modules/horarios/assets.json', files: ['js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'] },
    },
    office: {
      version: 2, // 2: suelta Typst compilado al salir (Fase 8)
      files: [
        'js/modules/office/index.js', 'js/modules/office/motor.js',
        'js/engines/office/xml.js', 'js/engines/office/docx.js', 'js/engines/office/xlsx.js', 'js/engines/office/pptx.js', 'js/engines/office/typst.js',
        'js/engines/office/fuentes.js', 'js/engines/office/office-worker.js', 'js/engines/pdf/motores.js',
      ],
      // Typst (ADR-023): 28,3 MB / 10,8 MB gzip, y las fuentes libres de Office (8,2 MB / 4,3 MB gzip). pdf.js para la
      // vista previa. La fuente de emojis (10,8 MB) NO va aquí: se descarga solo si un documento tiene emojis.
      assets: {
        manifest: 'js/modules/office/assets.json',
        files: [
          'js/vendor/typst.ts-0.7.0/compiler.mjs', 'js/vendor/typst.ts-0.7.0/init.mjs', 'js/vendor/typst.ts-0.7.0/internal.types.mjs', 'js/vendor/typst.ts-0.7.0/options.init.mjs', 'js/vendor/typst.ts-0.7.0/wasm.mjs', 'js/vendor/typst.ts-0.7.0/LICENSE',
          'js/vendor/typst-ts-web-compiler-0.7.0/typst_ts_web_compiler.mjs', 'js/vendor/typst-ts-web-compiler-0.7.0/typst_ts_web_compiler_bg.wasm', 'js/vendor/typst-ts-web-compiler-0.7.0/LICENSE',
          ...['Serif', 'Sans', 'Mono'].flatMap((f) => ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) => `js/vendor/fuentes-office-ubuntu24.04/Liberation${f}-${s}.ttf`)),
          ...['Carlito', 'Caladea'].flatMap((f) => ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) => `js/vendor/fuentes-office-ubuntu24.04/${f}-${s}.ttf`)),
          ...['Regular', 'Bold', 'Italic'].map((s) => `js/vendor/fuentes-office-ubuntu24.04/EBGaramond12-${s}.otf`),
          ...['liberation', 'crosextra-carlito', 'crosextra-caladea', 'ebgaramond', 'noto-color-emoji'].map((p) => `js/vendor/fuentes-office-ubuntu24.04/COPYRIGHT-${p}.txt`),
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
        ],
      },
    },
    presentaciones: {
      version: 1,
      files: [
        'js/modules/presentaciones/index.js', 'js/engines/presentaciones/markdown.js', 'js/engines/presentaciones/maquetar.js', 'js/engines/presentaciones/resaltado.js',
        'js/engines/presentaciones/html.js', 'js/engines/pdf/presentacion.js', 'js/engines/pdf/motores.js', 'js/engines/comun/helvetica.js', 'js/engines/diagramas/dibujo.js',
        'js/engines/ecuaciones/cliente.js', 'js/engines/ecuaciones/ecuaciones-worker.js', 'js/engines/ecuaciones/render.js',
      ],
      // pdf-lib para el PDF y MathJax para las fórmulas (ADR-021/022).
      assets: { manifest: 'js/modules/presentaciones/assets.json', files: ['js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js', ...['startup.js', 'core.js', 'liteDOM.js', 'tex-full.js', 'svg.js', 'svg-fuente-tex.js', 'LICENSE'].map((f) => `js/vendor/mathjax-3.2.2/${f}`)] },
    },
    ecuaciones: {
      version: 1,
      files: ['js/modules/ecuaciones/index.js', 'js/engines/ecuaciones/cliente.js', 'js/engines/ecuaciones/ecuaciones-worker.js', 'js/engines/ecuaciones/render.js', 'js/engines/ecuaciones/plantillas.js'],
      // MathJax 3.2.2 (ADR-021): 1,89 MB, 622 KB gzip; solo si se usa la herramienta.
      assets: { manifest: 'js/modules/ecuaciones/assets.json', files: ['startup.js', 'core.js', 'liteDOM.js', 'tex-full.js', 'svg.js', 'svg-fuente-tex.js', 'LICENSE'].map((f) => `js/vendor/mathjax-3.2.2/${f}`) },
    },
    diagramas: {
      version: 2,
      files: [
        'js/modules/diagramas/index.js', 'js/engines/diagramas/index.js', 'js/engines/diagramas/dibujo.js', 'js/engines/diagramas/flujo.js',
        'js/engines/diagramas/mapa.js', 'js/engines/diagramas/linea.js', 'js/engines/comun/helvetica.js', 'js/engines/pdf/diagrama.js', 'js/engines/pdf/motores.js',
      ],
      // pdf-lib solo para el PDF; el SVG y el PNG no necesitan nada.
      assets: { manifest: 'js/modules/diagramas/assets.json', files: ['js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'] },
    },
    graficos: {
      version: 3,
      files: ['js/modules/graficos/index.js', 'js/engines/graficos/datos.js', 'js/engines/graficos/svg.js'],
      // Sin dependencias: el SVG se escribe a mano y el PNG sale de dibujarlo en un canvas.
      assets: { manifest: 'js/modules/graficos/assets.json', files: [] },
    },
    plantillas: {
      version: 2, // 2: lee el horario fijado por el contrato, no el almacén de Horarios (Fase 8)
      files: [
        'js/modules/plantillas/index.js', 'js/engines/plantillas/catalogo.js', 'js/engines/pdf/plantillas.js', 'js/engines/pdf/motores.js',
        // El horario en blanco puede traer el horario fijado: lee los datos con el modelo de Horarios.
        'js/engines/horario/modelo.js', 'js/engines/horario/generar.js',
      ],
      assets: { manifest: 'js/modules/plantillas/assets.json', files: ['js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'] },
    },
    corrector: {
      version: 1,
      files: [
        'js/modules/corrector/index.js',
        'js/engines/text/texto.js', 'js/engines/text/extraer.js', 'js/engines/text/ortografia.js', 'js/engines/text/ortografia-worker.js',
        'js/engines/pdf/texto.js', 'js/engines/pdf/motores.js',
      ],
      // nspell y el diccionario es_DO (ADR-018, unos 0,9 MB) y pdf.js para leer PDF (unos 2,2 MB).
      assets: {
        manifest: 'js/modules/corrector/assets.json',
        files: [
          'js/vendor/nspell-2.1.5/nspell.mjs', 'js/vendor/rla-es-2.9-es_DO/es_DO.aff', 'js/vendor/rla-es-2.9-es_DO/es_DO.dic',
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
        ],
      },
    },
    comparador: {
      version: 1,
      files: [
        'js/modules/comparador/index.js',
        'js/engines/text/texto.js', 'js/engines/text/extraer.js', 'js/engines/text/diff.js', 'js/engines/text/informe.js', 'js/engines/text/comparar-worker.js',
        'js/engines/pdf/texto.js', 'js/engines/pdf/motores.js', 'js/engines/pdf/informe-comparacion.js', 'js/engines/pdf/renglones.js',
      ],
      // pdf.js para leer PDF (unos 2,2 MB) y pdf-lib para el informe PDF (unos 0,6 MB).
      assets: {
        manifest: 'js/modules/comparador/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
          'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js',
        ],
      },
    },
    contador: {
      version: 1,
      files: [
        'js/modules/contador/index.js',
        'js/engines/text/texto.js', 'js/engines/text/analisis.js', 'js/engines/text/extraer.js', 'js/engines/text/analizar-worker.js',
        'js/engines/pdf/texto.js', 'js/engines/pdf/motores.js',
      ],
      assets: {
        manifest: 'js/modules/contador/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
        ],
      },
    },
    escaner: {
      version: 1,
      files: [
        'js/modules/escaner/index.js',
        'js/engines/escaner/vision.js', 'js/engines/escaner/escaner-worker.js', 'js/engines/pdf/motores.js', 'js/engines/pdf/output-guard.js',
      ],
      // Solo pdf-lib (unos 0,6 MB): la detección y el enderezado son JS propio (ADR-016), sin OpenCV.
      assets: {
        manifest: 'js/modules/escaner/assets.json',
        files: ['js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'],
      },
    },
    'imagenes-pdf': {
      version: 2, // 2: guarda nueva (bloque 13)
      files: [
        'js/modules/imagenes-pdf/index.js',
        'js/engines/pdf/imagenes.js', 'js/engines/pdf/imagenes-worker.js', 'js/engines/pdf/motores.js', 'js/engines/pdf/output-guard.js',
      ],
      // Solo pdf-lib (unos 0,6 MB): las imágenes se leen con el navegador.
      assets: {
        manifest: 'js/modules/imagenes-pdf/assets.json',
        files: ['js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'],
      },
    },
    'pdf-imagenes': {
      version: 1,
      files: ['js/modules/pdf-imagenes/index.js', 'js/engines/pdf/raster.js', 'js/engines/pdf/motores.js'],
      // Solo pdf.js (unos 2,2 MB).
      assets: {
        manifest: 'js/modules/pdf-imagenes/assets.json',
        files: [
          'js/vendor/pdfjs-6.5.438/pdf.min.mjs', 'js/vendor/pdfjs-6.5.438/pdf.worker.min.mjs',
          'js/vendor/pdfjs-6.5.438/wasm/jbig2.wasm', 'js/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm', 'js/vendor/pdfjs-6.5.438/wasm/qcms_bg.wasm',
        ],
      },
    },
  };

  const shellCache = () => `shell-v${SHELL_VERSION}`;
  const modCache = (id) => `mod-${id}-v${MODULES[id].version}`;
  const assetsCache = (id) => `assets-${id}-v${MODULES[id].version}`;
  const parseName = (name) => {
    let m = /^shell-v(\d+)$/.exec(name);
    if (m) return { kind: 'shell', version: +m[1] };
    m = /^(mod|assets)-([a-z0-9-]+)-v(\d+)$/.exec(name);
    if (m) return { kind: m[1], id: m[2], version: +m[3] };
    return null;
  };

  /** Qué cachés borrar (ver ADR-005). `complete`: cachés de assets con la descarga terminada y verificada. */
  function planCleanup(names, complete) {
    const done = new Set(complete || []);
    return names.filter((name) => {
      const p = parseName(name);
      if (!p) return false;
      if (p.kind === 'shell') return p.version !== SHELL_VERSION;
      const mod = MODULES[p.id];
      if (!mod) return true;
      if (p.version === mod.version) return false;
      if (p.kind === 'mod') return true;
      return done.has(assetsCache(p.id));
    });
  }

  /**
   * Clasifica una URL absoluta respecto al scope.
   * Solo la raíz y index.html son el shell: el resto de páginas del sitio (spikes, diseño, pruebas) pasan de largo.
   */
  function classify(url, scope) {
    if (!url.startsWith(scope)) return { kind: 'other' };
    const rel = url.slice(scope.length).split(/[?#]/)[0];
    if (rel === '' || SHELL_FILES.includes('./' + rel)) return { kind: 'shell', key: rel === '' ? './' : './' + rel };
    for (const [id, m] of Object.entries(MODULES)) {
      if ((m.files || []).includes(rel)) return { kind: 'light', id };
      if (m.assets && (m.assets.files.includes(rel) || m.assets.manifest === rel)) return { kind: 'heavy', id };
    }
    return { kind: 'other' };
  }

  /** ¿Esta navegación abre la app? (solo la raíz del scope o index.html) */
  const isAppNavigation = (url, scope) => {
    if (!url.startsWith(scope)) return false;
    const rel = url.slice(scope.length).split(/[?#]/)[0];
    return rel === '' || rel === 'index.html';
  };

  const lightPrecache = () => Object.entries(MODULES).map(([id, m]) => [modCache(id), (m.files || []).map((f) => './' + f)]);

  const api = { SHELL_VERSION, PRECACHE_MODE, SHELL_FILES, MODULES, shellCache, modCache, assetsCache, parseName, planCleanup, classify, isAppNavigation, lightPrecache };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MiUniSW = api;
})(typeof self !== 'undefined' ? self : globalThis);
