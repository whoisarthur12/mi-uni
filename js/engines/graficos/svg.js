// Gráficos (CONTEXT §9.12, ADR-019): dibuja en SVG (vectorial) barras agrupadas/apiladas, líneas, áreas, circular,
// dispersión e histograma. Puro: devuelve el texto SVG; el PNG sale de dibujar ese mismo SVG en un canvas.

export const TIPOS = [
  { id: 'barras', nombre: 'Barras' }, { id: 'apiladas', nombre: 'Barras apiladas' }, { id: 'horizontales', nombre: 'Barras horizontales' },
  { id: 'lineas', nombre: 'Líneas' }, { id: 'areas', nombre: 'Áreas' }, { id: 'circular', nombre: 'Circular' },
  { id: 'dispersion', nombre: 'Dispersión' }, { id: 'histograma', nombre: 'Histograma' },
];
// Paletas aptas para daltonismo: Okabe-Ito (2008) y «bright» de Paul Tol; la sobria evita el rojo-verde.
export const PALETAS = {
  okabe: { nombre: 'Okabe-Ito', colores: ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#8C6D1F', '#000000'] },
  tol: { nombre: 'Paul Tol', colores: ['#4477AA', '#EE6677', '#228833', '#CCBB44', '#66CCEE', '#AA3377', '#BBBBBB', '#222255'] },
  sobria: { nombre: 'Sobria', colores: ['#1F3A5F', '#E08A3C', '#5B8DB8', '#8A8A8A', '#A8C5E2', '#B5542F', '#3E3E3E', '#D8B26E'] },
};
export const MAX_PUNTOS = 2000;
export const MAX_CATEGORIAS = 200;
const FAMILIA = 'Helvetica, Arial, sans-serif';
const TINTA = '#1d1d1b', SUAVE = '#5f5e58', REGLA = '#e2e0d8';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (n) => Math.round(n * 100) / 100;

/** Ancho aproximado de un texto en Helvetica (sin DOM: sirve en Node y en el worker). */
export function medir(t, tam) {
  let w = 0;
  for (const c of String(t)) w += /[il.,;:'!|ítj]/.test(c) ? 0.28 : c === ' ' ? 0.28 : /[mwMW]/.test(c) ? 0.85 : /[A-ZÁÉÍÓÚÑ]/.test(c) ? 0.68 : /[0-9]/.test(c) ? 0.56 : 0.53;
  return w * tam;
}

/** Marcas «bonitas» de un eje: 1, 2, 2,5 o 5 × 10ⁿ. */
export function marcas(min, max, n = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, paso: 0.2, lista: [0, 0.2, 0.4, 0.6, 0.8, 1] };
  if (min === max) { const d = Math.abs(min) || 1; min -= d / 2; max += d / 2; }
  const bruto = (max - min) / n; const p10 = 10 ** Math.floor(Math.log10(bruto)); const f = bruto / p10;
  const paso = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p10;
  const a = Math.floor(min / paso + 1e-9) * paso, b = Math.ceil(max / paso - 1e-9) * paso;
  const lista = []; for (let i = 0; a + i * paso <= b + paso / 2; i++) { const v = Number((a + i * paso).toPrecision(12)); lista.push(Math.abs(v) < paso / 1e6 ? 0 : v); }
  return { min: a, max: b, paso, lista };
}

/** 1234567,891 → «1.234.567,89» (decimal ',') o «1,234,567.89» ('.'). */
export function formato(n, decimal = ',', decimales = null) {
  if (!Number.isFinite(n)) return '';
  const d = decimales ?? (Math.abs(n) >= 100 || Number.isInteger(n) ? 0 : Math.abs(n) >= 1 ? 2 : 3);
  const [ent, frac] = Math.abs(n).toFixed(d).split('.');
  const miles = decimal === ',' ? '.' : ',';
  const e = ent.replace(/\B(?=(\d{3})+(?!\d))/g, miles);
  const s = frac && /[1-9]/.test(frac) ? `${e}${decimal}${frac.replace(/0+$/, '')}` : e;
  return (n < 0 && Number(s.replace(/\D/g, '')) !== 0 ? '−' : '') + s;
}
const decimalesDe = (paso) => (paso >= 1 ? 0 : Math.min(6, Math.ceil(-Math.log10(paso) - 1e-9)));

/** Cajas de histograma (regla de Sturges con ancho «bonito»). */
export function cajas(valores) {
  const v = valores.filter(Number.isFinite); if (!v.length) return [];
  let min = Infinity, max = -Infinity; for (const x of v) { if (x < min) min = x; if (x > max) max = x; }
  const k = Math.ceil(Math.log2(v.length)) + 1; const m = marcas(min, max, k);
  const ancho = m.paso; const ini = Math.floor(min / ancho) * ancho; const n = Math.max(1, Math.ceil((max - ini) / ancho + 1e-9) + (max === ini + Math.ceil((max - ini) / ancho) * ancho ? 1 : 0));
  const out = Array.from({ length: n }, (_, i) => ({ desde: ini + i * ancho, hasta: ini + (i + 1) * ancho, n: 0 }));
  for (const x of v) { const i = Math.min(n - 1, Math.floor((x - ini) / ancho + 1e-9)); out[i].n++; }
  while (out.length > 1 && out.at(-1).n === 0) out.pop();
  return out;
}

/**
 * @param s {
 *   tipo, categorias: (string|number)[], series: [{ nombre, valores: number[] }],
 *   titulo, ejeX, ejeY, leyenda=true, cuadricula=true, etiquetas=false, tam=16, paleta='okabe',
 *   ancho=960, alto=600, fondo='#ffffff' | null, decimal=',' }
 * @returns {{ svg: string, avisos: string[], ancho, alto }}
 */
export function grafico(s) {
  const W = s.ancho || 960, H = s.alto || 600, f = s.tam || 16, dec = s.decimal || ',';
  const colores = (PALETAS[s.paleta] || PALETAS.okabe).colores; const col = (i) => colores[i % colores.length];
  const avisos = []; const partes = [];
  const T = (x, y, t, o = {}) => partes.push(`<text x="${r2(x)}" y="${r2(y)}" font-size="${r2(o.tam || f * 0.8)}"${o.negrita ? ' font-weight="700"' : ''} fill="${o.color || SUAVE}"${o.ancla ? ` text-anchor="${o.ancla}"` : ''}${o.giro ? ` transform="rotate(${o.giro} ${r2(x)} ${r2(y)})"` : ''}>${esc(t)}</text>`);
  const L = (x1, y1, x2, y2, c = REGLA, w = 1) => partes.push(`<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}" stroke="${c}" stroke-width="${w}"/>`);
  const R = (x, y, w, h, c, extra = '') => partes.push(`<rect x="${r2(x)}" y="${r2(y)}" width="${r2(Math.max(0, w))}" height="${r2(Math.max(0, h))}" fill="${c}"${extra}/>`);

  let series = (s.series || []).map((x) => ({ nombre: String(x.nombre ?? ''), valores: (x.valores || []).map((v) => (Number.isFinite(v) ? v : NaN)) }));
  let cats = (s.categorias || []).map((c) => (c == null ? '' : c));
  const tipo = TIPOS.some((t) => t.id === s.tipo) ? s.tipo : 'barras';
  if (!series.length) throw Object.assign(new Error('Elige al menos una columna de números.'), { code: 'SIN_SERIES' });
  const n = Math.max(cats.length, ...series.map((x) => x.valores.length)); while (cats.length < n) cats.push(String(cats.length + 1));
  if (['barras', 'apiladas', 'horizontales', 'circular'].includes(tipo) && n > MAX_CATEGORIAS) {
    avisos.push(`Hay ${n.toLocaleString('es')} categorías: se dibujan las primeras ${MAX_CATEGORIAS}. Para tantos datos sirve mejor un gráfico de líneas o un histograma.`);
    cats = cats.slice(0, MAX_CATEGORIAS); series = series.map((x) => ({ ...x, valores: x.valores.slice(0, MAX_CATEGORIAS) }));
  }
  if (['lineas', 'areas', 'dispersion'].includes(tipo) && n > MAX_PUNTOS) {
    const k = Math.ceil(n / MAX_PUNTOS); const toma = (a) => a.filter((_, i) => i % k === 0);
    avisos.push(`Hay ${n.toLocaleString('es')} puntos: se dibuja 1 de cada ${k} para que el gráfico se lea (y pese poco).`);
    cats = toma(cats); series = series.map((x) => ({ ...x, valores: toma(x.valores) }));
  }

  // ---------- Título y leyenda ----------
  const pad = Math.round(f * 1.25); let top = pad;
  if (s.titulo) { T(W / 2, top + f * 1.25, s.titulo, { tam: f * 1.35, negrita: true, color: TINTA, ancla: 'middle' }); top += f * 2.1; }
  const nombresLeyenda = tipo === 'circular' ? cats.map(String) : tipo === 'histograma' ? [] : series.map((x) => x.nombre);
  if ((s.leyenda ?? true) && nombresLeyenda.length > (tipo === 'circular' ? 0 : 1)) {
    const tam = f * 0.8, cuadro = tam * 0.8, hueco = tam * 1.2; const filas = [[]]; let ancho = 0;
    for (const [i, nom] of nombresLeyenda.entries()) {
      const w = cuadro + 6 + medir(nom, tam) + hueco;
      if (ancho + w > W - 2 * pad && filas.at(-1).length) { filas.push([]); ancho = 0; }
      filas.at(-1).push({ i, nom, w }); ancho += w;
    }
    if (filas.length > 4) avisos.push('La leyenda tiene muchos elementos: considera quitarla o agrupar datos.');
    for (const fila of filas.slice(0, 6)) {
      const total = fila.reduce((a, b) => a + b.w, 0) - hueco; let x = (W - total) / 2; const y = top + tam;
      for (const e of fila) { R(x, y - cuadro + 1, cuadro, cuadro, col(e.i), ' rx="2"'); T(x + cuadro + 6, y, e.nom, { tam, color: TINTA }); x += e.w; }
      top += tam * 1.6;
    }
    top += f * 0.4;
  }

  // ---------- Circular ----------
  if (tipo === 'circular') {
    const v = series[0].valores.map((x) => (Number.isFinite(x) && x > 0 ? x : 0)); const suma = v.reduce((a, b) => a + b, 0);
    if (series[0].valores.some((x) => Number.isFinite(x) && x < 0)) avisos.push('Un gráfico circular no puede mostrar números negativos: se omiten.');
    if (series.length > 1) avisos.push(`El gráfico circular usa solo la primera serie («${series[0].nombre}»).`);
    if (suma <= 0) throw Object.assign(new Error('No hay valores positivos para el gráfico circular.'), { code: 'SIN_VALORES' });
    const cx = W / 2, cy = (top + H - pad) / 2, rad = Math.max(20, Math.min(W / 2 - pad - f * 4, (H - pad - top) / 2 - f));
    let a = -Math.PI / 2;
    v.forEach((x, i) => {
      if (!x) return; const da = (x / suma) * Math.PI * 2; const b = a + da;
      const p = (ang, r = rad) => `${r2(cx + r * Math.cos(ang))} ${r2(cy + r * Math.sin(ang))}`;
      partes.push(da >= Math.PI * 2 - 1e-9 ? `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(rad)}" fill="${col(i)}"/>`
        : `<path d="M${r2(cx)} ${r2(cy)} L${p(a)} A${r2(rad)} ${r2(rad)} 0 ${da > Math.PI ? 1 : 0} 1 ${p(b)} Z" fill="${col(i)}" stroke="#ffffff" stroke-width="1.5"/>`);
      if (s.etiquetas ?? true) {
        const m = (a + b) / 2, pct = (x / suma) * 100; const txt = `${formato(pct, dec, pct < 10 ? 1 : 0)} %`;
        if (pct >= 4) T(cx + rad * 0.68 * Math.cos(m), cy + rad * 0.68 * Math.sin(m) + f * 0.3, txt, { tam: f * 0.8, negrita: true, color: claro(col(i)) ? TINTA : '#ffffff', ancla: 'middle' });
      }
      a = b;
    });
    return cerrar();
  }

  // ---------- Ejes cartesianos ----------
  const horizontal = tipo === 'horizontales';
  // En barras horizontales las categorías van a la izquierda: el título del eje X (categorías) pasa al vertical.
  if (horizontal) s = { ...s, ejeX: s.ejeY, ejeY: s.ejeX };
  let ymin = Infinity, ymax = -Infinity; const extremo = (x) => { if (Number.isFinite(x)) { if (x < ymin) ymin = x; if (x > ymax) ymax = x; } };
  let hist = null;
  if (tipo === 'histograma') {
    hist = cajas(series[0].valores); if (!hist.length) throw Object.assign(new Error('No hay números para el histograma.'), { code: 'SIN_VALORES' });
    if (series.length > 1) avisos.push(`El histograma usa solo la primera serie («${series[0].nombre}»).`);
    ymin = 0; for (const c of hist) extremo(c.n);
  } else if (tipo === 'apiladas') {
    for (let i = 0; i < cats.length; i++) { let pos = 0, neg = 0; for (const x of series) { const v = x.valores[i]; if (v > 0) pos += v; else if (v < 0) neg += v; } extremo(pos); extremo(neg); }
  } else for (const x of series) for (const v of x.valores) extremo(v);
  if (!Number.isFinite(ymin)) throw Object.assign(new Error('Las columnas elegidas no tienen números.'), { code: 'SIN_VALORES' });
  if (['barras', 'apiladas', 'horizontales', 'areas', 'histograma'].includes(tipo)) { ymin = Math.min(0, ymin); ymax = Math.max(0, ymax); }
  const my = marcas(ymin, ymax, Math.max(3, Math.round((horizontal ? W : H) / 110)));
  const dy = decimalesDe(my.paso);

  // Eje X numérico en dispersión (y en el histograma, con los bordes de las cajas).
  let mx = null; let xs = null;
  if (tipo === 'dispersion') {
    xs = cats.map((c) => (typeof c === 'number' ? c : Number(String(c).replace(',', '.'))));
    const fin = xs.filter(Number.isFinite); if (!fin.length) throw Object.assign(new Error('Para la dispersión, la columna del eje X debe tener números.'), { code: 'X_NO_NUMERICA' });
    mx = marcas(Math.min(...fin), Math.max(...fin), Math.max(3, Math.round(W / 140)));
  }
  if (hist) mx = { min: hist[0].desde, max: hist.at(-1).hasta, paso: hist[0].hasta - hist[0].desde, lista: [...hist.map((c) => c.desde), hist.at(-1).hasta] };

  const tamEje = f * 0.75;
  const etiquetasY = horizontal ? cats.map(String) : my.lista.map((v) => formato(v, dec, dy));
  const anchoY = Math.min(W * 0.32, Math.max(...etiquetasY.map((t) => medir(t, tamEje)))) + 8;
  const izq = pad + (s.ejeY ? f * 1.4 : 0) + anchoY; const der = W - pad - (horizontal ? medir(formato(my.max, dec, dy), tamEje) / 2 : f * 0.6);
  // Etiquetas del eje X: se giran si no caben y se saltan si aun así se pisan.
  const etiquetasX = horizontal ? my.lista.map((v) => formato(v, dec, dy)) : mx ? mx.lista.map((v) => formato(v, dec, decimalesDe(mx.paso))) : cats.map(String);
  const banda = (der - izq) / Math.max(1, etiquetasX.length);
  const maxX = Math.max(...etiquetasX.map((t) => medir(t, tamEje)));
  const girar = !mx && !horizontal && maxX > banda * 0.92;
  const altoX = girar ? Math.min(H * 0.3, maxX * 0.72 + tamEje) : tamEje * 1.6;
  const abajo = H - pad - (s.ejeX ? f * 1.5 : 0) - altoX;
  const y = (v) => abajo - ((v - my.min) / (my.max - my.min)) * (abajo - top);              // vertical
  const xv = (v) => izq + ((v - my.min) / (my.max - my.min)) * (der - izq);                 // horizontal (valores)
  const xn = (v) => izq + ((v - mx.min) / (mx.max - mx.min)) * (der - izq);                 // numérico (dispersión/histograma)

  // Cuadrícula y marcas del eje de valores.
  for (const v of my.lista) {
    if (horizontal) { if (s.cuadricula ?? true) L(xv(v), top, xv(v), abajo); T(xv(v), abajo + tamEje * 1.3, formato(v, dec, dy), { tam: tamEje, ancla: 'middle' }); }
    else { if (s.cuadricula ?? true) L(izq, y(v), der, y(v)); T(izq - 8, y(v) + tamEje * 0.35, formato(v, dec, dy), { tam: tamEje, ancla: 'end' }); }
  }
  if (mx) {
    for (const v of mx.lista) { if ((s.cuadricula ?? true) && tipo === 'dispersion') L(xn(v), top, xn(v), abajo); T(xn(v), abajo + tamEje * 1.3, formato(v, dec, decimalesDe(mx.paso)), { tam: tamEje, ancla: 'middle' }); }
  }
  // Línea del cero (o eje base).
  if (horizontal) L(xv(Math.max(my.min, Math.min(0, my.max))), top, xv(Math.max(my.min, Math.min(0, my.max))), abajo, '#9a988f', 1.2);
  else L(izq, y(Math.max(my.min, Math.min(0, my.max))), der, y(Math.max(my.min, Math.min(0, my.max))), '#9a988f', 1.2);

  // Etiquetas de categorías.
  const nc = cats.length; const bw = ((horizontal ? abajo - top : der - izq)) / Math.max(1, nc);
  if (!mx) {
    const salto = horizontal ? Math.max(1, Math.ceil((tamEje * 1.3) / bw)) : girar ? Math.max(1, Math.ceil((tamEje * 1.25) / bw)) : 1;
    cats.forEach((c, i) => {
      if (i % salto) return; const t = recortar(String(c), horizontal ? anchoY - 8 : girar ? H * 0.3 / 0.72 : banda, tamEje);
      if (horizontal) T(izq - 8, top + (i + 0.5) * bw + tamEje * 0.35, t, { tam: tamEje, ancla: 'end' });
      else if (girar) T(izq + (i + 0.5) * bw, abajo + tamEje * 1.1, t, { tam: tamEje, ancla: 'end', giro: -40 });
      else T(izq + (i + 0.5) * bw, abajo + tamEje * 1.3, t, { tam: tamEje, ancla: 'middle' });
    });
  }
  if (s.ejeX) T((izq + der) / 2, H - pad, s.ejeX, { tam: f * 0.85, color: TINTA, ancla: 'middle' });
  if (s.ejeY) T(pad + f * 0.85, (top + abajo) / 2, s.ejeY, { tam: f * 0.85, color: TINTA, ancla: 'middle', giro: -90 });

  const etiqueta = (x, yy, v, ancla = 'middle') => T(x, yy, formato(v, dec), { tam: f * 0.7, color: TINTA, ancla });
  const conEtiquetas = s.etiquetas ?? false;

  // ---------- Series ----------
  if (tipo === 'barras' || tipo === 'horizontales') {
    const k = series.length; const grupo = bw * 0.78; const w = grupo / k;
    series.forEach((se, j) => se.valores.forEach((v, i) => {
      if (!Number.isFinite(v)) return;
      if (horizontal) {
        const yy = top + i * bw + (bw - grupo) / 2 + j * w; const a = xv(Math.max(0, my.min)), b = xv(v);
        R(Math.min(a, b), yy, Math.abs(b - a), w * 0.92, col(j));
        if (conEtiquetas) etiqueta(Math.max(a, b) + 4, yy + w * 0.46 + f * 0.25, v, 'start');
      } else {
        const x = izq + i * bw + (bw - grupo) / 2 + j * w; const a = y(Math.max(0, my.min)), b = y(v);
        R(x, Math.min(a, b), w * 0.92, Math.abs(b - a), col(j));
        if (conEtiquetas) etiqueta(x + w * 0.46, (v >= 0 ? b - 4 : b + f * 0.75), v);
      }
    }));
  } else if (tipo === 'apiladas') {
    const w = bw * 0.7;
    for (let i = 0; i < nc; i++) {
      let pos = 0, neg = 0; const x = izq + i * bw + (bw - w) / 2;
      series.forEach((se, j) => {
        const v = se.valores[i]; if (!Number.isFinite(v) || v === 0) return;
        const base = v > 0 ? pos : neg; const fin = base + v; if (v > 0) pos = fin; else neg = fin;
        R(x, Math.min(y(base), y(fin)), w, Math.abs(y(fin) - y(base)), col(j), ' stroke="#ffffff" stroke-width="0.75"');
        if (conEtiquetas && Math.abs(y(fin) - y(base)) > f * 0.9) T(x + w / 2, (y(base) + y(fin)) / 2 + f * 0.25, formato(v, dec), { tam: f * 0.65, color: claro(col(j)) ? TINTA : '#ffffff', ancla: 'middle' });
      });
      if (conEtiquetas) etiqueta(x + w / 2, y(pos) - 4, pos);
    }
  } else if (tipo === 'lineas' || tipo === 'areas') {
    const px = (i) => izq + (i + 0.5) * bw;
    series.forEach((se, j) => {
      const tramos = [[]]; se.valores.forEach((v, i) => { if (Number.isFinite(v)) tramos.at(-1).push([px(i), y(v)]); else if (tramos.at(-1).length) tramos.push([]); });
      for (const t of tramos.filter((x) => x.length)) {
        const d = t.map(([a, b], k) => `${k ? 'L' : 'M'}${r2(a)} ${r2(b)}`).join(' ');
        if (tipo === 'areas') { const base = y(Math.max(my.min, Math.min(0, my.max))); partes.push(`<path d="${d} L${r2(t.at(-1)[0])} ${r2(base)} L${r2(t[0][0])} ${r2(base)} Z" fill="${col(j)}" fill-opacity="0.22"/>`); }
        partes.push(`<path d="${d}" fill="none" stroke="${col(j)}" stroke-width="${r2(Math.max(2, f / 7))}" stroke-linejoin="round" stroke-linecap="round"/>`);
        if (t.length <= 60) for (const [a, b] of t) partes.push(`<circle cx="${r2(a)}" cy="${r2(b)}" r="${r2(Math.max(2.5, f / 5.5))}" fill="${col(j)}"/>`);
      }
      if (conEtiquetas && se.valores.length <= 40) se.valores.forEach((v, i) => { if (Number.isFinite(v)) etiqueta(px(i), y(v) - 8, v); });
    });
  } else if (tipo === 'dispersion') {
    series.forEach((se, j) => se.valores.forEach((v, i) => {
      if (!Number.isFinite(v) || !Number.isFinite(xs[i])) return;
      partes.push(`<circle cx="${r2(xn(xs[i]))}" cy="${r2(y(v))}" r="${r2(Math.max(3, f / 4.5))}" fill="${col(j)}" fill-opacity="0.8"/>`);
    }));
  } else if (tipo === 'histograma') {
    for (const c of hist) {
      R(xn(c.desde) + 0.5, y(c.n), xn(c.hasta) - xn(c.desde) - 1, y(0) - y(c.n), col(0));
      if (conEtiquetas && c.n) etiqueta((xn(c.desde) + xn(c.hasta)) / 2, y(c.n) - 4, c.n);
    }
  }
  return cerrar();

  function cerrar() {
    const desc = `${(TIPOS.find((t) => t.id === tipo) || TIPOS[0]).nombre}${s.titulo ? `: ${s.titulo}` : ''}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FAMILIA}" role="img" aria-label="${esc(desc)}">`
      + `<title>${esc(desc)}</title>${s.fondo === null ? '' : `<rect width="${W}" height="${H}" fill="${s.fondo || '#ffffff'}"/>`}${partes.join('')}</svg>`;
    return { svg, avisos, ancho: W, alto: H };
  }
}

function recortar(t, ancho, tam) { if (medir(t, tam) <= ancho) return t; let s = t; while (s.length > 1 && medir(s + '…', tam) > ancho) s = s.slice(0, -1); return s + '…'; }
/** ¿El color es claro (texto oscuro encima)? Luminancia relativa WCAG. */
export function claro(hex) {
  const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.4;
}
