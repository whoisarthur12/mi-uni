// Presentaciones desde Markdown (CONTEXT §9.14, ADR-022): el subconjunto que sirve para diapositivas.
//   «---» en una línea sola separa diapositivas (fuera de un bloque de código).
//   # Título · ## Subtítulo · párrafos · listas «- », «* » o «1. » (dos niveles con sangría) · > cita
//   ```lenguaje … ``` código · ![texto](img-1) imagen · $$ … $$ fórmula (LaTeX) · **negrita**, *cursiva*, `código`
//   «Notas:» en una línea sola (o <!-- … -->): lo que sigue son notas del orador, no salen en la diapositiva.
export const MAX_TEXTO = 200_000;
export const MAX_DIAPOSITIVAS = 120;

/** Texto con **negrita**, *cursiva* / _cursiva_ y `código` → tramos [{ texto, neg, ita, mono }]. */
export function tramos(texto) {
  const out = []; let neg = false, ita = false, buf = '';
  const sacar = () => { if (buf) out.push({ texto: buf, neg, ita, mono: false }); buf = ''; };
  const s = String(texto);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && /[*_`\\$#]/.test(s[i + 1] || '')) { buf += s[++i]; continue; }
    if (c === '`') { const j = s.indexOf('`', i + 1); if (j > i) { sacar(); out.push({ texto: s.slice(i + 1, j), neg, ita, mono: true }); i = j; continue; } }
    if ((c === '*' || c === '_') && s[i + 1] === c) {
      // ** solo abre si hay con qué cerrar (así «2 ** 3» no pone media diapositiva en negrita).
      if (neg || s.indexOf(c + c, i + 2) > 0) { sacar(); neg = !neg; i++; continue; }
    }
    if ((c === '*' || c === '_') && s[i + 1] !== c) {
      const palabra = c === '_' && /\w/.test(s[i - 1] || '') && /\w/.test(s[i + 1] || ''); // nombre_de_variable
      if (!palabra && (ita || (s.indexOf(c, i + 1) > 0 && !/\s/.test(s[i + 1] || ' ')))) { sacar(); ita = !ita; continue; }
    }
    buf += c;
  }
  sacar();
  return out.length ? out : [{ texto: '', neg: false, ita: false, mono: false }];
}
export const textoPlano = (rs) => rs.map((r) => r.texto).join('');

/** @returns {{ diapositivas: [{ bloques, notas, linea }], errores: [{ linea, texto }] }} */
export function leerPresentacion(texto) {
  const errores = [];
  if (String(texto).length > MAX_TEXTO) return { diapositivas: [], errores: [{ linea: 0, texto: 'El texto es demasiado largo (más de 200.000 caracteres).' }] };
  const lineas = String(texto).replace(/\r\n?/g, '\n').split('\n');
  const diapositivas = []; let actual = null;
  const nueva = (n) => { actual = { bloques: [], notas: [], linea: n }; diapositivas.push(actual); };
  nueva(1);
  let i = 0, enNotas = false;
  const vacia = (d) => !d.bloques.length && !d.notas.length;
  while (i < lineas.length) {
    const l = lineas[i], n = i + 1, t = l.trim();
    if (/^-{3,}$/.test(t) || /^\*{3,}$/.test(t)) { if (!vacia(actual)) nueva(n + 1); else actual.linea = n + 1; enNotas = false; i++; continue; }
    // Comentario HTML: notas del orador (una o varias líneas).
    if (t.startsWith('<!--')) {
      let cuerpo = t.slice(4); let j = i;
      while (!cuerpo.includes('-->') && j + 1 < lineas.length) { j++; cuerpo += `\n${lineas[j]}`; }
      cuerpo = cuerpo.replace(/-->[\s\S]*$/, '').trim(); if (cuerpo) actual.notas.push(cuerpo); i = j + 1; continue;
    }
    if (/^notas?:\s*$/i.test(t)) { enNotas = true; i++; continue; }
    if (/^notas?:\s+\S/i.test(t) && !enNotas) { actual.notas.push(t.replace(/^notas?:\s+/i, '')); enNotas = true; i++; continue; }
    if (enNotas) { if (t) actual.notas.push(l.replace(/^\s+/, '')); else if (actual.notas.length) actual.notas.push(''); i++; continue; }
    if (!t) { i++; continue; }
    // Código cercado.
    const cerca = l.match(/^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/);
    if (cerca) {
      const fin = cerca[1]; const cod = []; let j = i + 1;
      while (j < lineas.length && !lineas[j].trim().startsWith(fin)) { cod.push(lineas[j]); j++; }
      if (j >= lineas.length) errores.push({ linea: n, texto: `El bloque de código que empieza aquí no se cierra con ${fin}.` });
      actual.bloques.push({ t: 'codigo', lang: cerca[2].toLowerCase(), texto: cod.join('\n').replace(/\t/g, '  '), linea: n }); i = j + 1; continue;
    }
    // Fórmula: $$ … $$ en una o varias líneas.
    if (t.startsWith('$$')) {
      let cuerpo = t.slice(2); let j = i;
      while (!cuerpo.includes('$$') && j + 1 < lineas.length) { j++; cuerpo += `\n${lineas[j]}`; }
      if (!cuerpo.includes('$$')) errores.push({ linea: n, texto: 'La fórmula que empieza aquí no se cierra con $$.' });
      const tex = cuerpo.replace(/\$\$[\s\S]*$/, '').trim(); if (tex) actual.bloques.push({ t: 'formula', tex, linea: n }); i = j + 1; continue;
    }
    const tit = t.match(/^(#{1,6})\s+(.*)$/);
    if (tit) { actual.bloques.push({ t: 'titulo', nivel: Math.min(tit[1].length, 3), runs: tramos(tit[2].replace(/\s+#+$/, '')), linea: n }); i++; continue; }
    const img = t.match(/^!\[([^\]]*)\]\(\s*([^)\s]+)\s*\)$/);
    if (img) { actual.bloques.push({ t: 'imagen', alt: img[1], src: img[2], linea: n }); i++; continue; }
    // Listas: «- », «* », «+ » o «1. » / «1) »; la sangría (2+ espacios) da el segundo nivel.
    if (/^\s*([-*+]|\d{1,3}[.)])\s+/.test(l)) {
      const items = []; let j = i; const ordenada = /^\s*\d/.test(l);
      while (j < lineas.length) {
        const m = lineas[j].match(/^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/);
        if (m && items.length && m[1].replace(/\t/g, '  ').length < 2 && /\d/.test(m[2]) !== ordenada) break; // cambia de viñetas a números: otra lista
        if (m) { items.push({ nivel: m[1].replace(/\t/g, '  ').length >= 2 ? 2 : 1, runs: tramos(m[3]), num: /\d/.test(m[2]) ? parseInt(m[2], 10) : null }); j++; continue; }
        // Línea con sangría que continúa el elemento anterior.
        if (items.length && /^\s{2,}\S/.test(lineas[j]) && !/^\s*([-*+]|\d{1,3}[.)])\s/.test(lineas[j])) { const ult = items[items.length - 1]; ult.runs = [...ult.runs, { texto: ' ', neg: false, ita: false, mono: false }, ...tramos(lineas[j].trim())]; j++; continue; }
        break;
      }
      actual.bloques.push({ t: 'lista', ordenada, items, linea: n }); i = j; continue;
    }
    if (t.startsWith('>')) {
      const partes = []; let j = i;
      while (j < lineas.length && lineas[j].trim().startsWith('>')) { partes.push(lineas[j].trim().replace(/^>\s?/, '')); j++; }
      actual.bloques.push({ t: 'cita', runs: tramos(partes.join(' ')), linea: n }); i = j; continue;
    }
    // Párrafo: líneas seguidas hasta una en blanco u otro bloque.
    const partes = [t]; let j = i + 1;
    while (j < lineas.length) {
      const s = lineas[j].trim();
      if (!s || /^(-{3,}|\*{3,}|#{1,6}\s|```|~~~|\$\$|>|<!--|!\[)/.test(s) || /^([-*+]|\d{1,3}[.)])\s+/.test(s) || /^notas?:/i.test(s)) break;
      partes.push(s); j++;
    }
    actual.bloques.push({ t: 'parrafo', runs: tramos(partes.join(' ')), linea: n }); i = j;
  }
  const limpias = diapositivas.filter((d) => !vacia(d)).map((d) => ({ ...d, notas: d.notas.join('\n').trim() }));
  if (limpias.length > MAX_DIAPOSITIVAS) { errores.push({ linea: limpias[MAX_DIAPOSITIVAS].linea, texto: `Hay más de ${MAX_DIAPOSITIVAS} diapositivas: se muestran las primeras ${MAX_DIAPOSITIVAS}.` }); limpias.length = MAX_DIAPOSITIVAS; }
  return { diapositivas: limpias, errores };
}

/** Lo que hay que preparar antes de maquetar: imágenes por id y fórmulas (se dibujan con MathJax en un worker). */
export function recursosDe(pres) {
  const imagenes = new Set(), formulas = new Set();
  for (const d of pres.diapositivas) for (const b of d.bloques) { if (b.t === 'imagen') imagenes.add(b.src); if (b.t === 'formula') formulas.add(b.tex); }
  return { imagenes: [...imagenes], formulas: [...formulas] };
}
