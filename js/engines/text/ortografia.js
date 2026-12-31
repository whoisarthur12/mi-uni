// Corrector ortográfico (CONTEXT §9.7, ADR-018): lógica pura alrededor de nspell. Sin DOM ni red: corre en el worker
// (engines/text/ortografia-worker.js) y en Node. El diccionario es el es_DO de RLA-ES 2.9; aquí se suman los
// dominicanismos frecuentes que le faltan, se buscan las palabras con su posición, se ordenan las sugerencias y se
// marcan las confusiones frecuentes (opcionales).
import { normalizar } from './texto.js';

/**
 * Dominicanismos y palabras de uso corriente en la República Dominicana que el es_DO 2.9 no reconoce (comprobado una
 * a una, 31-dic-2026). Lista corta y revisada: añadir aquí solo palabras de uso general, con sus plurales.
 */
export const DOMINICANISMOS = `guagua guaguas chinola chinolas mangú mangús motoconcho motoconchos motoconchista motoconchistas
yipeta yipetas pasola pasolas colmadón colmadones colmadero colmadera colmaderos colmaderas tíguere tígueres tiguerazo
pariguayo pariguaya pariguayos pariguayas chichigua chichiguas zafacón zafacones conchista conchistas guandul guandules
mabí bachatero bachatera bachateros bachateras dembow carajito carajitos carajita carajitas jartura jartera yaroa
chimi chimis quipe quipes catibía catibías mofongo mofongos locrio locrios quisqueyano quisqueyana quisqueyanos
quisqueyanas Quisqueya cibaeño cibaeña cibaeños cibaeñas Cibao capitaleño capitaleña capitaleños capitaleñas
dominicanismo dominicanismos bonche bonches vacano vacana vacanos vacanas tumbapolvo tumbapolvos chin fucú fucúes
ñapa ñapas friquitín friquitines`.split(/\s+/).filter(Boolean);

// Palabra: letras (con apóstrofo interno: «O'Neill»). El guion separa: «franco-dominicano» se revisa por partes.
const RE_PALABRA = /\p{L}+(?:['’]\p{L}+)*/gu;
// Lo que no se revisa: direcciones web, correos, @menciones y #etiquetas (se tapan con espacios, sin mover posiciones).
const RE_NO = /\b(?:https?:\/\/|www\.)\S+|\b[\w.+-]+@[\w-]+\.[\w.-]+|[@#][\p{L}\p{N}_]+/gu;
const tapar = (t) => t.replace(RE_NO, (m) => ' '.repeat(m.length));

/**
 * Palabras a revisar con su posición: [{ w, i }]. Se saltan las siglas (todo en mayúsculas: ONU, UASD, XIV) y las de
 * una sola letra.
 */
export function palabrasARevisar(texto) {
  const out = [];
  for (const m of tapar(String(texto ?? '')).matchAll(RE_PALABRA)) {
    const w = m[0];
    if (w.length < 2) continue;
    if (w === w.toUpperCase() && w !== w.toLowerCase()) continue; // sigla o número romano
    out.push({ w, i: m.index });
  }
  return out;
}

/** Distancia de edición (Levenshtein) acotada, para ordenar sugerencias. */
function distancia(a, b) {
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/**
 * Cómo suena una palabra en el español de aquí (seseo y yeísmo): c/z/s, b/v, ll/y, h muda, g/j ante e, i; qu/c/k.
 * «proseso» y «proceso» suenan igual; «poseso», no.
 */
export function sonido(w) {
  return normalizar(w).replace(/ü/g, 'u').replace(/qu(?=[ei])/g, 'k').replace(/c(?=[ei])/g, 's').replace(/[cq]/g, 'k')
    .replace(/z/g, 's').replace(/x/g, 'ks').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/g(?=[ei])/g, 'j')
    .replace(/gu(?=[ei])/g, 'g').replace(/h/g, '').replace(/(.)\1+/g, '$1');
}

/**
 * Ordena las sugerencias de nspell: primero las que solo difieren en tildes o mayúsculas («tambien» → «también»
 * antes que «cambien»), luego las que suenan igual («proseso» → «proceso» antes que «poseso»), después por distancia
 * de edición; conserva el orden de nspell entre empates. Máximo `max`.
 */
export function ordenarSugerencias(w, sugerencias, max = 6) {
  const nw = normalizar(w), sw = sonido(w);
  return sugerencias
    .map((s, k) => ({ s, k, tipo: normalizar(s) === nw ? 0 : sonido(s) === sw ? 1 : 2, d: distancia(normalizar(s), nw) }))
    .sort((a, b) => a.tipo - b.tipo || a.d - b.d || a.k - b.k)
    .slice(0, max).map((x) => x.s);
}

/**
 * Revisa un texto con un corrector nspell ya cargado. `ignorar`: Set de palabras (en minúsculas) que no se marcan.
 * @returns { dudas: [{ w, i }], palabras, distintas } (distintas = palabras dudosas sin repetir)
 */
export function revisar(sp, texto, { ignorar = new Set() } = {}) {
  const ps = palabrasARevisar(texto); const cache = new Map(); const dudas = [];
  for (const p of ps) {
    const k = p.w;
    if (!cache.has(k)) cache.set(k, ignorar.has(k.toLowerCase()) || sp.correct(k));
    if (!cache.get(k)) dudas.push(p);
  }
  return { dudas, palabras: ps.length, distintas: new Set(dudas.map((d) => d.w.toLowerCase())).size };
}

/**
 * Confusiones frecuentes que el corrector ortográfico no puede ver (las dos formas existen). Avisos opcionales y
 * desactivados de serie (§9.7): pequeños y conservadores, solo informan.
 */
// \b no sirve con tildes («qué», «allá»): los bordes de palabra se miran con \p{L}.
const palabras = (alt) => new RegExp(`(?<![\\p{L}])(?:${alt})(?![\\p{L}])`, 'giu');
export const CONFUSIONES = [
  { re: palabras('haber|a ver'), nota: '«haber» (verbo: «va a haber examen») o «a ver» (de ver: «a ver si llego»).' },
  { re: palabras('hecho|echo|hechos|echos'), nota: '«hecho» (de hacer) o «echo» (de echar).' },
  { re: palabras('hay|ahí|ay'), nota: '«hay» (de haber), «ahí» (lugar) o «ay» (queja).' },
  { re: palabras('halla|haya|allá|aya'), nota: '«halla» (de hallar), «haya» (de haber), «allá» (lugar) o «aya» (niñera).' },
  { re: palabras('vaya|valla|baya'), nota: '«vaya» (de ir), «valla» (cerca, cartel) o «baya» (fruto).' },
  { re: palabras('sino|si no'), nota: '«sino» (contraste: «no es caro, sino barato») o «si no» (condición: «si no llueve»).' },
  { re: palabras('porque|por qué|porqué|por que'), nota: '«porque» (causa), «por qué» (pregunta), «el porqué» (el motivo) o «por que» (por el que).' },
  { re: palabras('tuvo|tubo'), nota: '«tuvo» (de tener) o «tubo» (cilindro hueco).' },
  { re: palabras('aun|aún'), nota: '«aún» (todavía) o «aun» (incluso).' },
  { re: palabras('mas'), nota: '«más» (cantidad) o «mas» (pero, poco usado).' },
];

/** Avisos de confusión: [{ i, len, w, nota }] ordenados por posición. */
export function avisosConfusion(texto) {
  const t = tapar(String(texto ?? '')); const out = [];
  for (const c of CONFUSIONES) for (const m of t.matchAll(c.re)) out.push({ i: m.index, len: m[0].length, w: m[0], nota: c.nota });
  return out.sort((a, b) => a.i - b.i);
}

/** Diccionario personal: texto (una palabra por línea) ↔ lista limpia, sin repetidas ni espacios. */
export function leerDiccionario(texto) {
  return [...new Set(String(texto ?? '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && /^\p{L}+(?:['’-]\p{L}+)*$/u.test(l)))];
}
export const escribirDiccionario = (palabras) => `# Diccionario personal de Mi Uni: una palabra por línea\n${[...palabras].sort((a, b) => a.localeCompare(b, 'es')).join('\n')}\n`;
