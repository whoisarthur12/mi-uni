// Texto de un PDF con pdf.js para el Contador (INSTRUCTIONS 3.1). Reconstruye líneas y párrafos con la posición de cada
// trozo: un salto vertical mayor que 1,5 veces la altura de la línea abre párrafo. Une las palabras cortadas con guion
// a final de línea («pala-\nbra» → «palabra»). Un PDF escaneado no tiene texto: se avisa.
import { abrirPdfjs } from './motores.js';

/** Trozos de una página ({ str, x, y, alto, eol }) → líneas de texto con un hueco «\n\n» entre párrafos. */
export function textoDePagina(trozos) {
  const lineas = []; let actual = null;
  for (const t of trozos) {
    if (!actual || Math.abs(t.y - actual.y) > Math.max(2, t.alto * 0.5)) { actual = { y: t.y, alto: t.alto || 10, texto: '' }; lineas.push(actual); }
    actual.texto += t.str;
    if (t.eol) actual = null;
  }
  let out = ''; let prev = null;
  for (const l of lineas) {
    const s = l.texto.replace(/\s+/g, ' ').trim();
    if (!s) continue;
    if (prev) {
      const hueco = Math.abs(prev.y - l.y);
      if (hueco > 1.5 * Math.max(prev.alto, l.alto) * 1.15) out += '\n\n';
      else if (/\p{L}-$/u.test(out)) out = out.slice(0, -1);
      else out += ' ';
    }
    out += s; prev = l;
  }
  return out;
}

/** PDF (bytes) → { texto, paginas, sinTexto }. password: la de apertura, si el usuario la dio. */
export async function textoDePdf(bytes, { password, signal, alAvanzar = () => {} } = {}) {
  const task = await abrirPdfjs(bytes.slice(), password ? { password } : {});
  try {
    const doc = await task.promise;
    const partes = []; let conTexto = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) throw Object.assign(new Error('Cancelado.'), { name: 'AbortError' });
      const p = await doc.getPage(n);
      const c = await p.getTextContent();
      const t = textoDePagina(c.items.filter((i) => 'str' in i).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], alto: i.height || Math.abs(i.transform[3]) || 10, eol: !!i.hasEOL })));
      if (t.trim()) conTexto++;
      partes.push(t); p.cleanup();
      alAvanzar({ pagina: n, total: doc.numPages });
    }
    return { texto: partes.filter((x) => x.trim()).join('\n\n'), paginas: doc.numPages, sinTexto: conTexto === 0 };
  } catch (e) {
    if (e?.name === 'PasswordException') throw Object.assign(new Error('Este PDF pide contraseña para abrirse.'), { code: 'PDF_CONTRASENA' });
    throw e;
  } finally { task.destroy().catch(() => {}); }
}
