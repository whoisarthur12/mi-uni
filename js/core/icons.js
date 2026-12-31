// Iconos monocromos (trazo 1,6 en color tinta), como SVG creados por DOM (CSP sin estilos en línea).
const D = {
  pdf: 'M6 2.5h8.5L19 7v14.5H6z M14 2.5V7h5',
  comprimir: 'M6 2.5h8.5L19 7v14.5H6z M14 2.5V7h5 M9.5 12.5l3 3 3-3 M12.5 9v6.5',
  unir: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  dividir: 'M6 2.5h12v7.5H6z M6 14h12v7.5H6z M3 12h2 M8 12h2 M14 12h2 M19 12h2',
  numerar: 'M6 2.5h12v19H6z M10 17.5h4 M12 15.5v4',
  marca: 'M6 2.5h12v19H6z M8.5 15.5l7-7 M10 7.5h5.5V13',
  firmar: 'M4 18.5c3-1 4.5-6 6.5-6s.5 4 2.5 4 2-3 3.5-3 1.5 2 3.5 2 M4 21.5h16',
  formulario: 'M6 3h9l4 4v14H6z M8.5 9h5 M8.5 13h7 M8.5 17h3.5 M14.5 16.5l1.5 1.5 3-3.5',
  imagen: 'M3.5 5h17v14h-17z M3.5 16l5-5 4 4 2.5-2.5 5.5 5.5 M15.5 9.5a1.5 1.5 0 1 0 0.01 0',
  pdfimagen: 'M6 2.5h8.5L19 7v5 M6 2.5v19h5 M13 14.5h8v7h-8z M13 19.5l2.5-2.5 2 2 1-1 2.5 2.5',
  metadatos: 'M3.5 12.5V3.5h9l8 8-9 9z M8 8h.01',
  contador: 'M5 4.5h14v15H5z M8 8.5h8 M8 12h8 M8 15.5h4 M15 15.5h1',
  citas: 'M5 4.5h10.5A3.5 3.5 0 0119 8v12H8.5A3.5 3.5 0 015 16.5z M9 9h6 M9 13h6',
  presentaciones: 'M3 4h18v12H3z M12 16v4 M8 20h8 M7 8h7 M7 12h4',
  ecuaciones: 'M4 12h6 M7 9v6 M14 7h6 M14 12h6 M14 17h6 M5 5l3-1 M4 19c2 0 2-5 4-5',
  diagramas: 'M9 3.5h6v4H9z M4 16.5h6v4H4z M14 16.5h6v4h-6z M12 7.5v4 M7 16.5v-2.5h10v2.5',
  graficos: 'M4 20h16 M6.5 20v-6 M11 20V8 M15.5 20v-9 M20 20V5',
  plantillas: 'M6 3.5h12v17H6z M9 8h6 M9 11.5h6 M9 15h6 M9 3.5v17',
  horarios: 'M4 6.5h16v13H4z M4 10.5h16 M8.5 4v4 M15.5 4v4 M8 14h3 M13 14h3 M8 17h3',
  corrector: 'M5 6.5h9 M5 10.5h7 M5 14.5h4 M12.5 16.5l2.5 2.5 5-6',
  comparador: 'M4 4h7v16H4z M13 4h7v16h-7z M6.5 8h2 M6.5 12h2 M15.5 9h2 M15.5 13h2 M15.5 16h2',
  escaner: 'M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M7.5 7.5h9v9h-9z',
  camara: 'M3.5 7.5h4l1.5-2.5h6l1.5 2.5h4v12h-17z M12 10a3.5 3.5 0 1 0 .01 0',
  portada: 'M6 2.5h12v19H6z M9 7.5h6 M9 11.5h6 M9 15.5h3',
  office: 'M4 2.5h9l4 4v5 M13 2.5v4h4 M4 2.5v19h8 M7 8h4 M7 12h6 M7 16h4 M15 17.5h6.5 M19 15l2.5 2.5-2.5 2.5',
  inicio: 'M3.5 10.5L12 3.5l8.5 7V20.5h-5.5v-6h-6v6H3.5z',
  proyectos: 'M3 6h6.5l2 2H21v12H3z',
  ajustes: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8',
  flecha: 'M5 12h13 M13 6l6 6-6 6',
  atras: 'M15 5l-7 7 7 7',
  aviso: 'M12 3l9.5 17h-19z M12 10v4.5 M12 17.5v.01',
  buscar: 'M20 20l-4.2-4.2',
  sol: 'M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4',
  descargar: 'M12 4v11 M7 10l5 5 5-5 M5 20h14',
  ok: 'M5 12.5l4.5 4.5L19 7.5',
};
const CIRCULOS = { ajustes: [[16, 7, 2], [10, 17, 2]], buscar: [[11, 11, 6.5]], sol: [[12, 12, 4]] };

export function icono(nombre, { tam = 24, clase = '' } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `ic${tam === 16 ? ' ic-16' : tam === 20 ? ' ic-20' : ''}${clase ? ' ' + clase : ''}`);
  for (const d of (D[nombre] || '').split(' M').map((p, i) => (i ? 'M' + p : p)).filter(Boolean)) {
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p);
  }
  for (const [cx, cy, r] of CIRCULOS[nombre] || []) {
    const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r); svg.append(c);
  }
  return svg;
}
