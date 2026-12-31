// Bloque 9: «Numerar páginas» y «Marca de agua» de punta a punta en Chromium, Firefox y WebKit (pages-server.cjs :8770).
// PDF de prueba generado con @cantoo/pdf-lib: 5 páginas con «P-n» arriba a la izquierda; la 3 girada 90°.
// El resultado se lee con pypdf (texto) y se renderiza con pypdfium2 (dónde cae de verdad lo estampado, tal como se ve).
// Uso: LANG=C.UTF-8 FX_S12=dir node tests/ui/bloque9.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const FX = process.env.FX_S12;
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };

async function generar() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  for (let i = 1; i <= 5; i++) {
    const p = d.addPage([612, 792]); p.drawText(`P-${i}`, { x: 40, y: 740, size: 20, font: f });
    if (i === 3) p.setRotation(L.degrees(90));
  }
  return Buffer.from(await d.save());
}
// Por página: texto (pypdf) y dónde hay tinta en una rejilla 3×3 tal como se ve (pdfium). zonas: «ab-de» = abajo derecha.
function leer(file, { color = false } = {}) {
  const py = `import sys,json,pypdf,pypdfium2 as P
f=sys.argv[1]; col=sys.argv[2]=='1'
r=pypdf.PdfReader(f); out=[]
for i,pg in enumerate(P.PdfDocument(f)):
  im=pg.render(scale=1).to_pil().convert('RGB'); w,h=im.size; px=im.load(); z={}; rojo=0
  for y in range(0,h,2):
    for x in range(0,w,2):
      R,G,B=px[x,y]
      if R>150 and G<110 and B<110: rojo+=1
      if (R+G+B)/3<200:
        k=('ar' if y<h/3 else 'me' if y<2*h/3 else 'ab')+'-'+('iz' if x<w/3 else 'ce' if x<2*w/3 else 'de'); z[k]=z.get(k,0)+1
  out.append({"t":' '.join((r.pages[i].extract_text() or '').split()),"w":w,"h":h,"zonas":sorted(k for k,v in z.items() if v>3),"rojo":rojo})
print(json.dumps(out))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, file, color ? '1' : '0']).toString());
}

async function caso(n, pdf, png) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b9-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), caret: 'initial' }); };
  const fotoPrevia = async (k) => { if (!process.env.SIN_FOTOS) await p.locator('.previa').screenshot({ path: path.join(CAPT, `${n}-${k}.png`) }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 600)); };
  const elegir = async (archivo, boton = 'button:has-text("Elegir un PDF")') => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(boton)]); await fc.setFiles(archivo); };
  // Espera a la vista previa de lo último elegido: tras un cambio, la nota pasa a «Actualizando…» al instante.
  const previaLista = (id) => p.waitForFunction((i) => /tal como quedará/.test(document.getElementById(`previa-${i}`)?.textContent || '') && !document.querySelector('.previa-marco.actualizando'), id, { timeout: 60000 });
  const previaN = async (id) => { const antes = await p.textContent(`#previa-${id}`); return antes; };
  const aplicar = async (texto) => { await p.click(`button:has-text("${texto}")`); await p.waitForSelector('.ventana :text("PDF listo")', { timeout: 120000 }); };
  const bajar = async (opts) => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.ventana button:has-text("Descargar")')]); const f = path.join(dir, dl.suggestedFilename()); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), paginas: leer(f, opts) }; };
  const ir = async (id) => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.click(`a[href="#/m/${id}"]`); await p.waitForSelector('button:has-text("Elegir un PDF")'); };
  const archivo = { name: 'Informe final.pdf', mimeType: 'application/pdf', buffer: pdf };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 numerar: vista previa real y error de número inicial', async () => {
      await ir('numerar'); await elegir(archivo); await previaLista('numerar');
      const nota = await previaN('numerar');
      const lienzo = await p.$eval('.previa-lienzo', (c) => ({ w: c.width, h: c.height, pintada: c.classList.contains('pintada') }));
      await foto('numerar-previa');
      await p.fill('#inicio-num', '-1'); const error = await p.textContent('#error-numerar'); const bloqueado = await p.isDisabled('button:has-text("Numerar páginas")');
      await p.fill('#inicio-num', '1');
      return { nota, lienzo, error, bloqueado };
    });
    await paso('2 numerar «Página X de Y» abajo a la derecha, sin portada, empezando en 0', async () => {
      await p.selectOption('#formato-num', 'pagina-n-de-t'); await p.selectOption('#posicion-num', 'abajo-derecha');
      await p.fill('#inicio-num', '0'); await p.check('#portada-num');
      await p.fill('#ver-numerar', '3'); await previaLista('numerar'); r.notaGirada = await p.textContent('#previa-numerar'); await fotoPrevia('numerar-previa-girada');
      await aplicar('Numerar páginas'); await foto('numerar-resultado');
      const s = await bajar();
      const bien = s.paginas.every((g, i) => (i === 0 ? !/Página/.test(g.t) && !g.zonas.includes('ab-de') : g.t.includes(`Página ${i} de 4`) && g.zonas.includes('ab-de')));
      return { nombre: s.nombre, bien, paginas: s.paginas.map((g) => `${g.t} [${g.zonas.join(' ')}] ${g.w}x${g.h}`) };
    });
    await paso('3 numerar arriba en el centro, formato «3», guardar en un proyecto', async () => {
      await p.selectOption('#formato-num', 'n'); await p.selectOption('#posicion-num', 'arriba-centro'); await p.uncheck('#portada-num'); await p.fill('#inicio-num', '1');
      await previaLista('numerar'); await aplicar('Numerar páginas');
      const s = await bajar();
      const bien = s.paginas.every((g) => g.zonas.includes('ar-ce'));
      await p.click('.ventana button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await p.waitForSelector('dialog[open] input'); await p.fill('dialog[open] input', 'Informe'); await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => /Guardado en el proyecto/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''));
      const guardados = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.nombre}|${x.origen}`); });
      return { bien, textos: s.paginas.map((g) => g.t), guardados };
    });
    await paso('4 marca de agua de texto en diagonal', async () => {
      await ir('marca'); await elegir(archivo); await previaLista('marca');
      await p.fill('#texto-marca', 'CONFIDENCIAL'); await p.fill('#opacidad-marca', '60'); await p.dispatchEvent('#opacidad-marca', 'input');
      await previaLista('marca'); await fotoPrevia('marca-previa');
      await aplicar('Poner la marca de agua');
      const s = await bajar();
      const bien = s.paginas.every((g) => g.t.includes('CONFIDENCIAL') && g.zonas.includes('me-ce'));
      return { nombre: s.nombre, bien, paginas: s.paginas.map((g) => `${g.t} [${g.zonas.join(' ')}]`) };
    });
    await paso('5 texto con caracteres que el PDF no escribe', async () => {
      await p.fill('#texto-marca', 'APROBADO ✓'); await p.waitForFunction(() => !document.getElementById('error-marca').hidden, null, { timeout: 30000 });
      const r5 = { error: await p.textContent('#error-marca'), bloqueado: await p.isDisabled('button:has-text("Poner la marca de agua")') };
      await p.fill('#texto-marca', 'APROBADO'); await previaLista('marca');
      r5.trasCorregir = await p.isDisabled('button:has-text("Poner la marca de agua")');
      return r5;
    });
    await paso('6 marca de imagen en mosaico', async () => {
      await p.check('input[name=tipo-marca][value=imagen]');
      const sinImagen = await p.textContent('#error-marca');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Elegir imagen")')]); await fc.setFiles(png);
      await p.check('#mosaico-marca'); await p.fill('#opacidad-marca', '100'); await p.dispatchEvent('#opacidad-marca', 'input');
      await previaLista('marca'); await fotoPrevia('marca-imagen-previa');
      await aplicar('Poner la marca de agua');
      const s = await bajar({ color: true });
      return { sinImagen, rojo: s.paginas.map((g) => g.rojo), zonas: s.paginas[0].zonas.length, bien: s.paginas.every((g) => g.rojo > 200) };
    });
    if (FX) {
      await paso('7 cancelar a mitad con 100 páginas y volver a aplicar', async () => {
        await ir('numerar'); await elegir(path.join(FX, 'sint-100p.pdf'));
        await previaLista('numerar');
        await p.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.textContent === 'Numerar páginas').click(); document.querySelector('.progreso:not([hidden]) button').click(); });
        await p.waitForFunction(() => /Cancelado/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''), null, { timeout: 30000 });
        const t0 = Date.now(); await aplicar('Numerar páginas');
        return { ms: Date.now() - t0, cifra: await p.textContent('.ventana .cifra') };
      });
    }
    await paso('8 descargar Numerar para usar sin conexión y numerar sin red', async () => {
      await ir('numerar'); await p.waitForSelector('.descarga button:not([hidden])');
      await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /numerar/.test(k)));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/numerar'; }); await p.waitForSelector('button:has-text("Elegir un PDF")');
        await elegir(archivo); await previaLista('numerar'); await aplicar('Numerar páginas');
        const s = await bajar();
        return { cache, textos: s.paginas.map((g) => g.t) };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const pdf = await generar(); await ctl('shellVersion=31&down=false');
  const png = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-b9-png-')), 'sello.png');
  execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image, ImageDraw; im=Image.new("RGBA",(200,120),(0,0,0,0)); d=ImageDraw.Draw(im); d.rectangle([0,0,199,119], fill=(220,30,30,255)); im.save(sys.argv[1])', png]);
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, pdf, png);
    console.log(n, JSON.stringify(r, null, 1));
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
