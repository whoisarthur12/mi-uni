// Bloque 29: Office → PDF (INSTRUCTIONS Fase 7, ADR-023) en Chromium, Firefox y WebKit contra pages-server.cjs (:8770).
// Usa los documentos sintéticos de tests/fixtures/office (sin archivos de usuarios).
// Uso: LANG=C.UTF-8 node tests/ui/bloque29.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const FX = path.join(__dirname, '../fixtures/office');
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b29-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith(`http://localhost:${PUERTO}/`) && !/^(data|blob|file):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 1200); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 900)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const bajar = async (sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); const f = path.join(dir, await d.suggestedFilename()); await d.saveAs(f); return f; };
  const pdfDe = async (f) => { const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js')); const b = fs.readFileSync(f); const d = await L.PDFDocument.load(b); return { nombre: path.basename(f), kb: Math.round(b.length / 102.4) / 10, paginas: d.getPageCount(), tamanos: [...new Set(d.getPages().map((x) => `${Math.round(x.getWidth())}x${Math.round(x.getHeight())}`))] }; };
  const convertir = async (archivo) => {
    const fc = p.waitForEvent('filechooser'); await p.click((await p.isVisible('#b-elegir-office')) ? '#b-elegir-office' : '.archivo button:has-text("Cambiar")'); await (await fc).setFiles(path.join(FX, archivo));
    await p.waitForSelector('#b-convertir-office:not([hidden])'); const t = Date.now(); await p.click('#b-convertir-office');
    await p.waitForSelector('#t-res-office, #error-office', { timeout: 120000 });
    const ms = Date.now() - t;
    if (await p.$('#error-office')) return { error: await p.textContent('#error-office') };
    await p.waitForFunction(() => [...document.querySelectorAll('.pagina-office')].every((c) => c.width > 0), null, { timeout: 30000 });
    const dif = await p.$$eval('#diferencias-office li', (x) => x.map((e) => e.textContent));
    const pdf = await pdfDe(await bajar('#resultado-office button:has-text("Descargar")'));
    const previa = await p.$$eval('.pagina-office', (x) => x.length);
    return { ms, pdf, dif, previa, cifra: await p.textContent('#resultado-office .cifra') };
  };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 desde Inicio: aviso de fidelidad visible; Word con tabla, imagen, listas, cabecera y pie → PDF Carta de 3 páginas', async () => {
      await p.click('a[href="#/m/office"]'); await p.waitForSelector('#aviso-fidelidad');
      const a = await convertir('informe.docx');
      await foto('1-word');
      return { ...a, bien: a.pdf?.paginas === 3 && a.pdf.tamanos.join() === '612x792' && a.previa === 3 && a.pdf.nombre === 'informe.pdf' && a.dif.some((t) => /Calibri → Carlito \(mismas medidas\)/.test(t)) };
    });
    await paso('2 emojis: la fuente de color se guardó aparte la primera vez (no va en la descarga del módulo)', async () => {
      const guardada = await p.evaluate(async () => (await caches.keys()).includes('mi-uni-office-emoji-v1'));
      const assets = await p.evaluate(async () => (await (await fetch('./js/modules/office/assets.json')).json()).files.map((f) => f.path).filter((x) => /Emoji/.test(x)));
      return { guardada, assets, bien: guardada && !assets.length };
    });
    await paso('3 Excel: 2 hojas visibles (la oculta no sale), números con formato y el aviso de fórmulas sin valor', async () => {
      const a = await convertir('hoja.xlsx');
      const b = await convertir('hoja-sin-valores.xlsx');
      await foto('3-excel');
      return { a, b, bien: /^2 hojas/.test(a.cifra) && a.pdf?.paginas === 2 && a.dif.some((t) => /hojas ocultas/.test(t)) && !a.dif.some((t) => /sin resultado/.test(t)) && b.dif.some((t) => /fórmulas sin resultado guardado/.test(t)) };
    });
    await paso('4 PowerPoint: 4 diapositivas del tamaño de la presentación (720 × 540)', async () => {
      const a = await convertir('presentacion.pptx');
      await foto('4-pptx');
      return { ...a, bien: a.pdf?.paginas === 4 && a.pdf.tamanos.join() === '720x540' && /^4 diapositivas/.test(a.cifra) };
    });
    await paso('5 flujo conectado: «Comprimir» lleva el PDF al Compresor sin volver a elegirlo', async () => {
      await p.click('#resultado-office [data-seguir="compresor"]'); await p.waitForSelector('#meta-archivo', { timeout: 30000 });
      const nombre = await p.textContent('.archivo-nombre');
      return { hash: await p.evaluate(() => location.hash), nombre, bien: /compresor/.test(await p.evaluate(() => location.hash)) && nombre === 'presentacion.pdf' };
    });
    await paso('6 errores útiles: un .doc antiguo y un .docx dañado no rompen nada', async () => {
      const viejo = path.join(dir, 'viejo.doc'); fs.writeFileSync(viejo, Buffer.from('D0CF11E0A1B11AE1', 'hex'));
      const roto = path.join(dir, 'roto.docx'); fs.writeFileSync(roto, 'esto no es un zip');
      await ir('#/m/office', '#b-elegir-office');
      let fc = p.waitForEvent('filechooser'); await p.click('#b-elegir-office'); await (await fc).setFiles(viejo);
      await p.waitForFunction(() => /guárdalo como \.docx/.test(document.querySelector('.estado-fijo p')?.textContent || ''));
      fc = p.waitForEvent('filechooser'); await p.click('#b-elegir-office'); await (await fc).setFiles(roto);
      await p.click('#b-convertir-office'); await p.waitForSelector('#error-office', { timeout: 60000 });
      const msg = await p.textContent('#error-office');
      return { msg: msg.slice(0, 160), bien: /dañado/.test(msg) && !(await p.isHidden('#b-convertir-office')) };
    });
    await paso('7 sin conexión: tras «Descargar», convierte un Word sin red', async () => {
      await p.goto(BASE + '#/m/office'); await p.waitForSelector('.descarga button:not([hidden])', { timeout: 30000 });
      await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 180000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/office', '#b-elegir-office');
        const a = await convertir('informe.docx');
        return { ...a, bien: a.pdf?.paginas === 3 };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  await ctl('shellVersion=32&down=false');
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
