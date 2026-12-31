// Extraer texto de .txt, .md y .docx (INSTRUCTIONS 3.1). Sin DOM (vale en workers y en Node). El PDF va aparte, en
// engines/pdf/texto.js, porque solo engines/pdf puede usar pdf.js (ADR-010).
import { readZip } from '../../core/zip.js';

export const TIPOS_TEXTO = '.txt,.md,.markdown,.docx,.pdf,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function tipoDeArchivo(nombre = '', mime = '') {
  const n = nombre.toLowerCase();
  if (n.endsWith('.docx') || /wordprocessingml/.test(mime)) return 'docx';
  if (n.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (/\.(md|markdown)$/.test(n) || mime === 'text/markdown') return 'md';
  if (n.endsWith('.txt') || mime.startsWith('text/')) return 'txt';
  return null;
}

/** Bytes → texto: UTF-8 (con o sin BOM) y, si no es UTF-8 válido, Windows-1252 (el «ANSI» del Bloc de notas). */
export function decodificar(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\ufeff/, ''); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/** Markdown → texto que se lee: sin marcas de título, énfasis, enlaces, imágenes, código ni HTML. */
export function textoDeMarkdown(md) {
  return md
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '') // bloques de código
    .replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>\n]+>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '')
    .replace(/^ {0,3}#{1,6}\s+/gm, '').replace(/^ {0,3}>\s?/gm, '').replace(/^ {0,3}([-*+]|\d+[.)])\s+/gm, '')
    .replace(/^ {0,3}([-*_])(\s*\1){2,}\s*$/gm, '').replace(/^\|?[\s:|-]+\|[\s:|-]*$/gm, '').replace(/\|/g, ' ')
    .replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(\*|_)(\S(?:.*?\S)?)\1/g, '$2').replace(/`([^`]+)`/g, '$1').replace(/~~(.+?)~~/g, '$1');
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const entidades = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));

/**
 * document.xml de un .docx → texto, un párrafo por línea. Cuenta el texto visible: w:t, tabulaciones y saltos;
 * no cuenta lo borrado con control de cambios (w:delText) ni los códigos de campo (w:instrText).
 */
export function textoDeDocumentXml(xml) {
  const sinBorrado = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/g, '');
  const out = [];
  for (const p of sinBorrado.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)) {
    const cuerpo = p[1] || ''; let linea = '';
    for (const m of cuerpo.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>|<w:noBreakHyphen\/>/g)) {
      if (m[1] != null) linea += entidades(m[1]);
      else if (m[2] === 'tab') linea += '\t';
      else if (m[2]) linea += '\n';
      else linea += '-';
    }
    out.push(linea);
  }
  return out.join('\n');
}

/** Archivo (Blob/File) → { texto, tipo, avisos[] }. Los PDF los resuelve engines/pdf/texto.js. */
export async function extraerTexto(file, nombre = file.name || '') {
  const tipo = tipoDeArchivo(nombre, file.type || '');
  if (tipo === 'txt') return { tipo, texto: decodificar(new Uint8Array(await file.arrayBuffer())), avisos: [] };
  if (tipo === 'md') return { tipo, texto: textoDeMarkdown(decodificar(new Uint8Array(await file.arrayBuffer()))), avisos: [] };
  if (tipo === 'docx') {
    let entradas;
    try { entradas = await readZip(file); } catch { throw Object.assign(new Error('No parece un .docx válido.'), { code: 'TEXTO_DOCX' }); }
    const doc = entradas.find((e) => e.name === 'word/document.xml');
    if (!doc) throw Object.assign(new Error('No parece un .docx válido (falta word/document.xml).'), { code: 'TEXTO_DOCX' });
    const texto = textoDeDocumentXml(decodificar(new Uint8Array(await (await doc.blob()).arrayBuffer())));
    const avisos = entradas.some((e) => /^word\/(footnotes|endnotes)\.xml$/.test(e.name)) ? ['Las notas al pie y al final no se cuentan (Word las cuenta solo si marcas «Incluir cuadros de texto, notas al pie y notas al final»).'] : [];
    return { tipo, texto, avisos };
  }
  throw Object.assign(new Error('Ese tipo de archivo no se puede leer aquí. Usa .txt, .md, .docx o .pdf.'), { code: 'TEXTO_TIPO' });
}
