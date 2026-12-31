// Bloque 13: «Datos del PDF» (metadatos) de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// PDF de prueba hecho aquí con @cantoo/pdf-lib: autor con el nombre de la cuenta del ordenador, programa, fechas, XMP en
// el catálogo, /PieceInfo en la página y una clave rara en Info. Lo que queda en el PDF descargado lo lee pypdf.
// Uso: LANG=C.UTF-8 node tests/ui/bloque13.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };
const ESPERADO = /Refused to apply a stylesheet/;

/** pypdf: Info, ¿XMP en el catálogo?, ¿/PieceInfo en alguna página?, páginas y texto. */
function leer(file) {
  const py = `import sys,json,pypdf
r=pypdf.PdfReader(sys.argv[1]); info=r.trailer.get('/Info'); info=info.get_object() if info is not None else {}
print(json.dumps({"info":{k:str(v) for k,v in info.items()},"xmp":'/Metadata' in r.trailer['/Root'],
 "piece":any('/PieceInfo' in p for p in r.pages),"paginas":len(r.pages),"texto":' '.join((p.extract_text() or '') for p in r.pages)}, ensure_ascii=False))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, file]).toString());
}

async function generar() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const d = await L.PDFDocument.create();
  const f = await d.embedFont(L.StandardFonts.Helvetica);
  for (const t of ['Informe de laboratorio', 'Segunda página']) d.addPage([612, 792]).drawText(t, { x: 72, y: 700, size: 20, font: f });
  d.setTitle('Documento1'); d.setAuthor('PC-JUAN\\Usuario'); d.setSubject('Borrador'); d.setKeywords(['viejo']);
  d.setCreator('Microsoft Word para Microsoft 365'); d.setProducer('Microsoft Word para Microsoft 365');
  d.setCreationDate(new Date('2026-03-02T14:05:00Z')); d.setModificationDate(new Date('2026-03-03T09:00:00Z'));
  d.getInfoDict().set(L.PDFName.of('SourceModified'), L.PDFString.of('D:20260302'));
  const xmp = '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>PC-JUAN\\Usuario</dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  d.catalog.set(L.PDFName.of('Metadata'), d.context.register(d.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' })));
  d.getPage(0).node.set(L.PDFName.of('PieceInfo'), d.context.obj({ Word: { Private: 'C:\\Users\\Usuario\\Desktop\\informe.docx' } }));
  return Buffer.from(await d.save({ updateMetadata: false }));
}

async function caso(n, pdf) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b13-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k, sel) => { if (!process.env.SIN_FOTOS) await (sel ? p.locator(sel) : p).screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: !sel }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const elegir = async (archivo) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir un PDF")')]); await fc.setFiles(archivo); };
  const entrar = async () => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.evaluate(() => { location.hash = '#/m/metadatos'; }); await p.waitForSelector('button:has-text("Elegir un PDF")'); };
  const guardar = async () => { await p.click('button:has-text("Guardar el PDF")'); await p.waitForSelector('.ventana :text("PDF listo")', { timeout: 120000 }); };
  const bajar = async () => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.ventana button:has-text("Descargar")')]); const f = path.join(dir, `${Date.now()}-${dl.suggestedFilename()}`); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), ...leer(f) }; };
  const dl = (sel) => p.evaluate((s) => { const o = {}; const el = document.querySelector(s); if (!el) return null; const k = [...el.querySelectorAll('dt')]; k.forEach((x) => { o[x.textContent] = x.nextElementSibling.textContent; }); return o; }, sel);
  const informe = { name: 'Informe de laboratorio.pdf', mimeType: 'application/pdf', buffer: pdf };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 abrir: muestra autor, programa, fechas, XMP y datos privados; rellena los campos', async () => {
      await p.click('a[href="#/m/metadatos"]'); await elegir(informe); await p.waitForSelector('#meta-antes');
      const a = await dl('#meta-antes');
      const v = await p.evaluate(() => ({ titulo: document.querySelector('#m-titulo').value, autor: document.querySelector('#m-autor').value, limpiar: document.querySelector('#limpiar').checked }));
      await foto('abierto');
      return { a, v, bien: a.Autor === 'PC-JUAN\\Usuario' && /Microsoft Word/.test(a['Programa con que se hizo']) && /marzo de 2026/.test(a.Creado) && /SourceModified/.test(a['Otros datos'])
        && /^Sí/.test(a['Datos XMP ocultos']) && /^Sí/.test(a['Datos privados de programas']) && v.titulo === 'Documento1' && v.autor === 'PC-JUAN\\Usuario' && v.limpiar };
    });
    await paso('2 sin nombre en el perfil: «Usar mi nombre» lo explica', async () => {
      await p.click('button:has-text("Usar mi nombre del perfil")');
      const t = await p.textContent('.estado-fijo [role="status"]');
      return { t, bien: /Mi perfil/.test(t) };
    });
    await paso('3 cambiar y limpiar: pypdf ve solo lo escrito, sin XMP ni datos privados; mismo nombre y páginas', async () => {
      await p.fill('#m-titulo', 'Informe de laboratorio — Física II'); await p.fill('#m-autor', 'María José Peña');
      await p.fill('#m-asunto', ''); await p.fill('#m-claves', 'física, péndulo');
      await guardar(); const despues = await dl('#meta-despues'); const s = await bajar();
      await foto('limpio', '.ventana');
      return { nombre: s.nombre, info: s.info, xmp: s.xmp, piece: s.piece, despues,
        bien: s.nombre === 'Informe de laboratorio.pdf' && JSON.stringify(Object.keys(s.info).sort()) === '["/Author","/Keywords","/Title"]'
          && s.info['/Title'] === 'Informe de laboratorio — Física II' && s.info['/Author'] === 'María José Peña' && s.info['/Keywords'] === 'física, péndulo'
          && !s.xmp && !s.piece && s.paginas === 2 && /Informe de laboratorio/.test(s.texto) && /Segunda/.test(s.texto)
          && despues['Datos XMP ocultos'] === 'No' && despues.Asunto === '—' };
    });
    await paso('4 sin limpiar: cambia el título y conserva programa, fechas y XMP', async () => {
      await p.uncheck('#limpiar'); await p.fill('#m-titulo', 'Solo el título');
      await guardar(); const s = await bajar();
      return { info: s.info, xmp: s.xmp, bien: s.info['/Title'] === 'Solo el título' && /Microsoft Word/.test(s.info['/Creator'] || '') && !!s.info['/CreationDate'] && s.xmp && s.piece && !s.info['/Subject'] };
    });
    await paso('5 sin conexión tras descargar la herramienta', async () => {
      await entrar();
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /metadatos/.test(k)));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/metadatos'; }); await p.waitForSelector('button:has-text("Elegir un PDF")');
        await elegir(informe); await p.waitForSelector('#meta-antes');
        await p.fill('#m-autor', 'Sin red'); await guardar(); const s = await bajar();
        return { cache, autor: s.info['/Author'], bien: cache.length === 2 && s.info['/Author'] === 'Sin red' && !s.xmp };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const pdf = await generar(); await ctl('shellVersion=16&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, pdf);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
