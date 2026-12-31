// Bloque 18: Ajustes como panel de secciones y bibliografía en PDF (para unirla con la portada y el trabajo: flujo de
// referencia del MVP, paso 4). Chromium, Firefox y WebKit contra pages-server.cjs (:8770).
// Uso: LANG=C.UTF-8 node tests/ui/bloque18.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const ESPERADO = /Refused to apply a stylesheet/;

async function caso(n, veinte, L) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b18-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const esperarEstado = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout: 30000 });
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 Ajustes: panel de secciones, cada una en su pantalla y «‹ Ajustes» para volver', async () => {
      await p.click('.pestanas a[data-pest="ajustes"]'); await p.waitForSelector('.panel-ajustes');
      const filas = await p.$$eval('.fila-ajuste', (fs) => fs.map((f) => ({ id: f.dataset.seccion, href: f.getAttribute('href'), alto: Math.round(f.getBoundingClientRect().height) })));
      await foto('1-panel');
      const visitas = [];
      for (const f of filas) {
        await p.click(`.fila-ajuste[data-seccion="${f.id}"]`); await p.waitForFunction((h) => location.hash === h, f.href);
        // El hash cambia antes de que llegue «hashchange»: hasta entonces sigue en pantalla el panel (título «Ajustes»).
        await p.waitForFunction(() => !document.querySelector('.panel-ajustes') && document.querySelector('h1') && document.title.startsWith(document.querySelector('h1').firstChild.textContent.replace(/\.\s*$/, '').trim()));
        const titulo = await p.title();
        const pest = await p.getAttribute('.pestanas a[aria-current="page"]', 'data-pest');
        visitas.push(`${f.id}:${titulo.replace(' — Mi Uni', '')}:${pest}`);
        if (await p.$('.volver-ajustes')) await p.click('.volver-ajustes'); else await ir('#/ajustes', '.panel-ajustes');
        await p.waitForSelector('.panel-ajustes');
      }
      await ir('#/ajustes/red', '#consultas-externas'); const soloRed = !(await p.$('[data-clave=nombre]')) && !(await p.$('.segmentos'));
      await foto('1-red');
      await ir('#/ajustes/no-existe', '.panel-ajustes'); const noExiste = await p.textContent('.estado-error');
      return { filas: filas.map((f) => f.id), visitas, soloRed, noExiste,
        bien: filas.length === 9 && filas.every((f) => f.alto >= 44) && visitas.length === 9 && visitas.every((v) => v.endsWith(':ajustes')) && visitas.includes('red:Red y privacidad:ajustes') && soloRed && /no existe/.test(noExiste) };
    });
    await paso('2 Citas: bibliografía APA 7 en PDF (Carta, Times, sangría) con 20 fuentes', async () => {
      await p.evaluate(async (v) => { const F = await import('./js/core/fuentes.js'); await F.importarFuentes(v); const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Informe de Biología', { plantilla: 'trabajo' }); }, veinte);
      await ir('#/m/citas', '#b-pdf'); await p.waitForFunction(() => document.querySelectorAll('#bibliografia .referencia').length === 20, null, { timeout: 30000 });
      await p.click('#b-pdf'); await p.waitForSelector('#resultado-citas:not([hidden]) .ventana');
      const titulo = await p.textContent('#t-res-citas');
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#resultado-citas button:has-text("Descargar")')]);
      const f = path.join(dir, d.suggestedFilename()); await d.saveAs(f);
      if (!process.env.SIN_FOTOS) fs.copyFileSync(f, path.join(CAPT, `${n}-bibliografia.pdf`));
      const bytes = fs.readFileSync(f); const doc = await L.PDFDocument.load(bytes);
      const tam = doc.getPage(0).getSize();
      await foto('2-citas-pdf');
      return { nombre: d.suggestedFilename(), titulo, kb: Math.round(bytes.length / 1024), paginas: doc.getPageCount(), tam,
        bien: /\.pdf$/.test(d.suggestedFilename()) && /PDF, \d+ páginas?/.test(titulo) && doc.getPageCount() >= 2 && tam.width === 612 && tam.height === 792 && doc.getTitle() === 'Referencias' };
    });
    await paso('3 guardar el PDF en el proyecto y unirlo desde «Unir y ordenar»', async () => {
      await p.click('#resultado-citas .ventana button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await esperarEstado(/Guardado en el proyecto/);
      const rec = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const [x] = await P.listarTodosRecursos(); return `${x.nombre}|${x.origen}|${x.mime}`; });
      await ir('#/m/unir', 'button:has-text("Usar PDF de un proyecto")');
      await p.click('button:has-text("Usar PDF de un proyecto")'); await p.waitForSelector('dialog[open] input[type=checkbox]');
      await p.check('dialog[open] input[type=checkbox]'); await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => /Referencias/.test(document.querySelector('.archivos-unir')?.textContent || ''), null, { timeout: 30000 });
      const lista = (await p.textContent('.archivos-unir')).replace(/\s+/g, ' ').slice(0, 300);
      await foto('3-unir');
      return { rec, lista, bien: /^Referencias.*\.pdf\|citas\|application\/pdf$/.test(rec) && /Referencias/.test(lista) };
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const raiz = path.join(__dirname, '../..');
  const veinte = JSON.parse(fs.readFileSync(path.join(raiz, 'tests/fixtures/fuentes-20.json'), 'utf8'));
  const L = await import(path.join(raiz, 'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  await ctl('shellVersion=25&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, veinte, L);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
