// Formularios (js/engines/pdf/formulario.js): leer campos, rellenar y aplanar. El resultado lo lee pypdf si está.
// Uso: node --test tests/core/formulario.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listarCampos, rellenar, etiquetaCampo } from '../../js/engines/pdf/formulario.js';
import { formularioDePrueba as fx } from './formulario-fx.mjs';

const L = await import('../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js');
const formularioDePrueba = () => fx(L);

test('etiquetas legibles a partir del nombre del campo', () => {
  assert.equal(etiquetaCampo('datos.nombre_completo'), 'Nombre completo');
  assert.equal(etiquetaCampo('fechaNacimiento'), 'Fecha nacimiento');
  assert.equal(etiquetaCampo('x', 'Tu correo'), 'Tu correo');
});

test('lista los campos con tipo, opciones y página', async () => {
  const pdf = await L.PDFDocument.load(await formularioDePrueba());
  const { xfa, campos } = listarCampos(L, pdf);
  assert.equal(xfa, false);
  const res = campos.map((c) => `${c.nombre}:${c.tipo}:p${c.pagina}${c.opciones ? ':' + c.opciones.join('/') : ''}${c.multilinea ? ':multi' : ''}${c.max ? ':max' + c.max : ''}${c.soloLectura ? ':ro' : ''}${c.multiple ? ':varios' : ''}`);
  assert.deepEqual(res, ['datos.nombre_completo:texto:p0', 'motivo:texto:p0:multi', 'matricula:texto:p0:max8', 'acepto_bases:casilla:p1', 'turno:radio:p1:Mañana/Tarde/Noche', 'carrera:desplegable:p1:Derecho/Medicina/Ingeniería', 'idiomas:lista:p1:Español/Inglés/Francés:varios', 'codigo_interno:texto:p1:ro']);
});

const hayPypdf = (() => { try { execFileSync('python3', ['-I', '-c', 'import pypdf']); return true; } catch { return false; } })();

test('rellena, respeta solo lectura y el máximo, avisa de caracteres y aplana', { skip: !hayPypdf && 'sin pypdf' }, async () => {
  const valores = { 'datos.nombre_completo': 'María José Peña', motivo: 'Línea 1\nLínea 2', matricula: '2024123456', acepto_bases: true, turno: 'Tarde', carrera: 'Ingeniería', idiomas: ['Español', 'Francés'], codigo_interno: 'cambiado' };
  const dir = mkdtempSync(join(tmpdir(), 'miuni-form-'));
  for (const aplanar of [false, true]) {
    const pdf = await L.PDFDocument.load(await formularioDePrueba()); const font = await pdf.embedFont(L.StandardFonts.Helvetica);
    assert.equal(rellenar(L, pdf, valores, { aplanar, font }), 7); // codigo_interno es de solo lectura
    writeFileSync(join(dir, `f${aplanar}.pdf`), await pdf.save());
  }
  const py = `import sys,json,pypdf
out={}
for f in sys.argv[1:]:
  r=pypdf.PdfReader(f); fs=r.get_fields() or {}
  out[f.split('/')[-1]]={"campos":{k:(str(v.get('/V')) if v.get('/V') is not None else None) for k,v in fs.items()},"texto":' '.join(' '.join((p.extract_text() or '').split()) for p in r.pages)}
print(json.dumps(out, ensure_ascii=False))`;
  const r = JSON.parse(execFileSync('python3', ['-I', '-c', py, join(dir, 'ffalse.pdf'), join(dir, 'ftrue.pdf')]).toString());
  const c = r['ffalse.pdf'].campos;
  assert.equal(c['datos.nombre_completo'], 'María José Peña');
  assert.equal(c.matricula, '20241234'); // máximo 8
  assert.equal(c.acepto_bases, '/Yes');
  assert.equal(c.carrera, 'Ingeniería');
  assert.equal(c.codigo_interno, 'X-1'); // solo lectura: no cambia
  assert.deepEqual(Object.keys(r['ftrue.pdf'].campos), []); // aplanado: ya no hay campos
  for (const t of ['María José Peña', 'Línea 1', 'Línea 2', '20241234', 'Ingeniería']) assert.ok(r['ftrue.pdf'].texto.includes(t), `aplanado lleva «${t}»: ${r['ftrue.pdf'].texto}`);
  // Caracteres que la fuente no escribe
  const pdf = await L.PDFDocument.load(await formularioDePrueba()); const font = await pdf.embedFont(L.StandardFonts.Helvetica);
  assert.throws(() => rellenar(L, pdf, { motivo: 'Listo ✓' }, { font }), (e) => e.code === 'TEXTO' && /Motivo.*✓/.test(e.message));
});

const hayPdfium = (() => { try { execFileSync('python3', ['-I', '-c', 'import pypdfium2']); return true; } catch { return false; } })();

test('aplanado: la opción elegida de un grupo con «ñ» se ve marcada en la página (pdfium)', { skip: !hayPdfium && 'sin pypdfium2' }, async () => {
  const pdf = await L.PDFDocument.load(await formularioDePrueba()); const font = await pdf.embedFont(L.StandardFonts.Helvetica);
  rellenar(L, pdf, { turno: 'Tarde', acepto_bases: true }, { aplanar: true, font });
  const f = join(mkdtempSync(join(tmpdir(), 'miuni-form-')), 'a.pdf'); writeFileSync(f, await pdf.save());
  // Centro de cada botón (x = 58, 158, 258; y = 792 − 648) y de la casilla (59, 792 − 709): oscuridad media en 5×5 px.
  const py = `import sys,json,pypdfium2 as P
im=P.PdfDocument(sys.argv[1])[1].render(scale=1).to_pil().convert('L'); px=im.load()
o=lambda x,y: sum(255-px[x+i,y+j] for i in range(-2,3) for j in range(-2,3))/25
print(json.dumps({"radios":[round(o(x,144)) for x in (58,158,258)],"casilla":round(o(59,83))}))`;
  const r = JSON.parse(execFileSync('python3', ['-I', '-c', py, f]).toString());
  assert.ok(r.radios[1] > 100 && r.radios[0] < 30 && r.radios[2] < 30, JSON.stringify(r));
});
