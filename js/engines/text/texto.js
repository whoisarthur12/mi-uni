// Motor de texto compartido (INSTRUCTIONS 3.1, CONTEXT §9.8): palabras, oraciones, párrafos y sílabas en español.
// Lógica pura, sin DOM: corre en workers y en Node. Lo usan el Contador y, más adelante, el Comparador y el Corrector.

const LETRA = /\p{L}/u;
const ALNUM = /[\p{L}\p{N}]/u;

/** Minúsculas y sin tildes ni diéresis (la ñ se conserva). */
export function normalizar(s) {
  return s.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'ñ').normalize('NFC');
}

/** Saltos de línea a \n y espacios raros (no separables, finos, de ancho cero) a normales o fuera. */
export function limpiar(texto) {
  return String(texto ?? '').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f\u2009\u200a]/g, ' ').replace(/[\u200b\u200c\u200d\ufeff\u00ad]/g, '');
}

/** Párrafos: bloques separados por saltos de línea que tienen algún carácter visible (como Word, que no cuenta los vacíos). */
export function parrafos(texto) {
  return limpiar(texto).split('\n').map((p) => p.trim()).filter((p) => p.length);
}

/**
 * Palabras «como Word»: secuencias separadas por espacios en blanco. Word cuenta también un guion o una raya sueltos
 * entre espacios; aquí igual. «hola—dijo» es una sola palabra para Word.
 */
export function palabrasWord(texto) {
  const t = limpiar(texto).trim();
  return t ? t.split(/\s+/u).length : 0;
}

/**
 * Palabras para el análisis: lo que tiene al menos una letra o un número. La raya y la barra separan («hola—dijo» son 2);
 * el guion corto une («franco-alemán» es 1). Se quitan los signos de los extremos. Devuelve [{ w, i }] (i = posición).
 */
export function tokens(texto) {
  const t = limpiar(texto); const out = [];
  for (const m of t.matchAll(/[^\s\u2014\u2013\/]+/gu)) {
    const w = m[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (w && ALNUM.test(w)) out.push({ w, i: m.index + m[0].indexOf(w) });
  }
  return out;
}

/** ¿Lleva letras? (los números no cuentan para las sílabas ni las frecuencias). */
export const esPalabraConLetras = (w) => LETRA.test(w);

// ---------- Oraciones ----------
// Abreviaturas frecuentes en textos académicos en español (en minúsculas, sin el punto final). Tras ellas, un punto no cierra.
export const ABREVIATURAS = new Set(('sr sra srta sres sras dr dra dres dras lic lcda lcdo ing arq prof profa mtro mtra ud uds vd vds ' +
  'pág págs pag pags p pp núm nº no art arts cap caps ed eds vol vols fig figs tab ej ejs etc aprox apdo av avda c cía col coord coords ' +
  'dpto depto esq gral hnos izq der dcha min máx mín op cit ibíd ibid íd id trad vid vs cfr cf sig sigs ss s.f sf ' +
  'ene feb mar abr jun jul ago sep sept oct nov dic lun mié jue vie sáb dom km kg cm mm ml tel ext').split(/\s+/));
const CIERRES = '"\'”’»)]}';

/** Oraciones de un párrafo. Devuelve [{ texto, i }] con i relativo al párrafo. */
function oracionesDeParrafo(p) {
  const out = []; let ini = 0;
  const n = p.length;
  for (let k = 0; k < n; k++) {
    const c = p[k];
    if (c !== '.' && c !== '!' && c !== '?' && c !== '…') continue;
    // Agrupar «...», «?!», «!!!».
    let fin = k; while (fin + 1 < n && '.!?…'.includes(p[fin + 1])) fin++;
    let j = fin + 1; while (j < n && CIERRES.includes(p[j])) j++;
    const sig = p.slice(j).trimStart()[0];
    // Lo que sigue en minúscula o con coma/punto y coma continúa la oración: «¿Por qué?», preguntó; «Esperé... y nada»;
    // también tras una abreviatura que no está en la lista («aprox. diez»).
    if (sig && (/\p{Ll}/u.test(sig) || ',;:'.includes(sig))) { k = fin; continue; }
    if (c === '.' && fin === k) {
      // Punto de número (3.14, 1.500) o dentro de una palabra (www.uni.edu): no cierra.
      if (j < n && !/\s/.test(p[j])) { k = fin; continue; }
      const antes = p.slice(ini, k).match(/([\p{L}\p{N}.]+)$/u)?.[1] || '';
      const ult = normalizarAbrev(antes.split('.').pop());
      const tramo = p.slice(Math.max(ini, k - 8), k);
      // «a. C.», «d. C.», «EE. UU.» y «etc.» pueden cerrar la oración si sigue una mayúscula; el resto de abreviaturas
      // y las iniciales sueltas («J. R. R. Tolkien», «Sr. Pérez») no.
      const puedeCerrar = ult === 'etc' || ult === 'uu' || (ult === 'c' && /(?:^|\s)[ad]\.\s?C$/.test(tramo));
      const abrev = ABREVIATURAS.has(ult) || ABREVIATURAS.has(normalizarAbrev(antes)) || ult === 'ee' || /^\p{L}$/u.test(ult);
      if (abrev && !puedeCerrar) { k = fin; continue; }
    }
    const s = p.slice(ini, j).trim();
    if (s && ALNUM.test(s)) out.push({ texto: s, i: ini + (p.slice(ini, j).length - p.slice(ini, j).trimStart().length) });
    ini = j; k = j - 1;
  }
  const s = p.slice(ini).trim();
  if (s && ALNUM.test(s)) out.push({ texto: s, i: ini + (p.slice(ini).length - p.slice(ini).trimStart().length) });
  return out;
}
const normalizarAbrev = (s) => s.toLowerCase().replace(/\.$/, '');

/** Oraciones del texto: cada párrafo cierra la suya (un título sin punto es una oración). */
export function oraciones(texto) {
  return parrafos(texto).flatMap((p) => oracionesDeParrafo(p).map((o) => o.texto));
}

// ---------- Sílabas ----------
// Reglas (RAE, Ortografía 2010, §4.3–4.6): vocal abierta = a e o (y í ú con tilde, que rompen el diptongo);
// cerrada = i u ü. Dos abiertas → hiato; abierta + cerrada átona o dos cerradas distintas → diptongo; la h intercalada
// no impide el diptongo; la u de «que, qui, gue, gui» no suena; la y final («hoy, muy, rey») es vocal.
const ABIERTA = new Set([...'aeoáéóíú']);
const VOCAL = new Set([...'aeiouáéíóúü']);

/** Sílabas de una palabra (por reglas; aproximado en casos raros, como «guion» o los extranjerismos). */
export function silabas(palabra) {
  let w = palabra.toLowerCase().replace(/[^a-záéíóúüñ]/g, '');
  if (!w) return 0;
  w = w.replace(/([qg])u(?=[eiéí])/g, '$1'); // u muda
  w = w.replace(/y$/, 'i').replace(/y(?=[^aeiouáéíóúü]|$)/g, 'i'); // «hoy», «reyna»
  let n = 0, prev = null, hueco = false; // hueco: hubo una h entre vocales
  for (let k = 0; k < w.length; k++) {
    const c = w[k];
    if (!VOCAL.has(c)) { if (c === 'h' && prev) { hueco = true; continue; } prev = null; hueco = false; continue; }
    if (prev === null) n++;
    else {
      const hiato = (ABIERTA.has(prev) && ABIERTA.has(c)) || (prev === c) || (hueco && (ABIERTA.has(prev) && ABIERTA.has(c)));
      if (hiato) n++;
    }
    prev = c; hueco = false;
  }
  return Math.max(1, n);
}
