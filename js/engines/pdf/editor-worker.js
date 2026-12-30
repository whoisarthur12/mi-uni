// Worker del editor de PDF (Caja PDF, INSTRUCTIONS 2.3, ADR-010). Lo crea core/workers.js (blob: + lockdown, ADR-004).
// Mantiene abiertos los documentos de la sesión para no volver a leerlos en cada operación.
// Mensajes: { id, op, ...datos } → { id, ok: true, r } | { id, ok: false, error: { message, code } } · progreso: { id, progreso }
//  - abrir   { doc, bytes: ArrayBuffer, password?, permiso? } → { estado: 'ok', paginas, tamanos, tinta }
//                                                           | { necesita: 'permiso' | 'contrasena', incorrecta? } | { estado: 'danado', motivo }
//  - armar   { paginas: [{ doc, indice, giro }], titulo? } → { datos: ArrayBuffer, paginas }   (guarda de salida incluida)
//  - partes  { doc, partes: [[indice…]…], titulo? } → { salidas: [{ datos, paginas, indices }] }   (cada parte con guarda)
//  - porTamano { doc, max, titulo? } → { salidas: [{ datos, paginas, indices, excede? }] }  partes ≤ max bytes; una sola
//              página mayor que `max` sale sola y marcada `excede` (no se puede partir una página)
//  - estampar { doc, numeros?, marca?, imagen?: { bytes, tipo }, indices?, previa?, titulo? } → { datos, paginas }
//              números de página y/o marca de agua (engines/pdf/estampar.js). Con `indices` solo esas páginas (vista
//              previa). Error TEXTO si el texto lleva caracteres que la fuente no escribe.
//  - firmar  { doc, colocaciones: [{ indice, x, y, w }], imagen: { bytes, tipo }, indices?, titulo? } → { datos, paginas }
//              la firma en las páginas indicadas (fracciones de la página tal como se ve; estampar.js: rectFirma)
//  - campos  { doc } → { xfa, campos: [...] }   campos del formulario (engines/pdf/formulario.js)
//  - rellenar { doc, valores: { nombre: valor }, aplanar?, titulo? } → { datos, paginas, cambiados }
//  - metadatos { doc } → { campos, otros, extra, xmp, piece }   (engines/pdf/metadatos.js)
//  - guardarMetadatos { doc, campos, limpiar } → { datos, paginas, quitado, despues }
//  - cerrar  { doc }
import { cargarPdfLib } from './motores.js';
import { openForEdit } from './pdf-open.js';
import { checkInput, checkOutput, AVISO_GUARDA } from './output-guard.js';
import { pesosPaginas } from './pesos.js';
import { dibujarNumeros, dibujarMarca, dibujarFirma, caracteresInvalidos, FORMATOS } from './estampar.js';
import { listarCampos, rellenar as rellenarCampos } from './formulario.js';
import { leerMetadatos, aplicarMetadatos } from './metadatos.js';

const docs = new Map(); // doc → { pdf, tinta }

async function abrir({ doc, bytes, password, permiso }) {
  const L = await cargarPdfLib();
  let pidioClave = false;
  let r;
  try {
    r = await openForEdit(L, new Uint8Array(bytes), {
      maxTries: 1,
      askPermission: async () => permiso === true,
      askPassword: async () => { pidioClave = true; return password || null; },
    });
  } catch (e) { return { estado: 'danado', motivo: `No se puede abrir: ${String(e?.message || e).slice(0, 80)}` }; }
  if (r.estado === 'rechazado-sin-permiso') return permiso === false ? { estado: 'rechazado', mensaje: r.mensaje } : { necesita: 'permiso' };
  if (r.estado === 'sin-contrasena' || r.estado === 'contrasena-incorrecta') return { necesita: 'contrasena', incorrecta: pidioClave && !!password };
  const ent = checkInput(L, r.doc);
  if (!ent.ok) return { estado: 'danado', motivo: ent.motivo };
  docs.set(doc, { pdf: r.doc, tinta: ent.status.map((s) => s === 'contenido') });
  const tamanos = r.doc.getPages().map((p) => { const { width, height } = p.getSize(); return { w: Math.round(width), h: Math.round(height), giro: p.getRotation().angle % 360 }; });
  return { estado: 'ok', paginas: r.doc.getPageCount(), tamanos, tinta: docs.get(doc).tinta, restringido: r.estado === 'restringido-confirmado' };
}

/** Construye un PDF con las páginas dadas, sin comprobarlo. */
async function construir(L, paginas, titulo) {
  if (!paginas.length) throw Object.assign(new Error('No hay páginas para crear el PDF.'), { code: 'VACIO' });
  const out = await L.PDFDocument.create({ updateMetadata: false });
  // Se copia por documento de origen (copyPages acepta índices repetidos) y luego se añade en el orden pedido.
  const porDoc = new Map();
  for (const p of paginas) { if (!docs.has(p.doc)) throw Object.assign(new Error('Un PDF ya no está abierto; vuelve a añadirlo.'), { code: 'DOC_CERRADO' }); (porDoc.get(p.doc) || porDoc.set(p.doc, []).get(p.doc)).push(p.indice); }
  const copias = new Map();
  for (const [doc, indices] of porDoc) copias.set(doc, await out.copyPages(docs.get(doc).pdf, indices));
  const usadas = new Map();
  for (const p of paginas) {
    const k = usadas.get(p.doc) || 0; usadas.set(p.doc, k + 1);
    const pg = out.addPage(copias.get(p.doc)[k]);
    if (p.giro) pg.setRotation(L.degrees((pg.getRotation().angle + p.giro) % 360));
  }
  if (titulo) out.setTitle(titulo);
  out.setProducer('Mi Uni'); out.setCreator('Mi Uni');
  return out.save({ useObjectStreams: true });
}

/** Guarda de salida (ADR-010): abre, mismo número de páginas y ninguna vacía cuyo origen tenía contenido. */
async function verificar(L, datos, paginas) {
  const g = await checkOutput(L, datos, { expectedPages: paginas.length, expectInk: paginas.map((p) => docs.get(p.doc).tinta[p.indice]) });
  if (!g.ok) throw Object.assign(new Error(`${AVISO_GUARDA} (${g.motivo})`), { code: 'GUARDA' });
  return g.paginas;
}

async function armar({ paginas, titulo }, progreso) {
  const L = await cargarPdfLib();
  progreso({ fase: 'copiar', hechas: 0, total: paginas.length });
  const datos = await construir(L, paginas, titulo);
  progreso({ fase: 'verificar' });
  const n = await verificar(L, datos, paginas);
  return { datos: datos.buffer, paginas: n, transfer: [datos.buffer] };
}

const deDoc = (doc, indices) => indices.map((indice) => ({ doc, indice, giro: 0 }));
const salida = async (L, doc, indices, titulo, extra = {}) => {
  const pags = deDoc(doc, indices); const datos = await construir(L, pags, titulo);
  return { datos, indices, ...extra, verificar: () => verificar(L, datos, pags) };
};
const empaquetar = async (salidas) => {
  const out = [];
  for (const s of salidas) { const paginas = await s.verificar(); out.push({ datos: s.datos.buffer, paginas, indices: s.indices, ...(s.excede ? { excede: true } : {}) }); }
  return { salidas: out, transfer: out.map((s) => s.datos) };
};

async function partes({ doc, partes: lista, titulo }, progreso) {
  const L = await cargarPdfLib();
  if (!docs.has(doc)) throw Object.assign(new Error('El PDF ya no está abierto; vuelve a elegirlo.'), { code: 'DOC_CERRADO' });
  const out = [];
  for (let i = 0; i < lista.length; i++) { progreso({ fase: 'parte', hechas: i, total: lista.length }); out.push(await salida(L, doc, lista[i], titulo)); }
  progreso({ fase: 'verificar' });
  return empaquetar(out);
}

/**
 * Partes de como máximo `max` bytes:
 *  1. se agrupan páginas por su peso estimado (pesos.js) hasta `max`;
 *  2. se mide cada parte de verdad: si se pasa, se parte por la mitad y se vuelve a medir;
 *  3. se intenta juntar partes vecinas si la suma medida cabe (se vuelve a medir la unión).
 * Medido con 6 páginas de 4,6 MB y máximo 10 MB: con un margen del 90 % salían 6 partes; así salen 3.
 * Como mucho 4 × páginas construcciones.
 */
async function porTamano({ doc, max, titulo }, progreso) {
  const L = await cargarPdfLib();
  const d = docs.get(doc);
  if (!d) throw Object.assign(new Error('El PDF ya no está abierto; vuelve a elegirlo.'), { code: 'DOC_CERRADO' });
  const pesos = pesosPaginas(L, d.pdf);
  const meta = max;
  const grupos = []; let g = [], suma = 0;
  pesos.forEach((w, i) => { if (g.length && suma + w > meta) { grupos.push(g); g = []; suma = 0; } g.push(i); suma += w; });
  if (g.length) grupos.push(g);
  const cola = grupos.slice(); const hechas = []; let intentos = 0;
  while (cola.length) {
    if (++intentos > pesos.length * 4) throw Object.assign(new Error('No se pudo repartir el PDF en partes de ese tamaño.'), { code: 'SIN_REPARTO' });
    const idx = cola.shift();
    progreso({ fase: 'medir', hechas: hechas.length, total: hechas.length + cola.length + 1 });
    const s = await salida(L, doc, idx, titulo);
    if (s.datos.length <= max) { hechas.push(s); continue; }
    if (idx.length === 1) { hechas.push({ ...s, excede: true }); continue; }
    const m = Math.ceil(idx.length / 2); cola.unshift(idx.slice(0, m), idx.slice(m));
  }
  hechas.sort((a, b) => a.indices[0] - b.indices[0]);
  for (let i = 0; i < hechas.length - 1;) {
    const [a, b] = [hechas[i], hechas[i + 1]];
    if (a.excede || b.excede || a.datos.length + b.datos.length > max || ++intentos > pesos.length * 4) { i++; continue; }
    progreso({ fase: 'medir', hechas: i, total: hechas.length });
    const u = await salida(L, doc, [...a.indices, ...b.indices], titulo);
    if (u.datos.length <= max) hechas.splice(i, 2, u); else i++;
  }
  progreso({ fase: 'verificar' });
  return empaquetar(hechas);
}

async function estampar({ doc, numeros, marca, imagen, indices, titulo }, progreso) {
  const L = await cargarPdfLib();
  const d = docs.get(doc);
  if (!d) throw Object.assign(new Error('El PDF ya no está abierto; vuelve a elegirlo.'), { code: 'DOC_CERRADO' });
  const todas = d.pdf.getPageIndices();
  const elegidas = indices || todas;
  progreso({ fase: 'copiar' });
  const out = await L.PDFDocument.create({ updateMetadata: false });
  const pags = (await out.copyPages(d.pdf, elegidas)).map((p) => out.addPage(p));
  const font = await out.embedFont(L.StandardFonts.Helvetica);
  const revisar = (t) => {
    const malos = caracteresInvalidos(font, t);
    if (malos.length) throw Object.assign(new Error(`Estos caracteres no se pueden escribir en el PDF: ${malos.join(' ')}. Quítalos o cámbialos.`), { code: 'TEXTO' });
  };
  progreso({ fase: 'estampar' });
  if (numeros) {
    revisar(FORMATOS[numeros.formato]?.texto(1, 1) || '1');
    // En la vista previa se numera como en el documento entero: la página elegida conserva su número real.
    if (indices) {
      const sitio = new Map(elegidas.map((ix, k) => [ix, pags[k]]));
      const todasPags = todas.map((ix) => sitio.get(ix) || null);
      dibujarNumeros(L, todasPags.map((p) => p || fantasma), font, numeros);
    } else dibujarNumeros(L, pags, font, numeros);
  }
  if (marca) {
    let img = null;
    if (imagen) {
      try { img = imagen.tipo === 'image/png' ? await out.embedPng(imagen.bytes) : await out.embedJpg(imagen.bytes); }
      catch { throw Object.assign(new Error('No se pudo leer la imagen. Usa un PNG o un JPG.'), { code: 'IMAGEN' }); }
    } else revisar(marca.texto || '');
    dibujarMarca(L, pags, font, marca, img);
  }
  if (titulo) out.setTitle(titulo);
  out.setProducer('Mi Uni'); out.setCreator('Mi Uni');
  progreso({ fase: 'verificar' });
  const datos = await out.save({ useObjectStreams: true });
  const g = await checkOutput(L, datos, { expectedPages: elegidas.length, expectInk: elegidas.map((ix) => d.tinta[ix]) });
  if (!g.ok) throw Object.assign(new Error(`${AVISO_GUARDA} (${g.motivo})`), { code: 'GUARDA' });
  return { datos: datos.buffer, paginas: g.paginas, transfer: [datos.buffer] };
}
async function firmar({ doc, colocaciones, imagen, titulo }, progreso) {
  const L = await cargarPdfLib();
  const d = docs.get(doc);
  if (!d) throw Object.assign(new Error('El PDF ya no está abierto; vuelve a elegirlo.'), { code: 'DOC_CERRADO' });
  if (!colocaciones?.length) throw Object.assign(new Error('Coloca la firma en al menos una página.'), { code: 'VACIO' });
  progreso({ fase: 'copiar' });
  const indices = d.pdf.getPageIndices();
  const out = await L.PDFDocument.create({ updateMetadata: false });
  const pags = (await out.copyPages(d.pdf, indices)).map((p) => out.addPage(p));
  let img;
  try { img = imagen.tipo === 'image/png' ? await out.embedPng(imagen.bytes) : await out.embedJpg(imagen.bytes); }
  catch { throw Object.assign(new Error('No se pudo leer la imagen de la firma. Usa un PNG o un JPG.'), { code: 'IMAGEN' }); }
  progreso({ fase: 'estampar' });
  for (const col of colocaciones) {
    if (!pags[col.indice]) throw Object.assign(new Error(`La página ${col.indice + 1} no existe.`), { code: 'PAGINA' });
    dibujarFirma(L, pags[col.indice], img, col);
  }
  if (titulo) out.setTitle(titulo);
  out.setProducer('Mi Uni'); out.setCreator('Mi Uni');
  progreso({ fase: 'verificar' });
  const datos = await out.save({ useObjectStreams: true });
  const g = await checkOutput(L, datos, { expectedPages: indices.length, expectInk: d.tinta });
  if (!g.ok) throw Object.assign(new Error(`${AVISO_GUARDA} (${g.motivo})`), { code: 'GUARDA' });
  return { datos: datos.buffer, paginas: g.paginas, transfer: [datos.buffer] };
}
function abierto(doc) {
  const d = docs.get(doc);
  if (!d) throw Object.assign(new Error('El PDF ya no está abierto; vuelve a elegirlo.'), { code: 'DOC_CERRADO' });
  return d;
}

async function campos({ doc }) {
  const L = await cargarPdfLib();
  return listarCampos(L, abierto(doc).pdf);
}

/** Rellena una COPIA (copyPages no lleva el formulario: se guarda el documento abierto y se vuelve a cargar). */
async function rellenar({ doc, valores, aplanar, titulo }, progreso) {
  const L = await cargarPdfLib();
  const d = abierto(doc);
  progreso({ fase: 'copiar' });
  const copia = await L.PDFDocument.load(await d.pdf.save(), { updateMetadata: false });
  const font = await copia.embedFont(L.StandardFonts.Helvetica);
  progreso({ fase: 'estampar' });
  const cambiados = rellenarCampos(L, copia, valores, { aplanar, font });
  if (titulo) copia.setTitle(titulo);
  copia.setProducer('Mi Uni');
  progreso({ fase: 'verificar' });
  const datos = await copia.save({ useObjectStreams: true });
  const g = await checkOutput(L, datos, { expectedPages: d.pdf.getPageCount(), expectInk: d.tinta });
  if (!g.ok) throw Object.assign(new Error(`${AVISO_GUARDA} (${g.motivo})`), { code: 'GUARDA' });
  return { datos: datos.buffer, paginas: g.paginas, cambiados, transfer: [datos.buffer] };
}
async function metadatos({ doc }) {
  const L = await cargarPdfLib();
  return leerMetadatos(L, abierto(doc).pdf);
}

/** Copia con los metadatos cambiados (y limpios si se pide). No se añade «Mi Uni» como programa: sería otro dato más. */
async function guardarMetadatos({ doc, campos, limpiar }, progreso) {
  const L = await cargarPdfLib();
  const d = abierto(doc);
  progreso({ fase: 'copiar' });
  const copia = await L.PDFDocument.load(await d.pdf.save(), { updateMetadata: false });
  const quitado = aplicarMetadatos(L, copia, { campos, limpiar });
  progreso({ fase: 'verificar' });
  const datos = await copia.save({ useObjectStreams: true });
  const g = await checkOutput(L, datos, { expectedPages: d.pdf.getPageCount(), expectInk: d.tinta });
  if (!g.ok) throw Object.assign(new Error(`${AVISO_GUARDA} (${g.motivo})`), { code: 'GUARDA' });
  // Se vuelve a leer el PDF nuevo: lo que la pantalla muestra «después» es lo que de verdad quedó.
  const despues = leerMetadatos(L, await L.PDFDocument.load(datos, { updateMetadata: false }));
  return { datos: datos.buffer, paginas: g.paginas, quitado, despues, transfer: [datos.buffer] };
}

// Página que no está en la vista previa: se cuenta para la numeración pero no se dibuja en ella.
const fantasma = { getCropBox: () => ({ x: 0, y: 0, width: 1, height: 1 }), getRotation: () => ({ angle: 0 }), drawText() {} };

self.onmessage = async ({ data }) => {
  const { id, op } = data;
  const progreso = (x) => self.postMessage({ id, progreso: x });
  try {
    let r;
    if (op === 'abrir') r = await abrir(data);
    else if (op === 'armar') r = await armar(data, progreso);
    else if (op === 'partes') r = await partes(data, progreso);
    else if (op === 'porTamano') r = await porTamano(data, progreso);
    else if (op === 'estampar') r = await estampar(data, progreso);
    else if (op === 'firmar') r = await firmar(data, progreso);
    else if (op === 'campos') r = await campos(data);
    else if (op === 'rellenar') r = await rellenar(data, progreso);
    else if (op === 'metadatos') r = await metadatos(data);
    else if (op === 'guardarMetadatos') r = await guardarMetadatos(data, progreso);
    else if (op === 'cerrar') { docs.delete(data.doc); r = true; }
    else throw new Error(`Operación desconocida: ${op}`);
    const transfer = r?.transfer || []; if (r?.transfer) delete r.transfer;
    self.postMessage({ id, ok: true, r }, transfer);
  } catch (e) {
    self.postMessage({ id, ok: false, error: { message: String(e?.message || e), code: e?.code || e?.name || 'error' } });
  }
};
