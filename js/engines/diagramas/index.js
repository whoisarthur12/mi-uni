// Diagramas desde texto (CONTEXT §9.13, ADR-020): un punto de entrada para los tres modos y sus ejemplos.
import { leerFlujo, maquetarFlujo } from './flujo.js';
import { leerMapa, maquetarMapa } from './mapa.js';
import { leerLinea, maquetarLinea } from './linea.js';

export const MAX_TEXTO = 100_000;
export const MODOS = [
  { id: 'flujo', nombre: 'Diagrama de flujo', ayuda: 'Una flecha por línea: «A[Inicio] --> B{¿Hay datos?}», «B -->|Sí| C[Procesar]». También vale texto llano: «Inicio -> Leer datos -> Fin».' },
  { id: 'mapa', nombre: 'Mapa mental', ayuda: 'Un esquema en Markdown: la primera línea es el centro; «## Rama» o «- idea» con sangría para ir más hondo.' },
  { id: 'linea', nombre: 'Línea de tiempo', ayuda: 'Un hito por línea: «1844: Independencia». Con sangría debajo, la descripción. «# Título» arriba, si quieres.' },
];
export const EJEMPLOS = {
  flujo: [
    { nombre: 'Aprobar una materia', texto: 'flowchart TD\nA([Inicio]) --> B[/Leer las notas/]\nB --> C{¿Promedio ≥ 70?}\nC -->|Sí| D[Aprobado]\nC -->|No| E{¿Tiene reposición?}\nE -->|Sí| F[[Presentar el examen]]\nF --> C\nE -->|No| G[Reprobado]\nD --> H((Fin))\nG --> H\n' },
    { nombre: 'Escribir un trabajo', texto: 'dirección: horizontal\nElegir el tema -> Buscar fuentes -> Escribir el borrador -> ¿Lo revisó el profesor?\n¿Lo revisó el profesor? -->|Sí| Entregar\n¿Lo revisó el profesor? -->|No| Escribir el borrador\n' },
  ],
  mapa: [
    { nombre: 'La célula', texto: '# La célula\n## Partes\n- Membrana plasmática\n- Citoplasma\n  - Ribosomas\n  - Mitocondrias: producen energía (ATP)\n- Núcleo\n## Tipos\n- Procariota\n- Eucariota\n  - Animal\n  - Vegetal\n## Funciones\n- Nutrición\n- Relación\n- Reproducción\n## Teoría celular\n- Schleiden y Schwann (1839)\n' },
    { nombre: 'Plan de estudio', texto: 'Examen final\n- Temas\n  - Unidad 1\n  - Unidad 2\n  - Unidad 3\n- Materiales\n  - Apuntes\n  - Libro, cap. 4 a 7\n- Práctica\n  - Ejercicios resueltos\n  - Examen del semestre pasado\n' },
  ],
  linea: [
    { nombre: 'Independencia dominicana', texto: '# Independencia dominicana\n1821: Independencia efímera | José Núñez de Cáceres proclama el Estado Independiente del Haití Español.\n1822: Ocupación haitiana\n27 de febrero de 1844: Proclamación de la Independencia\n  En la Puerta de la Misericordia y la Puerta del Conde.\n1863: Guerra de la Restauración\n16 de agosto de 1865: Fin de la anexión a España\n' },
    { nombre: 'Mi semestre', texto: '# Semestre 2027-1\n11 de enero: Inicio de clases\n15 de febrero: Primer parcial\n29 de marzo: Semana Santa (sin clases)\n12 de abril: Segundo parcial\n30 de abril: Final y entrega de proyectos\n' },
  ],
};

/** @returns {{ W, H, figs, nodos, errores: [{ linea, texto }] }} */
export function crearDiagrama(modo, texto, op = {}) {
  const r = crear(modo, texto, op); return { ...r, tema: op.tema === 'oscuro' ? 'oscuro' : 'claro' }; // el SVG y el PDF usan este tema
}
function crear(modo, texto, op) {
  if (String(texto).length > MAX_TEXTO) return { W: 0, H: 0, figs: [], nodos: 0, errores: [{ linea: 0, texto: 'El texto es demasiado largo para un diagrama (más de 100.000 caracteres).' }] };
  if (modo === 'mapa') { const m = leerMapa(texto); return { ...maquetarMapa(m, op), errores: m.errores }; }
  if (modo === 'linea') { const l = leerLinea(texto); return { ...maquetarLinea(l, op), errores: l.errores }; }
  const g = leerFlujo(texto); return { ...maquetarFlujo(g, op), errores: g.errores };
}
