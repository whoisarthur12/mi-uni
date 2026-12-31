// Envoltorio de citeproc-js (ADR-008). Lógica pura: corre igual en el worker y en Node, sin red ni DOM.
import CSL from '../../vendor/citeproc-2.4.63/citeproc.mjs';

/**
 * Motor de un estilo. `locales`: { 'es-ES': xml, 'en-US': xml }. Los ítems se cambian con ponerItems().
 * Crear el motor cuesta 0,5–1,3 s (S5): se crea una vez por estilo y se reutiliza.
 */
export function crearMotor({ styleXml, locales, lang = 'es-ES' }) {
  let porId = new Map();
  const sys = {
    retrieveLocale: (l) => locales[l] || locales[String(l).split('-')[0]] || locales['en-US'],
    retrieveItem: (id) => porId.get(String(id)),
  };
  const motor = new CSL.Engine(sys, styleXml, lang, true);
  motor.setOutputFormat('html');
  return {
    /** Cambia la lista de fuentes (en el orden en que se citan, que importa en IEEE y Vancouver). */
    ponerItems(items) {
      porId = new Map(items.map((it) => [String(it.id), it]));
      motor.updateItems([...porId.keys()]);
    },
    /** Bibliografía ordenada según el estilo: [{ id, html }]. */
    bibliografia() {
      if (!porId.size) return [];
      const [meta, entradas] = motor.makeBibliography();
      return entradas.map((html, i) => ({ id: meta.entry_ids[i][0], html: html.trim() }));
    },
    /** Cita en el texto: parentética «(Pérez, 2010, p. 12)» o narrativa «Pérez (2010, p. 12)». */
    cita(id, { narrativa = false, localizador, etiqueta = 'page' } = {}) {
      const item = { id: String(id), ...(localizador ? { locator: String(localizador), label: etiqueta } : {}) };
      if (!narrativa) return motor.makeCitationCluster([item]);
      const autor = motor.makeCitationCluster([{ ...item, 'author-only': true }]);
      const resto = motor.makeCitationCluster([{ ...item, 'suppress-author': true }]);
      return autor && !/^\[?\d/.test(resto) ? `${autor} ${resto}` : motor.makeCitationCluster([item]); // estilos numéricos: no hay narrativa
    },
  };
}

// ---------- Del HTML de citeproc a texto, Markdown y trozos con formato ----------
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', '#38': '&', '#39': "'" };
export const desentidad = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (ENTIDADES[e.toLowerCase()]) return ENTIDADES[e.toLowerCase()];
  if (/^#x/i.test(e)) return String.fromCodePoint(parseInt(e.slice(2), 16));
  if (/^#\d/.test(e)) return String.fromCodePoint(Number(e.slice(1)));
  return m;
});

/**
 * Trozos de una entrada: [{ t, i, b, sup, sub }]. Solo se reconocen las etiquetas de formato de citeproc; el resto se
 * ignora (queda su texto). Los bloques de IEEE («[1]» + texto) se separan con un tabulador.
 */
export function trozos(html) {
  const out = []; const pila = { i: 0, b: 0, sup: 0, sub: 0 };
  const re = /<(\/?)([a-z]+)([^>]*)>|([^<]+)/gi; let m;
  while ((m = re.exec(html))) {
    // Los saltos de línea entre los <div> de citeproc no son texto.
    if (m[4] != null) { if (/^\s*\n\s*$/.test(m[4])) continue; const t = desentidad(m[4]); if (t) out.push({ t, i: pila.i > 0, b: pila.b > 0, sup: pila.sup > 0, sub: pila.sub > 0 }); continue; }
    const cierra = m[1] === '/'; const tag = m[2].toLowerCase();
    if (tag === 'i' || tag === 'em') pila.i += cierra ? -1 : 1;
    else if (tag === 'b' || tag === 'strong') pila.b += cierra ? -1 : 1;
    else if (tag === 'sup' || tag === 'sub') pila[tag] += cierra ? -1 : 1;
    else if (tag === 'span' && /font-style:\s*italic/.test(m[3])) pila.i += 1; // citeproc no lo usa con setOutputFormat('html'), por si acaso
    else if (tag === 'div' && !cierra && /csl-right-inline/.test(m[3]) && out.length) out.push({ t: '\t' });
  }
  return out;
}

// En texto plano, los ordinales voladitos de citeproc («6.<sup>a</sup>») pasan a ª y º.
const plano = (x) => (x.t === '\t' ? ' ' : x.sup && x.t === 'a' ? 'ª' : x.sup && x.t === 'o' ? 'º' : x.t);
export const aTexto = (html) => trozos(html).map(plano).join('').replace(/[ \u00a0]+/g, (s) => (s.includes('\u00a0') ? '\u00a0' : ' ')).trim();
export const aMarkdown = (html) => trozos(html).map((x) => {
  if (x.t === '\t' || x.sup) return plano(x);
  const t = x.t.replace(/([\\*_[\]`])/g, '\\$1');
  return x.i && t.trim() ? t.replace(/^(\s*)(.*?)(\s*)$/s, '$1*$2*$3') : t;
}).join('').trim();
