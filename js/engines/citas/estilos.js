// Estilos de cita disponibles (CONTEXT §9.6; el dueño pidió APA 7 por defecto y las variantes de APA más usadas).
// Los archivos .csl y los locales están en js/vendor/csl/ (CC BY-SA 3.0, ver su README y LICENSES.md).
export const ESTILOS = [
  { id: 'apa', nombre: 'APA 7.ª edición (español)', csl: 'apa-es.csl', lang: 'es-ES', titulo: 'Referencias', sangria: true, interlineado: 2 },
  { id: 'apa-en', nombre: 'APA 7th edition (inglés, original)', csl: 'apa.csl', lang: 'en-US', titulo: 'References', sangria: true, interlineado: 2 },
  { id: 'apa6', nombre: 'APA 6.ª edición (español)', csl: 'apa6-es.csl', lang: 'es-ES', titulo: 'Referencias', sangria: true, interlineado: 2 },
  { id: 'ieee', nombre: 'IEEE', csl: 'ieee.csl', lang: 'es-ES', titulo: 'Referencias', numerico: true, interlineado: 1 },
  { id: 'mla', nombre: 'MLA 9.ª edición', csl: 'modern-language-association.csl', lang: 'es-ES', titulo: 'Obras citadas', sangria: true, interlineado: 2 },
  { id: 'chicago', nombre: 'Chicago 17.ª ed. (autor-fecha)', csl: 'chicago-author-date.csl', lang: 'es-ES', titulo: 'Bibliografía', sangria: true, interlineado: 1 },
  { id: 'harvard', nombre: 'Harvard (Cite Them Right)', csl: 'harvard-cite-them-right.csl', lang: 'es-ES', titulo: 'Referencias', sangria: false, interlineado: 1 },
  { id: 'nlm', nombre: 'Vancouver (NLM)', csl: 'nlm-citation-sequence.csl', lang: 'es-ES', titulo: 'Referencias', numerico: true, interlineado: 1 },
];
export const ESTILO_POR_DEFECTO = 'apa';
export const LOCALES = ['es-ES', 'en-US'];
export const estilo = (id) => ESTILOS.find((e) => e.id === id) || ESTILOS[0];

/** Archivos que el módulo necesita sin conexión. */
export const ARCHIVOS_CSL = [
  'js/vendor/citeproc-2.4.63/citeproc.mjs',
  ...ESTILOS.map((e) => `js/vendor/csl/${e.csl}`),
  ...LOCALES.map((l) => `js/vendor/csl/locales-${l}.xml`),
];
