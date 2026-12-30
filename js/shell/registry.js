// Catálogo de herramientas. `cargar` usa import() dinámico: el código de un módulo solo se baja al abrirlo.
// `offline`: el módulo tiene archivos pesados que se descargan aparte (sw-config.js → MODULES).
// `claves` y `categoria` alimentan el buscador (core/search.js); los sinónimos generales están allí.
export const HERRAMIENTAS = [
  { id: 'compresor', nombre: 'Comprimir PDF', desc: 'Para que quepa en el correo o la plataforma.', icono: 'comprimir',
    categoria: 'PDF', claves: ['reducir', 'peso', 'tamaño', 'MB', 'correo', 'plataforma', 'subir', 'entregar'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/compresor/index.js') },
  { id: 'unir', nombre: 'Unir y ordenar PDF', desc: 'Junta archivos y cambia el orden de las páginas.', icono: 'unir', categoria: 'PDF', claves: ['juntar', 'combinar', 'ordenar', 'páginas', 'girar', 'rotar', 'quitar páginas', 'extraer', 'duplicar'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/unir/index.js') },
  { id: 'dividir', nombre: 'Dividir PDF', desc: 'En partes por páginas o por tamaño para enviarlas.', icono: 'dividir', categoria: 'PDF',
    claves: ['partir', 'separar', 'extraer', 'rangos', 'partes', 'tamaño', 'MB', 'correo', 'enviar'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/dividir/index.js') },
  { id: 'numerar', nombre: 'Numerar páginas', desc: 'Pon «Página 1 de 10» donde quieras, sin número en la portada.', icono: 'numerar', categoria: 'PDF',
    claves: ['números', 'numeración', 'paginar', 'página x de y', 'portada', 'pie de página', 'encabezado'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/numerar/index.js') },
  { id: 'marca', nombre: 'Marca de agua', desc: 'Un texto o un logo encima de cada página.', icono: 'marca', categoria: 'PDF',
    claves: ['marca de agua', 'borrador', 'confidencial', 'sello', 'logo', 'watermark', 'opacidad'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/marca/index.js') },
  { id: 'firmar', nombre: 'Firmar PDF', desc: 'Dibuja tu firma con el dedo y colócala en la página.', icono: 'firmar', categoria: 'PDF',
    claves: ['firma', 'firmar', 'rubrica', 'rúbrica', 'autógrafa', 'dedo', 'sello', 'iniciales'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/firmar/index.js') },
  { id: 'formulario', nombre: 'Rellenar formulario', desc: 'Llena los campos de un PDF y, si quieres, déjalo fijo.', icono: 'formulario', categoria: 'PDF',
    claves: ['formulario', 'rellenar', 'llenar', 'campos', 'solicitud', 'planilla', 'aplanar', 'acroform', 'inscripción'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/formulario/index.js') },
  { id: 'imagenes-pdf', nombre: 'Imágenes a PDF', desc: 'Junta fotos o capturas en un PDF, una por página.', icono: 'imagen', categoria: 'PDF',
    claves: ['imagen', 'imágenes', 'foto', 'fotos', 'jpg', 'jpeg', 'png', 'captura', 'convertir', 'juntar', 'pasar a pdf'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/imagenes-pdf/index.js') },
  { id: 'pdf-imagenes', nombre: 'PDF a imágenes', desc: 'Saca cada página como JPG o PNG, a la resolución que elijas.', icono: 'pdfimagen', categoria: 'PDF',
    claves: ['imagen', 'imágenes', 'jpg', 'png', 'exportar', 'convertir', 'dpi', 'páginas', 'captura', 'zip'], estado: 'disponible', offline: true,
    cargar: () => import('../modules/pdf-imagenes/index.js') },
  { id: 'citas', nombre: 'Citas y bibliografía', desc: 'APA 7 a partir de un DOI o un ISBN.', icono: 'citas', categoria: 'Escritura', claves: ['referencias', 'APA', 'fuentes', 'DOI', 'ISBN', 'libro', 'artículo'], estado: 'pronto' },
  { id: 'portadas', nombre: 'Portadas', desc: 'Con los datos de tu perfil y tu curso.', icono: 'portada', categoria: 'Escritura', claves: ['carátula', 'trabajo', 'perfil', 'curso'], estado: 'pronto' },
];
export const herramienta = (id) => HERRAMIENTAS.find((t) => t.id === id);
