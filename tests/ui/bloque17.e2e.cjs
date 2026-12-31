// Bloque 17 (HITO MVP): aviso de privacidad en Inicio, páginas «Privacidad» y «Créditos y licencias», enlace al código
// fuente (AGPL) e interruptor de las búsquedas DOI/ISBN en Ajustes › Red. Chromium, Firefox y WebKit contra :8770.
// Uso: LANG=C.UTF-8 node tests/ui/bloque17.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet/;
const REPO = 'https://github.com/whoisarthur12/mi-uni';

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b17-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 600)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 Inicio: aviso de privacidad permanente y enlaces a Privacidad, Créditos y código fuente', async () => {
      const aviso = await p.textContent('#aviso-privacidad');
      const enlaces = await p.$$eval('.pie-inicio a', (as) => as.map((a) => ({ t: a.textContent, href: a.getAttribute('href'), target: a.target, rel: a.rel })));
      await p.click('.pie-inicio a[href="#/privacidad"]'); await p.waitForSelector('h1:has-text("Privacidad")');
      const titulo = await p.title();
      const pest = await p.getAttribute('.pestanas a[aria-current="page"]', 'data-pest');
      return { aviso, enlaces, titulo, pest, bien: /no salen de tu teléfono/.test(aviso) && enlaces.length === 3 && enlaces[2].href === REPO && enlaces[2].target === '_blank' && /noopener/.test(enlaces[2].rel) && titulo === 'Privacidad — Mi Uni' && pest === 'ajustes' };
    });
    await paso('2 Privacidad: dice la única excepción de red, que está activada y cómo apagarla', async () => {
      const t = await p.textContent('#contenido');
      await foto('2-privacidad');
      return { largo: t.length, bien: ['api.crossref.org', 'openlibrary.org', 'www.googleapis.com'].every((x) => t.includes(x)) && /Ahora están activadas/.test(t) && /Analítica, publicidad ni rastreadores/.test(t) && /AGPL-3\.0/.test(t) };
    });
    await paso('3 Créditos: licencia AGPL, enlaces al código y librerías desde VERSIONS.md', async () => {
      await ir('#/creditos', '#creditos .credito');
      const libs = await p.$$eval('#creditos .credito-nombre', (e) => e.map((x) => x.textContent));
      const enlaces = await p.$$eval('#contenido a[target="_blank"]', (as) => as.map((a) => a.href));
      await foto('3-creditos');
      return { libs, enlaces, bien: libs.length >= 6 && libs.some((x) => /Ghostscript/.test(x)) && libs.some((x) => /citeproc/.test(x)) && enlaces.includes(REPO) && enlaces.includes(`${REPO}/blob/main/LICENSES.md`) };
    });
    await paso('4 Ajustes › Red: apagar las búsquedas se recuerda, Citas lo dice y no sale nada', async () => {
      await ir('#/ajustes/red', '#consultas-externas');
      const antes = await p.isChecked('#consultas-externas');
      await p.uncheck('#consultas-externas'); await p.waitForFunction(() => /desactivadas/.test(document.querySelector('.estado-fijo p')?.textContent || ''));
      await p.reload(); await p.waitForSelector('#consultas-externas'); const recordado = await p.isChecked('#consultas-externas');
      await ir('#/privacidad', 'h1:has-text("Privacidad")'); const priv = await p.textContent('#contenido');
      await ir('#/m/citas', '#aviso-red'); const aviso = await p.textContent('#aviso-red');
      const peticiones = ajenas.length;
      await p.fill('#doi-isbn', '10.1038/nature12373'); await p.click('#b-buscar');
      await p.waitForFunction(() => /desactivadas/.test(document.querySelector('.estado-fijo p')?.textContent || ''), null, { timeout: 10000 });
      const msg = await p.textContent('.estado-fijo p');
      await foto('4-citas-sin-busquedas');
      await ir('#/ajustes/red', '#consultas-externas'); await p.check('#consultas-externas');
      await p.waitForFunction(() => /activadas/.test(document.querySelector('.estado-fijo p')?.textContent || ''));
      await ir('#/m/citas', '#aviso-red'); const aviso2 = await p.textContent('#aviso-red');
      return { antes, recordado, aviso, msg, aviso2, bien: antes && !recordado && /Ahora están desactivadas/.test(priv) && /desactivadas en Ajustes › Red/.test(aviso) && /desactivadas en Ajustes › Red/.test(msg) && ajenas.length === peticiones && /solo ese número/.test(aviso2) };
    });
    await paso('5 sin conexión: Privacidad y Créditos están en el shell', async () => {
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/creditos'); await p.waitForSelector('#creditos .credito', { timeout: 30000 });
        await ir('#/privacidad', 'h1:has-text("Privacidad")');
        return { bien: true };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  await ctl('shellVersion=22&down=false');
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
