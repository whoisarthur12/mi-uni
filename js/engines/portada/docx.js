// .docx editable de la portada (CONTEXT §9.5), escrito a mano en WordprocessingML (ECMA-376) y empaquetado con
// core/zip.js. Sin dependencias: una portada necesita párrafos, un encabezado con número de página y, a veces, una
// imagen; la librería `docx` (~1 MB) no aporta nada más aquí. Cada párrafo de la maqueta es un párrafo de Word:
// Word parte las líneas por su cuenta y el estudiante puede editar el texto, la fuente o el tamaño sin romper nada.
import { buildZip, crc32 } from '../../core/zip.js';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const NS_DIBUJO = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const tw = (pt) => Math.round(pt * 20); // puntos → twips
const emu = (pt) => Math.round(pt * 12700); // puntos → EMU
export const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function parrafo(e, m, imagen) {
  const jc = e.alinear === 'izquierda' ? 'left' : 'center';
  if (e.tipo === 'logo') {
    return `<w:p><w:pPr><w:spacing w:before="${tw(e.antes)}" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>`
      + `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(e.ancho)}" cy="${emu(e.alto)}"/><wp:docPr id="1" name="Logo"/>`
      + '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>'
      + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'
      + `<pic:nvPicPr><pic:cNvPr id="1" name="logo.${imagen.ext}"/><pic:cNvPicPr/></pic:nvPicPr>`
      + '<pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(e.ancho)}" cy="${emu(e.alto)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
      + '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }
  const rpr = (e.negrita ? '<w:b/><w:bCs/>' : '') + (e.tam !== m.tamano ? `<w:sz w:val="${Math.round(e.tam * 2)}"/><w:szCs w:val="${Math.round(e.tam * 2)}"/>` : '');
  return `<w:p><w:pPr><w:spacing w:before="${tw(e.antes)}" w:after="0"/><w:jc w:val="${jc}"/>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}</w:pPr>`
    + `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(e.texto)}</w:t></w:r></w:p>`;
}

/**
 * @param maqueta resultado de maquetar()
 * @param o.logo { bytes: Uint8Array, tipo: 'png'|'jpeg' } si la maqueta lleva logo
 * @param o.titulo, o.autor para las propiedades del documento
 * @returns Blob del .docx
 */
export function docxDePortada(maqueta, { logo = null, titulo = '', autor = '' } = {}) {
  const m = maqueta;
  const conLogo = m.elementos.some((e) => e.tipo === 'logo') && logo?.bytes;
  const imagen = conLogo ? { ext: logo.tipo === 'jpeg' ? 'jpeg' : 'png' } : null;
  const fuente = esc(m.fuente);
  const linea = Math.round(240 * m.interlineado);
  const margen = tw(m.margen);
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');

  const tipos = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + (imagen ? `<Default Extension="${imagen.ext}" ContentType="image/${imagen.ext}"/>` : '')
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
    + (m.numeroPagina ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : '')
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
  const rels = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>';
  const docRels = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rIdEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '<Relationship Id="rIdAjustes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
    + (m.numeroPagina ? '<Relationship Id="rIdEncabezado" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' : '')
    + (imagen ? `<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.${imagen.ext}"/>` : '')
    + '</Relationships>';
  const estilos = XML + `<w:styles ${NS}><w:docDefaults>`
    + `<w:rPrDefault><w:rPr><w:rFonts w:ascii="${fuente}" w:hAnsi="${fuente}" w:eastAsia="${fuente}" w:cs="${fuente}"/><w:sz w:val="${Math.round(m.tamano * 2)}"/><w:szCs w:val="${Math.round(m.tamano * 2)}"/><w:lang w:val="es-DO" w:eastAsia="es-DO" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>`
    + `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${linea}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Encabezado"><w:name w:val="header"/><w:basedOn w:val="Normal"/></w:style></w:styles>';
  const ajustesDoc = XML + `<w:settings ${NS}><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  const encabezado = XML + `<w:hdr ${NS}><w:p><w:pPr><w:pStyle w:val="Encabezado"/><w:spacing w:line="240" w:lineRule="auto"/><w:jc w:val="right"/></w:pPr>`
    + '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>';
  const sect = `<w:sectPr>${m.numeroPagina ? '<w:headerReference w:type="default" r:id="rIdEncabezado"/>' : ''}`
    + `<w:pgSz w:w="${tw(m.pagina.ancho)}" w:h="${tw(m.pagina.alto)}"/><w:pgMar w:top="${margen}" w:right="${margen}" w:bottom="${margen}" w:left="${margen}" w:header="720" w:footer="720" w:gutter="0"/><w:cols w:space="720"/></w:sectPr>`;
  const cuerpo = m.elementos.filter((e) => e.tipo === 'texto' || imagen).map((e) => parrafo(e, m, imagen)).join('');
  const documento = XML + `<w:document ${NS} ${NS_DIBUJO}><w:body>${cuerpo || '<w:p/>'}${sect}</w:body></w:document>`;
  const core = XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:title>${esc(titulo)}</dc:title><dc:creator>${esc(autor)}</dc:creator><dc:language>es-DO</dc:language>`
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${ahora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${ahora}</dcterms:modified></cp:coreProperties>`;
  const app = XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Mi Uni</Application></Properties>';

  const parte = (name, bytes) => ({ name, blob: new Blob([bytes]), crc32: crc32(bytes) });
  const b = (s) => new TextEncoder().encode(s);
  const partes = [
    parte('[Content_Types].xml', b(tipos)), parte('_rels/.rels', b(rels)),
    parte('word/document.xml', b(documento)), parte('word/_rels/document.xml.rels', b(docRels)),
    parte('word/styles.xml', b(estilos)), parte('word/settings.xml', b(ajustesDoc)),
    parte('docProps/core.xml', b(core)), parte('docProps/app.xml', b(app)),
  ];
  if (m.numeroPagina) partes.push(parte('word/header1.xml', b(encabezado)));
  if (imagen) partes.push(parte(`word/media/logo.${imagen.ext}`, logo.bytes));
  return new Blob([buildZip(partes)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
