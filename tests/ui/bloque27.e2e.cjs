// Bloque 27: Presentaciones desde Markdown (INSTRUCTIONS 6.3, CONTEXT §9.14) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque27.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b27-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith(`http://localhost:${PUERTO}/`) && !/^(data|blob|file):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 1200); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const esperarEstado = (re, timeout = 30000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout });
  const bajar = async (sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); const f = path.join(dir, await d.suggestedFilename()); await d.saveAs(f); return f; };
  const previaLista = () => p.waitForFunction(() => { const i = document.querySelector('#previa-pres'); return i && !i.hidden && /^blob:/.test(i.src) && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
  const escribirMd = async (t) => { await p.fill('#md-pres', t); await p.waitForTimeout(400); await previaLista(); };
  const pdfDe = async (f) => { const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js')); const b = fs.readFileSync(f); const d = await L.PDFDocument.load(b); return { kb: Math.round(b.length / 102.4) / 10, paginas: d.getPageCount(), tamanos: [...new Set(d.getPages().map((x) => `${Math.round(x.getWidth())}x${Math.round(x.getHeight())}`))] }; };
  // Imagen PNG de 400 × 300 hecha en el navegador (fixture sin archivos de usuario).
  const imgFx = path.join(dir, 'hoja.png');
  // 15 diapositivas con imágenes, código y una fórmula (aceptación de §9.14).
  const QUINCE = ['# Fotosíntesis\n## Biología · Grupo 3', ...Array.from({ length: 14 }, (_, i) => `# Tema ${i + 1}\n${i % 3 === 0 ? '![Hoja](img-1)' : i % 3 === 1 ? '```python\nfor l in [100, 500]:\n    print(l * 2)  # μmol\n```' : '$$\\int_0^1 \\frac{x^2}{\\sqrt{1+x^3}}\\,dx$$'}\n- Punto con **negrita** y un texto bastante largo para que se parta en dos líneas\n- Otro punto\n\nNotas: decir ${i + 1}`)].join('\n\n---\n\n');
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 desde Inicio: el ejemplo se dibuja (5 diapositivas, con fórmula y código); la vista sigue al cursor', async () => {
      await p.click('a[href="#/m/presentaciones"]'); await p.waitForSelector('#md-pres'); await previaLista();
      const cifras = await p.textContent('#cifras-pres'); const minis = await p.$$eval('#tira-pres .mini-pres', (x) => x.length);
      const pos = await p.evaluate(() => document.querySelector('#md-pres').value.indexOf('# La ecuación'));
      await p.focus('#md-pres'); await p.evaluate((k) => { const a = document.querySelector('#md-pres'); a.setSelectionRange(k, k); a.dispatchEvent(new MouseEvent('click', { bubbles: true })); }, pos);
      const contador = await p.textContent('#contador-pres'); const alt = await p.getAttribute('#previa-pres', 'alt');
      await foto('1-ejemplo');
      return { cifras, minis, contador, alt, bien: /^5 diapositivas · 16:9/.test(cifras) && minis === 5 && contador === '3 / 5' && alt === 'Diapositiva 3: La ecuación' };
    });
    await paso('2 imagen: insertarla con el botón la reduce, la guarda y la referencia como img-1', async () => {
      const b64 = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#2b8a57'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#fff'; x.fillRect(100, 75, 200, 150); return c.toDataURL('image/png').split(',')[1]; });
      fs.writeFileSync(imgFx, Buffer.from(b64, 'base64'));
      await p.fill('#md-pres', ''); const fc = p.waitForEvent('filechooser'); await p.click('#b-imagen-pres'); await (await fc).setFiles(imgFx);
      await esperarEstado(/Imagen «hoja» añadida \(400 × 300 px\)/); const texto = await p.inputValue('#md-pres');
      return { texto, bien: texto.trim() === '![hoja](img-1)' };
    });
    await paso('3 aceptación: 15 diapositivas con imágenes, código y fórmula → PDF 16:9 y 4:3 del tamaño exacto, sin avisos', async () => {
      await escribirMd(QUINCE); await p.waitForFunction(() => /^15 diapositivas/.test(document.querySelector('#cifras-pres').textContent));
      const avisos = await p.$$eval('#avisos-pres li', (x) => x.map((e) => e.textContent));
      await p.click('#b-pdf-pres'); await p.waitForSelector('#t-res-pres-pdf', { timeout: 60000 }); const a = await pdfDe(await bajar('#resultado-pres button:has-text("Descargar")'));
      await p.click('.plegable > summary'); await p.click('[data-op="aspecto"][data-valor="4:3"]'); await previaLista();
      await p.click('#b-pdf-pres'); await p.waitForSelector('#t-res-pres-pdf', { timeout: 60000 }); const b = await pdfDe(await bajar('#resultado-pres button:has-text("Descargar")'));
      await foto('3-quince');
      return { avisos, a, b, bien: !avisos.length && a.paginas === 15 && a.tamanos.join() === '960x540' && b.paginas === 15 && b.tamanos.join() === '960x720' && a.kb < 400 };
    });
    await paso('4 HTML autónomo: un archivo sin red que se navega con el teclado y lleva las notas', async () => {
      await p.click('#b-html-pres'); await p.waitForSelector('#t-res-pres-html'); const f = await bajar('#resultado-pres button:has-text("Descargar")');
      const html = fs.readFileSync(f, 'utf8');
      const q = await ctx.newPage(); const externas = []; q.on('request', (rq) => { if (!/^(data|blob|file):/.test(rq.url())) externas.push(rq.url()); });
      await q.goto('file://' + f); await q.waitForSelector('#d1:not([hidden])');
      await q.keyboard.press('ArrowRight'); await q.keyboard.press('ArrowRight'); const vis = await q.evaluate(() => [...document.querySelectorAll('.d')].findIndex((d) => !d.hidden) + 1);
      const num = await q.textContent('#num'); await q.close();
      return { kb: Math.round(html.length / 1024), vis, num, externas, bien: vis === 3 && num === '3 / 15' && !externas.length && /<aside class="n">decir 1<\/aside>/.test(html) && !/foreignObject/.test(html) };
    });
    await paso('5 modo presentador: notas, siguiente, cronómetro y teclado; portada automática con el perfil', async () => {
      await p.click('#b-presentador'); await p.waitForSelector('#presentador[open]');
      const n1 = await p.textContent('#notas-presentador'); await p.keyboard.press('ArrowRight'); const n2 = await p.textContent('#notas-presentador');
      await p.waitForTimeout(1100); const reloj = await p.textContent('#reloj-presentador'); await p.keyboard.press('Escape'); await p.waitForSelector('#presentador:not([open])', { state: 'attached' });
      await p.evaluate(async () => { const A = await import('./js/core/ajustes.js'); await A.guardarAjustes?.({ perfil: { ...(A.ajustes().perfil || {}), nombre: 'Ana Pérez' } }); });
      await p.click('#portada-pres'); await p.fill('#materia-pres', 'Biología celular'); await p.waitForTimeout(500); await previaLista();
      const cifras = await p.textContent('#cifras-pres'); const primera = await p.getAttribute('#tira-pres .mini-pres', 'aria-label');
      await foto('5-portada');
      return { n1, n2, reloj, cifras, primera, bien: n1 === 'Sin notas en esta diapositiva.' && n2 === 'decir 1' && /^00:0[1-9]$/.test(reloj) && /^15 diapositivas/.test(cifras) && /Ir a la diapositiva 1: Fotosíntesis/.test(primera) };
    });
    await paso('6 se recuerda al recargar (texto, imagen, opciones); guardar en un proyecto; sin conexión tras descargar', async () => {
      await p.reload(); await p.waitForSelector('#md-pres'); await previaLista();
      const tras = { texto: (await p.inputValue('#md-pres')).length, aspecto: await p.getAttribute('[data-op="aspecto"][data-valor="4:3"]', 'aria-checked'), avisos: await p.$$eval('#avisos-pres li', (x) => x.map((e) => e.textContent)) };
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Biología', { plantilla: 'libre' }); });
      await p.click('#b-pdf-pres'); await p.waitForSelector('#t-res-pres-pdf', { timeout: 60000 });
      await p.click('#resultado-pres button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado/);
      const recs = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.tipo}:${x.mime}`); });
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/presentaciones', '#md-pres'); await previaLista();
        await p.click('#b-pdf-pres'); await p.waitForSelector('#t-res-pres-pdf', { timeout: 60000 }); const off = await pdfDe(await bajar('#resultado-pres button:has-text("Descargar")'));
        return { tras, recs, off, bien: tras.texto === QUINCE.length && tras.aspecto === 'true' && !tras.avisos.length && recs.join() === 'documento:application/pdf' && off.paginas === 15 };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  await ctl('shellVersion=31&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
