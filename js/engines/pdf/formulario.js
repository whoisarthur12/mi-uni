// Formularios AcroForm (Caja PDF, CONTEXT §9.3): leer los campos y rellenarlos con @cantoo/pdf-lib, con opción de
// «aplanar» (los valores pasan a ser parte de la página y ya no se pueden editar). Se usa dentro del worker editor.
// XFA (formularios de Adobe LiveCycle) no se puede rellenar con pdf-lib: se detecta y se avisa.
import { caracteresInvalidos } from './estampar.js';

const TIPOS = [
  ['PDFTextField', 'texto'], ['PDFCheckBox', 'casilla'], ['PDFRadioGroup', 'radio'],
  ['PDFDropdown', 'desplegable'], ['PDFOptionList', 'lista'], ['PDFSignature', 'firma'], ['PDFButton', 'boton'],
];
const tipoDe = (L, f) => (TIPOS.find(([c]) => L[c] && f instanceof L[c]) || [null, 'otro'])[1];

/** «datos_personales.nombre_completo» → «Nombre completo» (la etiqueta que ve el usuario si el campo no trae otra). */
export function etiquetaCampo(nombre, alterno) {
  const t = String(alterno || '').trim();
  if (t) return t.slice(0, 120);
  const ultimo = String(nombre).split('.').pop().replace(/[_-]+/g, ' ').replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚÑ])/g, '$1 $2').trim();
  return ultimo ? ultimo[0].toUpperCase() + ultimo.slice(1).toLowerCase() : 'Campo sin nombre';
}

const pagDe = (pdf, f) => {
  const refs = pdf.getPages().map((p) => p.ref);
  for (const w of f.acroField.getWidgets()) { const i = refs.findIndex((r) => r === w.P()); if (i >= 0) return i; }
  // Sin /P en el widget: se busca el widget en las anotaciones de cada página.
  const ws = new Set(f.acroField.getWidgets().map((w) => w.dict));
  for (const [i, p] of pdf.getPages().entries()) { const an = p.node.Annots(); if (an && an.asArray().some((r) => ws.has(pdf.context.lookup(r)))) return i; }
  return null;
};

/** Campos del formulario: [{ nombre, etiqueta, tipo, valor, opciones?, multilinea?, max?, soloLectura, pagina }]. */
export function listarCampos(L, pdf) {
  const cat = pdf.catalog.lookupMaybe(L.PDFName.of('AcroForm'), L.PDFDict);
  const xfa = !!cat?.get(L.PDFName.of('XFA'));
  let campos = [];
  try { campos = pdf.getForm().getFields(); } catch { campos = []; }
  const out = campos.map((f) => {
    const tipo = tipoDe(L, f);
    const nombre = f.getName();
    const tu = f.acroField.dict.lookupMaybe(L.PDFName.of('TU'), L.PDFString, L.PDFHexString)?.decodeText?.();
    const c = { nombre, etiqueta: etiquetaCampo(nombre, tu), tipo, soloLectura: f.isReadOnly(), pagina: pagDe(pdf, f) };
    try {
      if (tipo === 'texto') { c.valor = f.getText() || ''; c.multilinea = f.isMultiline(); const m = f.getMaxLength(); if (m) c.max = m; }
      else if (tipo === 'casilla') c.valor = f.isChecked();
      else if (tipo === 'radio') { c.opciones = f.getOptions(); c.valor = f.getSelected() || ''; }
      else if (tipo === 'desplegable' || tipo === 'lista') { c.opciones = f.getOptions(); c.valor = f.getSelected(); c.multiple = tipo === 'lista' ? f.isMultiselect() : false; if (tipo === 'desplegable') c.editable = f.isEditable(); }
    } catch { c.soloLectura = true; }
    return c;
  });
  return { xfa, campos: out };
}

/**
 * Rellena con `valores` ({ nombre: valor }) y regenera las apariencias con `font` (Helvetica estándar).
 * Lanza { code: 'TEXTO' } si un texto lleva caracteres que la fuente no escribe. Con `aplanar`, los campos pasan a
 * ser contenido de la página. Devuelve el número de campos cambiados.
 */
export function rellenar(L, pdf, valores, { aplanar = false, font }) {
  const form = pdf.getForm();
  let cambiados = 0;
  for (const [nombre, v] of Object.entries(valores || {})) {
    let f; try { f = form.getField(nombre); } catch { continue; }
    if (f.isReadOnly()) continue;
    const tipo = tipoDe(L, f);
    if (tipo === 'texto') {
      const t = String(v ?? '');
      const malos = caracteresInvalidos(font, t.replace(/\n/g, ''));
      if (malos.length) throw Object.assign(new Error(`En «${etiquetaCampo(nombre)}» hay caracteres que no se pueden escribir en el PDF: ${malos.join(' ')}. Quítalos o cámbialos.`), { code: 'TEXTO' });
      const max = f.getMaxLength(); f.setText(max ? t.slice(0, max) : t);
    } else if (tipo === 'casilla') { if (v) f.check(); else f.uncheck(); }
    else if (tipo === 'radio') { if (v) f.select(String(v)); else f.clear(); }
    else if (tipo === 'desplegable') { if (v === '' || v == null || (Array.isArray(v) && !v.length)) f.clear(); else f.select(Array.isArray(v) ? v[0] : String(v)); }
    else if (tipo === 'lista') { const arr = (Array.isArray(v) ? v : [v]).filter((x) => x != null && x !== ''); if (arr.length) f.select(arr); else f.clear(); }
    else continue;
    cambiados++;
  }
  form.updateFieldAppearances(font);
  if (aplanar) form.flatten();
  return cambiados;
}
