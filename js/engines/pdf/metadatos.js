// Metadatos de un PDF (Caja PDF, CONTEXT §9.3: «ver, editar y limpiar»). Se usa dentro del worker editor.
//  - Diccionario Info: título, autor, asunto, palabras clave, programa que lo creó, programa que lo produjo, fechas.
//  - Datos ocultos: XMP (/Metadata del catálogo y de cualquier objeto: páginas, imágenes…), PieceInfo (datos privados
//    de programas como Illustrator) y LastModified.
// «Limpiar» deja solo lo que el usuario escribió: borra el resto del Info y todos los datos ocultos.

export const CAMPOS = ['Title', 'Author', 'Subject', 'Keywords'];
const OTROS = ['Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped'];

const texto = (L, v) => {
  if (!v) return '';
  if (v instanceof L.PDFString || v instanceof L.PDFHexString) return v.decodeText();
  if (v instanceof L.PDFName) return v.decodeText();
  return String(v);
};

/** «D:20240131143000-04'00'» → ISO (o null). */
export function fechaPdf(s) {
  const m = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Zz+-])?(\d{2})?'?(\d{2})?'?/.exec(String(s || '').trim());
  if (!m) return null;
  const [, a, mes = '01', d = '01', h = '00', mi = '00', se = '00', z, zh = '00', zm = '00'] = m;
  const off = !z || z === 'Z' || z === 'z' ? 'Z' : `${z}${zh}:${zm}`;
  const f = new Date(`${a}-${mes}-${d}T${h}:${mi}:${se}${off}`);
  return Number.isNaN(f.getTime()) ? null : f.toISOString();
}

/** Cuenta los /Metadata (XMP) y /PieceInfo que hay en todo el documento. */
function ocultos(L, pdf) {
  let xmp = 0, piece = 0;
  for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
    const d = obj instanceof L.PDFDict ? obj : obj instanceof L.PDFStream ? obj.dict : null;
    if (!d) continue;
    if (d.has(L.PDFName.of('Metadata'))) xmp++;
    if (d.has(L.PDFName.of('PieceInfo'))) piece++;
  }
  return { xmp, piece };
}

const infoDict = (L, pdf) => {
  const ref = pdf.context.trailerInfo.Info;
  return ref ? pdf.context.lookupMaybe(ref, L.PDFDict) : undefined;
};

/** { campos: { Title, Author, Subject, Keywords }, otros: { Creator, Producer, CreationDate (ISO), ModDate (ISO), … }, xmp, piece, extra: [claves no estándar] } */
export function leerMetadatos(L, pdf) {
  const info = infoDict(L, pdf);
  const campos = {}, otros = {}, extra = [];
  for (const k of CAMPOS) campos[k] = texto(L, info?.lookup(L.PDFName.of(k)));
  for (const k of OTROS) { const v = texto(L, info?.lookup(L.PDFName.of(k))); if (v) otros[k] = /Date$/.test(k) ? (fechaPdf(v) || v) : v; }
  if (info) for (const k of info.keys()) { const n = k.decodeText(); if (!CAMPOS.includes(n) && !OTROS.includes(n)) extra.push(n); }
  return { campos, otros, extra, ...ocultos(L, pdf) };
}

/**
 * Aplica los campos (texto vacío = quitar ese campo). Con `limpiar`, borra además todo lo que no sea un campo:
 * programa, fechas, claves no estándar, XMP, PieceInfo y LastModified. Devuelve lo que se quitó.
 */
export function aplicarMetadatos(L, pdf, { campos = {}, limpiar = false }) {
  let info = infoDict(L, pdf);
  if (!info) { info = pdf.context.obj({}); pdf.context.trailerInfo.Info = pdf.context.register(info); }
  for (const k of CAMPOS) {
    if (!(k in campos)) continue;
    const v = String(campos[k] ?? '').trim();
    if (v) info.set(L.PDFName.of(k), L.PDFHexString.fromText(v)); else info.delete(L.PDFName.of(k));
  }
  const quitado = { info: 0, xmp: 0, piece: 0 };
  if (limpiar) {
    for (const k of info.keys()) if (!CAMPOS.includes(k.decodeText())) { info.delete(k); quitado.info++; }
    for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
      const d = obj instanceof L.PDFDict ? obj : obj instanceof L.PDFStream ? obj.dict : null;
      if (!d) continue;
      const meta = d.get(L.PDFName.of('Metadata'));
      if (meta) { d.delete(L.PDFName.of('Metadata')); quitado.xmp++; if (meta instanceof L.PDFRef) pdf.context.delete(meta); }
      if (d.has(L.PDFName.of('PieceInfo'))) { d.delete(L.PDFName.of('PieceInfo')); quitado.piece++; }
      if (d.has(L.PDFName.of('LastModified'))) d.delete(L.PDFName.of('LastModified'));
    }
  }
  // Un Info vacío no aporta nada: se quita del todo.
  if (!info.keys().length) pdf.context.trailerInfo.Info = undefined;
  return quitado;
}
