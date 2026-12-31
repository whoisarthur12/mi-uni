// Bloque 28: flujos conectados (CONTEXT §10, INSTRUCTIONS Fase 8): el PDF pasa por el núcleo a otra herramienta en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque28.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b28-${n}-`));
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
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 Portada → Unir: el PDF de la portada llega a Unir sin descargarlo ni elegirlo', async () => {
      await p.click('a[href="#/m/portadas"]'); await p.waitForSelector('#f-titulo'); await p.fill('#f-titulo', 'Informe de laboratorio');
      await p.click('button:has-text("Crear el PDF")'); await p.waitForSelector('.ventana [data-seguir]', { timeout: 60000 });
      const ofrece = await p.$$eval('.ventana [data-seguir]', (x) => x.map((b) => b.dataset.seguir));
      await p.click('.ventana [data-seguir="unir"]'); await p.waitForSelector('.recurso-nombre', { timeout: 30000 });
      const hash = await p.evaluate(() => location.hash); const nombres = await p.$$eval('.recurso-nombre', (x) => x.map((e) => e.textContent));
      await esperarEstado(/Llegó de otra herramienta/);
      return { ofrece, hash, nombres, bien: ofrece.join() === 'compresor,unir' && hash === '#/m/unir' && nombres.length === 1 && /\.pdf$/.test(nombres[0]) };
    });
    await paso('2 Unir → Comprimir: el PDF creado llega al Compresor; Unir no se ofrece a sí mismo', async () => {
      await p.click('button.pildora-prim.ancho:has-text("Crear PDF")'); await p.waitForSelector('#t-res-unir', { timeout: 60000 });
      const ofrece = await p.$$eval('.ventana [data-seguir]', (x) => x.map((b) => b.dataset.seguir));
      await p.click('.ventana [data-seguir="compresor"]'); await p.waitForSelector('.archivo-nombre', { timeout: 30000 });
      const nombre = await p.textContent('.archivo-nombre');
      await p.waitForFunction(() => !/revisando/.test(document.querySelector('#meta-archivo')?.textContent || 'revisando'), null, { timeout: 30000 });
      const meta = await p.textContent('#meta-archivo');
      return { ofrece, nombre, meta, bien: ofrece.join() === 'compresor' && /\.pdf$/.test(nombre) && /página/.test(meta) };
    });
    await paso('3 el buzón se vacía al recoger: volver a Unir o al Compresor no trae archivos viejos', async () => {
      await ir('#/', '.rejilla .tarjeta'); await ir('#/m/unir', 'button:has-text("Añadir PDF")'); const enUnir = await p.$$eval('.recurso-nombre', (x) => x.length);
      await ir('#/', '.rejilla .tarjeta'); await ir('#/m/compresor', 'h1'); await p.waitForTimeout(500); const enComp = await p.$$eval('.archivo-nombre', (x) => x.filter((e) => e.offsetParent).length);
      return { enUnir, enComp, bien: enUnir === 0 && enComp === 0 };
    });
    await paso('4 ayuda corta: las 23 herramientas (con Office a PDF) muestran «¿Cómo se usa?» plegado bajo el título', async () => {
      const ids = await p.evaluate(async () => (await import('./js/shell/registry.js')).HERRAMIENTAS.filter((t) => t.estado === 'disponible').map((t) => t.id));
      const sin = [];
      for (const id of ids) {
        await ir('#/', '.rejilla .tarjeta'); await ir(`#/m/${id}`, 'details.ayuda-modulo');
        const ok = await p.evaluate(() => { const d = document.querySelector('details.ayuda-modulo'); return !d.open && d.previousElementSibling?.tagName === 'H1' && d.querySelectorAll('li').length >= 1; });
        if (!ok) sin.push(id);
      }
      await p.click('details.ayuda-modulo > summary'); const abierta = await p.$eval('details.ayuda-modulo', (d) => d.open && d.querySelector('li').offsetHeight > 0);
      return { total: ids.length, sin, abierta, bien: ids.length === 23 && !sin.length && abierta };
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
