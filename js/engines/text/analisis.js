// Análisis de un texto para el Contador (CONTEXT §9.8). Lógica pura (worker y Node). Fórmulas y fuentes: docs/contador.md.
import { limpiar, parrafos, palabrasWord, tokens, oraciones, silabas, normalizar, esPalabraConLetras } from './texto.js';

// Palabras vacías del español: artículos, preposiciones, pronombres, conjunciones, formas muy frecuentes de ser/estar/
// haber/tener/hacer y adverbios comunes. Se comparan normalizadas (sin tildes).
export const VACIAS = new Set(normalizar(`a al algo algun alguna algunas alguno algunos ante antes aquel aquella aquellas aquello aquellos aqui asi aun
aunque bajo bien cada casi como con contra cual cuales cualquier cuando cuanto de del desde donde dos e el ella ellas ello ellos en entre era eran
eres es esa esas ese eso esos esta estaba estaban estado estamos estan estar estas este esto estos estoy fue fueron fui ha habia habian haber
habra hace hacen hacer hacia han has hasta hay he la las le les lo los mas me mi mis mientras mismo mucho muchos muy nada ni no nos nosotros
nuestra nuestro o os otra otras otro otros para pero poco por porque pues que quien quienes se sea sean segun ser si sido siempre sin sino sobre
son soy su sus tambien tan tanto te tenemos tener tengo tiene tienen todo todos tras tu tus u un una unas uno unos usted ustedes va van vez y ya yo
cual cuya cuyo dentro durante esto luego mediante pueden puede sera seran sus tal tales tampoco vamos vosotros ademas cosa solo`).split(/\s+/));

// Muletillas y fórmulas de relleno frecuentes en trabajos y exposiciones (orientativo; se pueden quitar del informe).
export const MULETILLAS = ['o sea', 'bueno', 'pues', 'entonces', 'básicamente', 'en realidad', 'realmente', 'digamos', 'de alguna manera',
  'en cierto modo', 'cabe destacar', 'cabe mencionar', 'cabe señalar', 'es importante mencionar', 'es importante destacar', 'a nivel de',
  'en base a', 'de cierta forma', 'por así decirlo', 'como tal', 'en sí', 'tipo', 'literalmente', 'obviamente', 'evidentemente',
  'sin lugar a dudas', 'hoy en día', 'a lo largo de la historia', 'desde tiempos inmemoriales', 'en el presente trabajo'];

/**
 * Legibilidad (docs/contador.md):
 *  - Flesch-Szigriszt / INFLESZ (Barrio-Cantalejo et al., 2008): 206,835 − 62,3 · sílabas/palabras − palabras/frases.
 *  - Fernández-Huerta (1959) en la forma corregida de Law (2011): 206,84 − 60 · sílabas/palabras − 1,02 · palabras/frases.
 */
export function legibilidad({ palabras, silabas: sil, oraciones: fr }) {
  if (!palabras || !fr) return null;
  const sp = sil / palabras, pf = palabras / fr;
  const inflesz = 206.835 - 62.3 * sp - pf;
  const huerta = 206.84 - 60 * sp - 1.02 * pf;
  return { inflesz: redondear(inflesz), grado: gradoInflesz(inflesz), huerta: redondear(huerta), silabasPorPalabra: redondear(sp, 2), palabrasPorOracion: redondear(pf) };
}
const redondear = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

/** Escala INFLESZ (Barrio-Cantalejo et al., 2008, tabla 3). */
export function gradoInflesz(x) {
  if (x < 40) return { nombre: 'Muy difícil', ejemplo: 'textos universitarios y científicos' };
  if (x < 55) return { nombre: 'Algo difícil', ejemplo: 'bachillerato, divulgación científica, prensa especializada' };
  if (x < 65) return { nombre: 'Normal', ejemplo: 'secundaria, prensa general' };
  if (x <= 80) return { nombre: 'Bastante fácil', ejemplo: 'primaria, novelas de éxito' };
  return { nombre: 'Muy fácil', ejemplo: 'primaria, cómics' };
}

/** Palabras por página (orientativo, docs/contador.md): Times New Roman 12 a espacio sencillo en Carta con márgenes de 2,54 cm ≈ 550. */
export const ANCHO_FUENTE = { 'Times New Roman': 1, Georgia: 0.9, Calibri: 0.98, Arial: 0.86 };
export const PAPEL_CM = { carta: [21.59, 27.94], a4: [21, 29.7] };
export function palabrasPorPagina({ fuente = 'Times New Roman', tamano = 12, interlineado = 2, margenCm = 2.54, papel = 'carta' } = {}) {
  const [w, h] = PAPEL_CM[papel] || PAPEL_CM.carta;
  const area = Math.max(1, (w - 2 * margenCm) * (h - 2 * margenCm)) / ((21.59 - 5.08) * (27.94 - 5.08));
  return Math.max(20, Math.round((550 * (ANCHO_FUENTE[fuente] ?? 1) * (12 / tamano) ** 2 * area) / interlineado));
}

/**
 * Análisis completo. opciones: { largaDesde=40 palabras, ventana=30 palabras para repeticiones cercanas, top=15 }.
 * Devuelve conteos, legibilidad, frecuencias, repeticiones cercanas, oraciones largas y muletillas.
 */
export function analizar(texto, { largaDesde = 40, ventana = 30, top = 15 } = {}) {
  const t = limpiar(texto);
  const ps = parrafos(t);
  const os = oraciones(t);
  const tk = tokens(t);
  const conLetras = tk.filter((x) => esPalabraConLetras(x.w));
  let sil = 0; for (const x of conLetras) sil += silabas(x.w);
  const conteos = {
    palabras: palabrasWord(t), palabrasAnalisis: tk.length,
    caracteres: t.replace(/\n/g, '').length, caracteresSinEspacios: t.replace(/\s/g, '').length,
    oraciones: os.length, parrafos: ps.length, silabas: sil,
  };
  // Frecuencias (sin palabras vacías ni números) y repeticiones cercanas.
  const norm = conLetras.map((x) => normalizar(x.w));
  const freq = new Map(); const formas = new Map();
  const ultimo = new Map(); const cercanas = new Map();
  norm.forEach((n, k) => {
    if (VACIAS.has(n) || n.length < 3) return;
    freq.set(n, (freq.get(n) || 0) + 1);
    if (!formas.has(n)) formas.set(n, conLetras[k].w.toLowerCase());
    const u = ultimo.get(n);
    if (u != null && k - u <= ventana) cercanas.set(n, (cercanas.get(n) || 0) + 1);
    ultimo.set(n, k);
  });
  const orden = (m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).slice(0, top).map(([n, c]) => ({ palabra: formas.get(n), veces: c }));
  const largas = [];
  os.forEach((o, k) => { const n = tokens(o).length; if (n >= largaDesde) largas.push({ numero: k + 1, palabras: n, inicio: o.slice(0, 90) }); });
  // Muletillas: se buscan como palabras completas sobre el texto normalizado.
  const plano = ` ${norm.join(' ')} `;
  const mul = [];
  for (const m of MULETILLAS) {
    const re = new RegExp(` ${normalizar(m)} `, 'g'); let c = 0;
    for (let x = re.exec(plano); x; x = re.exec(plano)) { c++; re.lastIndex = x.index + 1; }
    if (c) mul.push({ expresion: m, veces: c });
  }
  mul.sort((a, b) => b.veces - a.veces);
  return {
    conteos,
    legibilidad: legibilidad({ palabras: conLetras.length, silabas: sil, oraciones: os.length }),
    frecuentes: orden(freq), repeticiones: orden(cercanas).map((x) => ({ ...x, veces: x.veces })),
    largas: largas.slice(0, 50), totalLargas: largas.length, muletillas: mul,
  };
}

/** Minutos de lectura y de exposición oral (orientativos, editables: 230 y 140 palabras por minuto por defecto). */
export const minutos = (palabras, ppm) => (ppm > 0 ? palabras / ppm : 0);
