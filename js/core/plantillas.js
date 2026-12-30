// Plantillas de proyecto (CONTEXT §8.6): solo sugieren herramientas, no limitan nada. Lógica pura.
export const PLANTILLAS = [
  { id: 'trabajo', nombre: 'Trabajo o tarea', desc: 'Portada, documento, citas y entrega en PDF.', sugiere: ['portadas', 'citas', 'compresor'] },
  { id: 'investigacion', nombre: 'Investigación', desc: 'Fuentes, bibliografía y el documento final.', sugiere: ['citas', 'unir', 'compresor'] },
  { id: 'presentacion', nombre: 'Presentación', desc: 'Diapositivas, gráficos y la versión en PDF.', sugiere: ['portadas', 'unir', 'compresor'] },
  { id: 'datos', nombre: 'Análisis de datos', desc: 'Tablas, gráficos y el informe.', sugiere: ['unir', 'compresor'] },
  { id: 'libre', nombre: 'Libre', desc: 'Sin sugerencias.', sugiere: [] },
];
export const PLANTILLA_POR_DEFECTO = 'libre';
export const plantilla = (id) => PLANTILLAS.find((p) => p.id === id) || PLANTILLAS.find((p) => p.id === PLANTILLA_POR_DEFECTO);
export const plantillaValida = (id) => PLANTILLAS.some((p) => p.id === id);
