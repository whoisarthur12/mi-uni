// Worker del editor de PDF (Caja PDF, INSTRUCTIONS 2.3, ADR-010). Lo crea core/workers.js (blob: + lockdown, ADR-004).
// Mantiene abiertos los documentos de la sesión para no volver a leerlos en cada operación.
// Mensajes: { id, op, ...datos } → { id, ok: true, r } | { id, ok: false, error: { message, code } } · progreso: { id, progreso }
//  - abrir   { doc, bytes: ArrayBuffer, password?, permiso? } → { estado: 'ok', paginas, tamanos, tinta }
//                                                           | { necesita: 'permiso' | 'contrasena', incorrecta? } | { estado: 'danado', motivo }
//  - armar   { paginas: [{ doc, indice, giro }], titulo? } → { datos: ArrayBuffer, paginas }   (guarda de salida incluida)
//  - cerrar  { doc }
import { cargarPdfLib } from './motores.js';
import { openForEdit } from './pdf-open.js';
import { checkInput, checkOutput, AVISO_GUARDA } from './output-guard.js';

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

async function armar({ paginas, titulo }, progreso) {
  const L = await cargarPdfLib();
  if (!paginas.length) throw Object.assign(new Error('No hay páginas para crear el PDF.'), { code: 'VACIO' });
  const out = await L.PDFDocument.create({ updateMetadata: false });
  // Se copia por documento de origen (copyPages acepta índices repetidos) y luego se añade en el orden pedido.
  const porDoc = new Map();
  for (const p of paginas) { if (!docs.has(p.doc)) throw Object.assign(new Error('Un PDF ya no está abierto; vuelve a añadirlo.'), { code: 'DOC_CERRADO' }); (porDoc.get(p.doc) || porDoc.set(p.doc, []).get(p.doc)).push(p.indice); }
  const copias = new Map();
  let hechas = 0;
  for (const [doc, indices] of porDoc) {
    const cp = await out.copyPages(docs.get(doc).pdf, indices);
    copias.set(doc, cp); hechas += cp.length; progreso({ fase: 'copiar', hechas, total: paginas.length });
  }
  const usadas = new Map();
  for (const p of paginas) {
    const k = usadas.get(p.doc) || 0; usadas.set(p.doc, k + 1);
    const pg = out.addPage(copias.get(p.doc)[k]);
    if (p.giro) pg.setRotation(L.degrees((pg.getRotation().angle + p.giro) % 360));
  }
  if (titulo) out.setTitle(titulo);
  out.setProducer('Mi Uni'); out.setCreator('Mi Uni');
  progreso({ fase: 'guardar' });
  const datos = await out.save({ useObjectStreams: true });
  progreso({ fase: 'verificar' });
  const g = await checkOutput(L, datos, { expectedPages: paginas.length, expectInk: paginas.map((p) => docs.get(p.doc).tinta[p.indice]) });
  if (!g.ok) throw Object.assign(new Error(`${AVISO_GUARDA} (${g.motivo})`), { code: 'GUARDA' });
  return { datos: datos.buffer, paginas: g.paginas, transfer: [datos.buffer] };
}

self.onmessage = async ({ data }) => {
  const { id, op } = data;
  const progreso = (x) => self.postMessage({ id, progreso: x });
  try {
    let r;
    if (op === 'abrir') r = await abrir(data);
    else if (op === 'armar') r = await armar(data, progreso);
    else if (op === 'cerrar') { docs.delete(data.doc); r = true; }
    else throw new Error(`Operación desconocida: ${op}`);
    const transfer = r?.transfer || []; if (r?.transfer) delete r.transfer;
    self.postMessage({ id, ok: true, r }, transfer);
  } catch (e) {
    self.postMessage({ id, ok: false, error: { message: String(e?.message || e), code: e?.code || e?.name || 'error' } });
  }
};
