// LaTeX → SVG (trazos) y MathML con MathJax 3.2.2 (ADR-021). Sin DOM: adaptador liteDOM, así corre en un worker sin red
// y en Node (pruebas). El SVG sale sin estilos en línea, con medidas en px y el color pedido; nada de foreignObject.
const BASE = new URL('../../vendor/mathjax-3.2.2/', import.meta.url);
const PIEZAS = ['startup.js', 'core.js', 'liteDOM.js', 'tex-full.js', 'svg.js', 'svg-fuente-tex.js'];
export const PLACEHOLDER = '⬚';
let listo = null;

/** Carga MathJax una vez. Sin paquetes que pidan red (autoload, require) y con errores visibles (sin noundefined). */
export function iniciar() {
  listo ||= (async () => {
    globalThis.MathJax = {
      loader: { load: [] }, startup: { typeset: false, ready: () => {} }, svg: { fontCache: 'none' },
      tex: { packages: { '[-]': ['autoload', 'require', 'noundefined'] } },
    };
    for (const f of PIEZAS) await import(new URL(f, BASE).href);
    globalThis.MathJax.startup.defaultReady(); await globalThis.MathJax.startup.promise;
    return globalThis.MathJax;
  })();
  return listo;
}

// Mensajes de MathJax más comunes, en español y con qué hacer.
const ERRORES = [
  [/^Missing close brace$/, () => 'Falta cerrar una llave «}».'],
  [/^Extra close brace or missing open brace$/, () => 'Sobra una llave «}» (o falta abrir una «{»).'],
  [/^Undefined control sequence (\\\S+)$/, (m) => `Comando desconocido: ${m[1]}.`],
  [/^Missing superscript or subscript argument$/, () => 'Falta lo que va después de «^» o «_».'],
  [/^Double exponent: use braces to clarify$/, () => 'Dos exponentes seguidos: agrupa con llaves, p. ej. {x^2}^3.'],
  [/^Double subscripts: use braces to clarify$/, () => 'Dos subíndices seguidos: agrupa con llaves.'],
  [/^Misplaced &$/, () => '«&» solo va dentro de una matriz o de un entorno de alineación.'],
  [/^Missing \\right/, () => 'Falta el \\right que cierra un \\left.'],
  [/^Extra \\right/, () => 'Sobra un \\right (o falta su \\left).'],
  [/^Missing argument for (\\\S+)/, (m) => `A ${m[1]} le falta un argumento entre llaves.`],
  [/^Unknown environment '([^']+)'$/, (m) => `Entorno desconocido: ${m[1]}.`],
  [/^\\begin\{(\w+)\} ended with \\end\{(\w+)\}$/, (m) => `\\begin{${m[1]}} se cierra con \\end{${m[2]}}.`],
  [/^Missing \\end\{(\w+)\}/, (m) => `Falta \\end{${m[1]}}.`],
];
export function traducirError(msg) {
  for (const [re, f] of ERRORES) { const m = String(msg).match(re); if (m) return f(m); }
  return `El LaTeX tiene un error: ${msg}`;
}

const escAttr = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const desdeEntidades = (t) => String(t).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/**
 * @param {string} latex
 * @param {{ display?: boolean, tam?: number, color?: string, fondo?: string|null, margen?: number }} op
 *   tam: tamaño de la letra en px (1 em). margen: en em, alrededor (para que el PNG no corte los trazos).
 * @returns {{ svg, mathml, ancho, alto, error: string|null, vacio: boolean }}
 */
export function renderizar(MJ, latex, { display = true, tam = 32, color = '#000000', fondo = null, margen = 0.15 } = {}) {
  const tex = String(latex ?? '').trim();
  if (!tex) return { svg: '', mathml: '', ancho: 0, alto: 0, error: null, vacio: true };
  const A = MJ.startup.adaptor;
  const cont = MJ.tex2svg(tex, { display, em: tam, ex: tam / 2, containerWidth: 1e6 });
  let svg = A.outerHTML(A.firstChild(cont));
  const err = svg.match(/data-mjx-error="([^"]*)"/);
  if (err) return { svg: '', mathml: '', ancho: 0, alto: 0, error: traducirError(desdeEntidades(err[1])), vacio: false };
  // Medidas: MathJax da width/height en ex (1 ex = tam/2 px) y un viewBox en milésimas de em.
  const ex = (a) => Number((svg.match(new RegExp(`<svg[^>]*\\s${a}="([\\d.]+)ex"`)) || [])[1] || 0);
  const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1].split(/\s+/).map(Number);
  const m = margen * 1000; const [x0, y0, w0, h0] = [vb[0] - m, vb[1] - m, vb[2] + 2 * m, vb[3] + 2 * m];
  const k = (ex('width') * tam / 2) / vb[2] || tam / 1000; // px por unidad del viewBox
  const ancho = Math.ceil(w0 * k), alto = Math.ceil(h0 * k);
  svg = svg.replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="${x0} ${y0} ${w0} ${h0}" role="img" aria-label="${escAttr(tex)}"><title>${escAttr(tex)}</title>${fondo ? `<rect x="${x0}" y="${y0}" width="${w0}" height="${h0}" fill="${fondo}"/>` : ''}`)
    .replace(/currentColor/g, color).replace(/\s(?:data-mml-node|data-c|data-mjx-texclass)="[^"]*"/g, '');
  let mathml = '';
  try { mathml = MJ.tex2mml(tex, { display }).replace(/\s(?:data-mjx-texclass)="[^"]*"/g, ''); } catch { /* el SVG ya validó */ }
  return { svg, mathml, ancho, alto, error: null, vacio: false };
}
