// Metadatos (js/engines/pdf/metadatos.js): leer, editar y limpiar; el resultado lo lee pypdf si está.
// Uso: node --test tests/core/metadatos.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leerMetadatos, aplicarMetadatos, fechaPdf } from '../../js/engines/pdf/metadatos.js';

const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
const bytesDe = (f) => readFileSync(f).toString('latin1');
const hayPypdf = (() => { try { execFileSync('python3', ['-I', '-c', 'import pypdf']); return true; } catch { return false; } })();

/** PDF con Info completo (con tildes), XMP en el catálogo y en una página, PieceInfo y una clave rara. */
export async function conTodo() {
  const d = await L.PDFDocument.create({ updateMetadata: false });
  const f = await d.embedFont(L.StandardFonts.Helvetica);
  const p = d.addPage([612, 792]); p.drawText('Informe', { x: 50, y: 700, size: 30, font: f });
  d.setTitle('Informe final de Química'); d.setAuthor('Juan Pérez (PC de la oficina)'); d.setSubject('Borrador'); d.setKeywords(['química', 'informe']);
  d.setCreator('Microsoft® Word para Microsoft 365'); d.setProducer('Adobe PDF Library 15.0');
  d.setCreationDate(new Date('2024-01-31T18:30:00Z')); d.setModificationDate(new Date('2024-02-01T12:00:00Z'));
  d.getInfoDict().set(L.PDFName.of('Empresa'), L.PDFHexString.fromText('Oficina Central'));
  const xmp = d.context.stream('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><dc:creator>Juan Pérez</dc:creator></rdf:RDF></x:xmpmeta>', { Type: 'Metadata', Subtype: 'XML' });
  d.catalog.set(L.PDFName.of('Metadata'), d.context.register(xmp));
  const xmp2 = d.context.stream('<x:xmpmeta>pagina</x:xmpmeta>', { Type: 'Metadata', Subtype: 'XML' });
  p.node.set(L.PDFName.of('Metadata'), d.context.register(xmp2));
  p.node.set(L.PDFName.of('PieceInfo'), d.context.obj({ Illustrator: { Private: 'datos' } }));
  return d.save();
}

test('fechas PDF', () => {
  assert.equal(fechaPdf("D:20240131143000-04'00'"), '2024-01-31T18:30:00.000Z');
  assert.equal(fechaPdf('D:20240131'), '2024-01-31T00:00:00.000Z');
  assert.equal(fechaPdf('ayer'), null);
});

test('lee Info, claves raras, XMP y PieceInfo', async () => {
  const m = leerMetadatos(L, await L.PDFDocument.load(await conTodo(), { updateMetadata: false }));
  assert.deepEqual(m.campos, { Title: 'Informe final de Química', Author: 'Juan Pérez (PC de la oficina)', Subject: 'Borrador', Keywords: 'química informe' });
  assert.equal(m.otros.Creator, 'Microsoft® Word para Microsoft 365');
  assert.equal(m.otros.CreationDate, '2024-01-31T18:30:00.000Z');
  assert.deepEqual(m.extra, ['Empresa']);
  assert.equal(m.xmp, 2); assert.equal(m.piece, 1);
});

const leerPy = (f) => JSON.parse(execFileSync('python3', ['-I', '-c', `import sys,json,pypdf
r=pypdf.PdfReader(sys.argv[1]); raw=open(sys.argv[1],'rb').read()
print(json.dumps({"info":{k:str(v) for k,v in (r.metadata or {}).items()},"xmp":b'xmpmeta' in raw,"piece":b'PieceInfo' in raw,"paginas":len(r.pages),"texto":r.pages[0].extract_text()}, ensure_ascii=False))`, f]).toString());

test('editar sin limpiar: cambia los campos y conserva el resto', { skip: !hayPypdf && 'sin pypdf' }, async () => {
  const pdf = await L.PDFDocument.load(await conTodo(), { updateMetadata: false });
  aplicarMetadatos(L, pdf, { campos: { Title: 'Informe de Química — versión final', Author: 'María Gómez', Subject: '', Keywords: 'química, laboratorio' } });
  const f = join(mkdtempSync(join(tmpdir(), 'miuni-meta-')), 'a.pdf'); writeFileSync(f, await pdf.save({ useObjectStreams: false }));
  const r = leerPy(f);
  assert.equal(r.info['/Title'], 'Informe de Química — versión final');
  assert.equal(r.info['/Author'], 'María Gómez');
  assert.equal(r.info['/Keywords'], 'química, laboratorio');
  assert.ok(!('/Subject' in r.info));
  assert.equal(r.info['/Creator'], 'Microsoft® Word para Microsoft 365');
  assert.ok(r.xmp && r.piece);
});

test('limpiar: solo queda lo escrito; sin XMP, PieceInfo, programa ni fechas; el contenido sigue', { skip: !hayPypdf && 'sin pypdf' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'miuni-meta-'));
  for (const [nombre, campos, info] of [['b', { Title: 'Tarea 3', Author: '', Subject: '', Keywords: '' }, { '/Title': 'Tarea 3' }], ['c', { Title: '', Author: '', Subject: '', Keywords: '' }, {}]]) {
    const pdf = await L.PDFDocument.load(await conTodo(), { updateMetadata: false });
    const q = aplicarMetadatos(L, pdf, { campos, limpiar: true });
    assert.deepEqual(q, { info: 5, xmp: 2, piece: 1 }); // Creator, Producer, 2 fechas y Empresa
    const f = join(dir, `${nombre}.pdf`); writeFileSync(f, await pdf.save({ useObjectStreams: false }));
    const r = leerPy(f);
    assert.deepEqual(r.info, info);
    assert.equal(r.xmp, false); assert.equal(r.piece, false);
    assert.equal(r.paginas, 1); assert.match(r.texto, /Informe/);
    assert.ok(!bytesDe(f).includes('Juan'), 'no queda el nombre de Juan en ninguna parte');
  }
});
