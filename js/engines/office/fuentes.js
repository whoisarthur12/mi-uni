// Fuentes de Office → equivalentes libres (ADR-023). «Métrica» = mismas medidas de cada letra, así el texto
// ocupa lo mismo que en Word; «parecida» = otra fuente del mismo estilo (puede mover saltos de línea).
const V = 'js/vendor/fuentes-office-ubuntu24.04';
const LIB = (n) => ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) => `${V}/Liberation${n}-${s}.ttf`);
export const FAMILIAS = {
  'Liberation Serif': { archivos: LIB('Serif') },
  'Liberation Sans': { archivos: LIB('Sans') },
  'Liberation Mono': { archivos: LIB('Mono') },
  Carlito: { archivos: ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) => `${V}/Carlito-${s}.ttf`) },
  Caladea: { archivos: ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) => `${V}/Caladea-${s}.ttf`) },
  'EB Garamond': { archivos: ['Regular', 'Bold', 'Italic'].map((s) => `${V}/EBGaramond12-${s}.otf`) },
};
// Altura de línea «sencilla» como la calcula Word: ascendente + descendente (+ interlineado externo), en em.
// Para las fuentes de métrica compatible son las de la fuente original de Microsoft (TNR, Arial, Courier New,
// Calibri, Cambria); para Garamond es una estimación (EB Garamond no es de métrica compatible).
export const METRICAS = {
  'Liberation Serif': { asc: 0.891, desc: 0.216, gap: 0.042 },
  'Liberation Sans': { asc: 0.905, desc: 0.212, gap: 0.033 },
  'Liberation Mono': { asc: 0.833, desc: 0.300, gap: 0 },
  Carlito: { asc: 0.952, desc: 0.269, gap: 0 },
  Caladea: { asc: 0.950, desc: 0.222, gap: 0 },
  'EB Garamond': { asc: 0.860, desc: 0.265, gap: 0 },
};
export const metrica = (familia) => { const m = METRICAS[familia] || METRICAS['Liberation Serif']; return { ...m, linea: m.asc + m.desc + m.gap }; };
export const FAMILIA_EMOJI = 'Noto Color Emoji';
export const ARCHIVO_EMOJI = `${V}/NotoColorEmoji.ttf`;

const TABLA = [
  [/^(times( new roman)?|liberation serif|tinos|nimbus roman.*|thorndale.*)$/i, 'Liberation Serif', 'métrica'],
  [/^(arial( mt)?|helvetica( neue)?|liberation sans|arimo|nimbus sans.*|albany.*)$/i, 'Liberation Sans', 'métrica'],
  [/^(courier( new)?|liberation mono|cousine|nimbus mono.*)$/i, 'Liberation Mono', 'métrica'],
  [/^(calibri|carlito)$/i, 'Carlito', 'métrica'],
  [/^(cambria( math)?|caladea)$/i, 'Caladea', 'métrica'],
  [/garamond/i, 'EB Garamond', 'parecida'],
  [/^(calibri light|aptos.*|segoe ui.*|candara|corbel|gill sans.*|century gothic|trebuchet ms|verdana|tahoma|lato|open sans|roboto.*|montserrat|poppins|raleway|nunito.*|source sans.*|franklin gothic.*|myriad.*|futura.*|avenir.*)$/i, 'Carlito', 'parecida'],
  [/^(consolas|lucida console|menlo|monaco|source code.*|fira (code|mono))$/i, 'Liberation Mono', 'parecida'],
  [/^(georgia|book antiqua|palatino.*|bookman.*|constantia|century( schoolbook)?|baskerville.*|didot|bodoni.*|merriweather|lora|playfair.*|libre baskerville)$/i, 'Liberation Serif', 'parecida'],
];
/** Familia libre para un nombre de fuente de Office: { familia, tipo: 'métrica'|'parecida'|'sustituida' }. */
export function familiaDe(nombre) {
  const n = String(nombre || '').trim();
  for (const [re, fam, tipo] of TABLA) if (re.test(n)) return { familia: fam, tipo };
  // Sin equivalente conocido: con serifa si el nombre lo sugiere; si no, sin serifa.
  return { familia: /serif|roman|antiqua|times|book|old|garamond|mincho|song/i.test(n) && !/sans/i.test(n) ? 'Liberation Serif' : 'Liberation Sans', tipo: 'sustituida' };
}
/** Texto para el usuario: «Garamond → EB Garamond (parecida)», sin repetir. */
export function sustituciones(nombres) {
  const out = new Map();
  for (const n of nombres) { if (!n) continue; const f = familiaDe(n); if (f.familia.toLowerCase() !== n.toLowerCase()) out.set(n, `${n} → ${f.familia}${f.tipo === 'métrica' ? ' (mismas medidas)' : f.tipo === 'parecida' ? ' (parecida)' : ' (sin equivalente: otra fuente)'}`); }
  return [...out.values()];
}
