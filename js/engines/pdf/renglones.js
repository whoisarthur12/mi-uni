// Reparto de palabras en renglones para los PDF de texto (bibliografía, informe del Comparador). Puro, sin pdf-lib.
// Separado de bibliografia.js para que quien solo necesita renglones no cargue citeproc.

/**
 * Reparte las palabras de una entrada en renglones. Puro (sin pdf-lib) para poder probarlo.
 * @param ps palabras(html)
 * @param o { ancho, sangria, numerico, medir(texto, palabra) → pt }
 * @returns [[{ t, x, palabra }]] con x desde el margen izquierdo
 */
export function renglones(ps, { ancho, sangria, numerico, medir }) {
  const lineas = []; let linea = []; let x = 0; let inicio = 0; let espacioPendiente = false; let primera = true;
  const nueva = () => { lineas.push(linea); linea = []; primera = false; x = inicio = sangria; espacioPendiente = false; };
  for (const p of ps) {
    if (p.tab) { if (numerico && primera && x < sangria) x = sangria; else espacioPendiente = true; continue; }
    if (p.espacio) { espacioPendiente = linea.length > 0; continue; }
    let resto = p.t;
    while (resto) {
      const esp = espacioPendiente ? medir(' ', p) : 0;
      const w = medir(resto, p);
      if (x + esp + w <= ancho || (linea.length === 0 && x === inicio && w <= ancho - inicio)) {
        linea.push({ t: resto, x: x + esp, palabra: p }); x += esp + w; espacioPendiente = false; resto = '';
      } else if (linea.length > 0 && w <= ancho - sangria) {
        nueva(); // la palabra entera cabe en el renglón siguiente
      } else {
        // Palabra más larga que el renglón (una URL o un DOI): se corta tras «/», «.» o «-» si se puede; si no, por letras.
        const libre = ancho - x - esp;
        let corte = 0;
        for (let k = 1; k <= resto.length; k++) { if (medir(resto.slice(0, k), p) > libre) break; corte = k; }
        if (corte < 2) { if (linea.length) { nueva(); continue; } corte = Math.max(1, corte); }
        const parte = resto.slice(0, corte); const m = parte.match(/^.*[/.\-_?&=](?=.)/);
        const bueno = m && m[0].length >= corte / 3;
        if (!bueno && linea.length) { nueva(); continue; } // mejor empezar la URL en el renglón siguiente que partirla en «htt|ps»
        const n = bueno ? m[0].length : corte;
        linea.push({ t: resto.slice(0, n), x: x + esp, palabra: p }); resto = resto.slice(n);
        nueva();
      }
    }
  }
  if (linea.length) lineas.push(linea);
  return lineas;
}
