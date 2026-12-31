// Bloque 19: Escáner (INSTRUCTIONS 4.1, ADR-016) en Chromium, Firefox y WebKit contra pages-server.cjs (:8770).
// Fotos sintéticas de 12 MP generadas al empezar (spikes/s2-escaner/tools/fotos_sinteticas.py, con esquinas conocidas).
// Uso: LANG=C.UTF-8 node tests/ui/bloque19.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1; FX_ESCANER=dir ya generado)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const RAIZ = path.join(__dirname, '../..');
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

/** Genera (o reutiliza) las fotos: 12 enteras y 4 cortadas, con verdad.json. */
function fotos() {
  if (process.env.FX_ESCANER && fs.existsSync(path.join(process.env.FX_ESCANER, 'verdad.json'))) return process.env.FX_ESCANER;
  const dir = process.env.FX_ESCANER || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-escaner-fx-'));
  fs.mkdirSync(dir, { recursive: true });
  const pag = fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-escaner-pag-'));
  // Páginas de texto: un PDF de texto de las pruebas renderizado con pdftoppm, o, si no hay, una página dibujada.
  execFileSync('python3', ['-I', '-c', `
from PIL import Image, ImageDraw
for k in range(3):
    im = Image.new('RGB', (1275, 1650), (250, 249, 245)); d = ImageDraw.Draw(im)
    for y in range(150, 1500, 34):
        for x in range(120, 1150, 110): d.rectangle([x, y, x + 80 + (x * y + k) % 25, y + 14], fill=(30, 30, 30))
    im.save('${pag}/p-%d.png' % k)`]);
  execFileSync('python3', ['-I', path.join(RAIZ, 'spikes/s2-escaner/tools/fotos_sinteticas.py'), ...[0, 1, 2].map((k) => path.join(pag, `p-${k}.png`)), dir], { stdio: 'ignore' });
  return dir;
}

async function caso(n, dirFotos, L) {
  const verdad = JSON.parse(fs.readFileSync(path.join(dirFotos, 'verdad.json'), 'utf8'));
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b19-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const esperarEstado = (re, timeout = 60000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout });
  const esquinasEnPantalla = () => p.$$eval('#editor-esquinas .esquina', (as) => as.map((a) => [parseFloat(a.style.left) / 100, parseFloat(a.style.top) / 100]));
  const elegir = async (nombres) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-elegir-fotos')]); await fc.setFiles(nombres.map((x) => path.join(dirFotos, x))); };
  const aceptarEsquinas = async () => { await p.waitForSelector('#b-esquinas-ok', { timeout: 60000 }); await p.click('#b-esquinas-ok'); };
  const paginas = () => p.$$eval('#paginas-escaner li', (l) => l.length);
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 elegir 3 fotos: la app propone las esquinas (cerca de las verdaderas), se arrastran y se aceptan', async () => {
      await p.click('a[href="#/m/escaner"]'); await p.waitForSelector('#b-tomar');
      const capture = await p.evaluate(() => { const o = document.createElement; let attr = null; document.createElement = function (t) { const e = o.call(document, t); if (t === 'input') { const s = e.setAttribute.bind(e); e.setAttribute = (k, v) => { if (k === 'capture') attr = v; s(k, v); }; e.click = () => {}; } return e; }; document.querySelector('#b-tomar').click(); document.createElement = o; return attr; });
      const nombres = ['foto-01-madera.jpg', 'foto-04-gris.jpg', 'foto-07-tela.jpg'];
      await elegir(nombres);
      const errores = []; let arrastre = null;
      for (const [k, nombre] of nombres.entries()) {
        await p.waitForSelector('#editor-esquinas:not([hidden]) .esquina', { timeout: 60000 });
        const q = await esquinasEnPantalla(); const v = verdad[nombre].esquinas.map(([x, y]) => [x / 4032, y / 3024]);
        errores.push(+Math.max(...q.map((c, i) => Math.hypot((c[0] - v[i][0]) * 4032, (c[1] - v[i][1]) * 3024) / Math.hypot((v[0][0] - v[2][0]) * 4032, (v[0][1] - v[2][1]) * 3024) * 100)).toFixed(2));
        if (k === 1) { // arrastrar la esquina superior izquierda 30 px y volver a «Las detectadas»
          const a = await p.$('#editor-esquinas .esquina'); const b = await a.boundingBox();
          await p.mouse.move(b.x + 22, b.y + 22); await p.mouse.down(); await p.mouse.move(b.x + 52, b.y + 52, { steps: 4 }); await p.mouse.up();
          const tras = (await esquinasEnPantalla())[0];
          await p.keyboard.press('ArrowRight');
          const teclado = (await esquinasEnPantalla())[0];
          await foto('1-esquinas');
          await p.click('#editor-esquinas button:has-text("Las detectadas")');
          arrastre = { movio: Math.hypot(tras[0] - q[0][0], tras[1] - q[0][1]) > 0.02, teclado: teclado[0] > tras[0], volvio: JSON.stringify(await esquinasEnPantalla()) === JSON.stringify(q) };
        }
        await aceptarEsquinas();
        await p.waitForFunction((m) => document.querySelectorAll('#paginas-escaner li').length === m, k + 1, { timeout: 60000 });
      }
      await esperarEstado(/3 páginas añadidas/);
      await foto('1-lista');
      return { capture, errores, arrastre, paginas: await paginas(),
        bien: capture === 'environment' && errores.every((e) => e < 2.5) && arrastre.movio && arrastre.teclado && arrastre.volvio && (await paginas()) === 3 };
    });
    await paso('2 ordenar, girar, filtro B/N y Crear PDF: 3 páginas Carta, guardadas en un proyecto', async () => {
      const antes = await p.$$eval('#paginas-escaner img', (i) => i.map((x) => x.src));
      await p.click('#paginas-escaner li:nth-child(2) .subir');
      const despues = await p.$$eval('#paginas-escaner img', (i) => i.map((x) => x.src));
      await p.click('#paginas-escaner li:nth-child(3) button[aria-label^="Girar"]'); await esperarEstado(/./, 5000).catch(() => {});
      await p.waitForFunction(() => !document.querySelector('#b-crear-escaneo').disabled, null, { timeout: 60000 });
      await p.check('#filtro-bn'); await esperarEstado(/Listo/);
      await p.click('#b-crear-escaneo'); await p.waitForSelector('#t-res-escaner', { timeout: 120000 });
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('.ventana button:has-text("Descargar")')]);
      const f = path.join(dir, d.suggestedFilename()); await d.saveAs(f);
      if (!process.env.SIN_FOTOS) fs.copyFileSync(f, path.join(CAPT, `${n}-escaneo-bn.pdf`));
      const doc = await L.PDFDocument.load(fs.readFileSync(f)); const tams = doc.getPages().map((x) => x.getSize()).map((s) => `${Math.round(s.width)}x${Math.round(s.height)}`);
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Apuntes de Química', { plantilla: 'libre' }); });
      await p.click('.ventana button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await esperarEstado(/Guardado en el proyecto/);
      const rec = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const [x] = await P.listarTodosRecursos(); return `${x.nombre}|${x.origen}|${x.mime}`; });
      await foto('2-resultado');
      return { ordenCambio: antes[0] === despues[1] && antes[1] === despues[0], nombre: d.suggestedFilename(), kb: Math.round(fs.statSync(f).size / 1024), tams, rec,
        bien: antes[0] === despues[1] && doc.getPageCount() === 3 && tams.filter((t) => t === '612x792').length === 2 && tams.includes('792x612') && /\|escaner\|application\/pdf$/.test(rec) };
    });
    await paso('3 aceptación: 10 páginas con «Mejorado» → PDF ≤ 5 MB', async () => {
      await p.check('#filtro-mejorado'); await esperarEstado(/Listo/); // el filtro se elige con páginas en la lista
      while (await paginas()) await p.click('#paginas-escaner li:first-child button[aria-label^="Quitar"]');
      const diez = Object.keys(verdad).filter((x) => verdad[x].entera).slice(0, 10);
      await elegir(diez);
      for (let k = 0; k < 10; k++) { await aceptarEsquinas(); await p.waitForFunction((m) => document.querySelectorAll('#paginas-escaner li').length === m, k + 1, { timeout: 60000 }); }
      await esperarEstado(/10 páginas añadidas/);
      const t0 = Date.now(); await p.click('#b-crear-escaneo'); await p.waitForSelector('#t-res-escaner', { timeout: 180000 }); const ms = Date.now() - t0;
      const cifra = await p.textContent('#resultado-escaner .cifra, .ventana .cifra');
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('.ventana button:has-text("Descargar")')]);
      const f = path.join(dir, 'diez.pdf'); await d.saveAs(f); const bytes = fs.statSync(f).size;
      if (!process.env.SIN_FOTOS) fs.copyFileSync(f, path.join(CAPT, `${n}-escaneo-10.pdf`));
      const doc = await L.PDFDocument.load(fs.readFileSync(f));
      return { cifra, mb: +(bytes / 1048576).toFixed(2), paginas: doc.getPageCount(), msArmar: ms, bien: doc.getPageCount() === 10 && bytes <= 5 * 1048576 };
    });
    await paso('4 sin conexión tras descargar: detecta y endereza igual', async () => {
      await ir('#/m/escaner', '#b-tomar');
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/escaner', '#b-elegir-fotos');
        await elegir(['foto-02-oscura.jpg']); await aceptarEsquinas();
        await p.waitForFunction(() => document.querySelectorAll('#paginas-escaner li').length === 1, null, { timeout: 60000 });
        await p.click('#b-crear-escaneo'); await p.waitForSelector('#t-res-escaner', { timeout: 120000 });
        return { bien: true };
      } finally { await sinRed(n, ctx, false); }
    });
    await paso('5 hoja cortada: avisa que se revisen las esquinas', async () => {
      while (await paginas()) await p.click('#paginas-escaner li:first-child button[aria-label^="Quitar"]');
      await elegir(['foto-13-madera-cortada.jpg']);
      await p.waitForSelector('#editor-esquinas:not([hidden]) #aviso-esquinas', { timeout: 60000 });
      const aviso = await p.textContent('#aviso-esquinas');
      await p.click('#editor-esquinas button:has-text("Cancelar")');
      return { aviso, bien: /No se distingue bien/.test(aviso) };
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const dirFotos = fotos();
  const L = await import(path.join(RAIZ, 'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  await ctl('shellVersion=24&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, dirFotos, L);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
