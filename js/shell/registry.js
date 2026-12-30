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
  { id: 'citas', nombre: 'Citas y bibliografía', desc: 'APA 7 a partir de un DOI o un ISBN.', icono: 'citas', categoria: 'Escritura', claves: ['referencias', 'APA', 'fuentes', 'DOI', 'ISBN', 'libro', 'artículo'], estado: 'pronto' },
  { id: 'portadas', nombre: 'Portadas', desc: 'Con los datos de tu perfil y tu curso.', icono: 'portada', categoria: 'Escritura', claves: ['carátula', 'trabajo', 'perfil', 'curso'], estado: 'pronto' },
];
export const herramienta = (id) => HERRAMIENTAS.find((t) => t.id === id);
