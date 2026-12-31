// XML mínimo para los paquetes de Office (OOXML), sin DOMParser: funciona en workers y en Node.
// Devuelve un árbol { n: nombre con prefijo ('w:p'), a: { atributos }, c: [hijos], t?: texto } donde los
// nodos de texto son { t }. Los documentos de Office son XML bien formado: no se valida, solo se lee.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const des = (s) => (s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m)));

export function leerXml(texto) {
  const raiz = { n: '#doc', a: {}, c: [] }; const pila = [raiz];
  const re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|([^<]+)/g;
  let m;
  while ((m = re.exec(texto))) {
    const cima = pila[pila.length - 1];
    if (m[6] !== undefined) { if (cima.n !== '#doc') cima.c.push({ t: des(m[6]) }); continue; }
    if (m[5] !== undefined) { cima.c.push({ t: m[5] }); continue; }
    if (!m[2]) continue;
    if (m[1]) { if (pila.length > 1) pila.pop(); continue; }
    const a = {};
    if (m[3]) for (const x of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[x[1]] = des(x[2] ?? x[3]);
    const nodo = { n: m[2], a, c: [] };
    cima.c.push(nodo);
    if (!m[4]) pila.push(nodo);
  }
  return raiz.c.find((x) => x.n) || raiz;
}

/** Primer hijo con ese nombre (o null). */
export const hijo = (nodo, n) => nodo?.c?.find((x) => x.n === n) || null;
/** Todos los hijos con ese nombre. */
export const hijos = (nodo, n) => (nodo?.c || []).filter((x) => x.n === n);
/** Atributo, con o sin prefijo ('w:val' o 'val'). */
export const attr = (nodo, k) => nodo?.a?.[k] ?? nodo?.a?.[k.slice(k.indexOf(':') + 1)];
/** Recorre en profundidad y devuelve los nodos con ese nombre (sin entrar en ellos). */
export function buscar(nodo, n, out = []) {
  for (const x of nodo?.c || []) { if (x.n === n) out.push(x); else if (x.c) buscar(x, n, out); }
  return out;
}
/** Texto concatenado de un nodo. */
export function texto(nodo) {
  if (!nodo) return '';
  if (nodo.t !== undefined) return nodo.t;
  return (nodo.c || []).map(texto).join('');
}
