// .docx de la bibliografía (CONTEXT §9.6), escrito a mano como el de Portadas: un párrafo por referencia, con sangría
// francesa de 1,27 cm (APA, MLA, Chicago) y las cursivas del estilo como formato real de Word.
import { buildZip, crc32 } from '../../core/zip.js';
import { trozos } from './cite.js';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const PAPEL = { carta: [12240, 15840], a4: [11906, 16838] };
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function corridas(html) {
  return trozos(html).map((x) => {
    if (x.t === '\t') return '<w:r><w:tab/></w:r>';
    const rpr = (x.i ? '<w:i/><w:iCs/>' : '') + (x.b ? '<w:b/><w:bCs/>' : '') + (x.sup ? '<w:vertAlign w:val="superscript"/>' : x.sub ? '<w:vertAlign w:val="subscript"/>' : '');
    return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(x.t)}</w:t></w:r>`;
  }).join('');
}

/**
 * @param o.titulo «Referencias», «Obras citadas»…
 * @param o.entradas [html] en el orden del estilo
 * @param o.estilo { sangria, numerico, interlineado }
 * @param o.formato { fuente, tamanoPt, papel, margenCm }
 */
export function docxDeBibliografia({ titulo, entradas, estilo, formato = {} }) {
  const fuente = esc(formato.fuente || 'Times New Roman');
  const sz = Math.round((formato.tamanoPt || 12) * 2);
  const linea = Math.round(240 * (estilo.interlineado || 1));
  const [w, hh] = PAPEL[formato.papel] || PAPEL.carta;
  const m = Math.round(((formato.margenCm || 2.54) / 2.54) * 1440);
  const sangria = estilo.sangria || estilo.numerico ? '<w:ind w:left="720" w:hanging="720"/>' : '';
  const tabs = estilo.numerico ? '<w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs>' : '';
  const despues = estilo.interlineado >= 2 ? 0 : 120;
  const cuerpo = `<w:p><w:pPr>${despues ? '<w:spacing w:after="240"/>' : ''}<w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:bCs/></w:rPr><w:t>${esc(titulo)}</w:t></w:r></w:p>`
    + entradas.map((h) => `<w:p><w:pPr>${tabs}<w:spacing w:after="${despues}"/>${sangria}</w:pPr>${corridas(h)}</w:p>`).join('');
  const documento = `${XML}<w:document ${NS}><w:body>${cuerpo}<w:sectPr><w:pgSz w:w="${w}" w:h="${hh}"/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const estilos = `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${fuente}" w:hAnsi="${fuente}" w:eastAsia="${fuente}" w:cs="${fuente}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:lang w:val="es-DO" w:eastAsia="es-DO" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>`
    + `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${linea}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
  const tipos = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  const rels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRels = `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const enc = (s) => new TextEncoder().encode(s);
  const parte = (name, s) => { const b = enc(s); return { name, blob: new Blob([b]), crc32: crc32(b) }; };
  return new Blob([buildZip([parte('[Content_Types].xml', tipos), parte('_rels/.rels', rels), parte('word/document.xml', documento), parte('word/_rels/document.xml.rels', docRels), parte('word/styles.xml', estilos)])],
    { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
