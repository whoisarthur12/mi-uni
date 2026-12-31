// Bloque 25: Diagramas desde texto (INSTRUCTIONS 6.2, CONTEXT §9.13) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque25.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b25-${n}-`));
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
  const pngDe = (f) => { const b = fs.readFileSync(f); return { firma: b.subarray(1, 4).toString(), w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
  const previaLista = () => p.waitForFunction(() => { const i = document.querySelector('#previa-diagrama'); return i && /^blob:/.test(i.src) && i.complete && i.naturalWidth > 0; });
  const escribirTexto = async (t) => { await p.fill('#texto-diagrama', t); await p.waitForTimeout(250); await previaLista(); };
  const pdfDe = async (f) => { const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js')); const b = fs.readFileSync(f); const d = await L.PDFDocument.load(b); const t = d.getPage(0).getSize(); return { kb: Math.round(b.length / 102.4) / 10, w: Math.round(t.width), h: Math.round(t.height), paginas: d.getPageCount() }; };
  const TREINTA = Array.from({ length: 29 }, (_, i) => `N${Math.floor(i / 2)}[Paso ${Math.floor(i / 2)}] --> N${i + 1}[Paso número ${i + 1}]`).join('\n') + '\nN29 --> N3\nN14 -.->|vuelve| N0';
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 desde Inicio: el ejemplo de flujo se dibuja; texto llano con una pregunta (rombo) en vivo', async () => {
      await p.click('a[href="#/m/diagramas"]'); await p.waitForSelector('#texto-diagrama'); await previaLista();
      const ej = await p.textContent('#cifras-diagrama');
      await escribirTexto('Inicio -> Leer los datos -> ¿Son válidos?\n¿Son válidos? -->|Sí| Guardar\n¿Son válidos? -->|No| Leer los datos');
      const cifras = await p.textContent('#cifras-diagrama'); const alt = await p.getAttribute('#previa-diagrama', 'alt');
      await escribirTexto('A[Hola] -->\nsubgraph X\nA --> B'); const errores = await p.$$eval('#errores-diagrama li', (x) => x.map((e) => e.textContent));
      await foto('1-flujo');
      return { ej, cifras, alt, errores, bien: /^8 pasos/.test(ej) && /^4 pasos/.test(cifras) && /Diagrama de flujo, 4 pasos/.test(alt) && errores.length === 2 && /^Línea 1: /.test(errores[0]) && /^Línea 2: .*no se admite/.test(errores[1]) };
    });
    await paso('2 aceptación: 30 nodos se dibujan y exportan a PNG, SVG y PDF (a la medida y en Carta) sin errores', async () => {
      const t0 = Date.now(); await escribirTexto(TREINTA); const ms = Date.now() - t0;
      const cifras = await p.textContent('#cifras-diagrama'); const errores = await p.$$eval('#errores-diagrama li', (x) => x.length);
      await p.click('#b-png-diagrama'); await p.waitForSelector('#t-res-diagrama-png'); const png = pngDe(await bajar('#resultado-diagrama button:has-text("Descargar")'));
      await p.click('#b-svg-diagrama'); await p.waitForSelector('#t-res-diagrama-svg'); const svg = fs.readFileSync(await bajar('#resultado-diagrama button:has-text("Descargar")'), 'utf8');
      await p.click('#b-pdf-diagrama'); await p.waitForSelector('#t-res-diagrama-pdf'); const pdf = await pdfDe(await bajar('#resultado-diagrama button:has-text("Descargar")'));
      await p.click('[data-op="papel"][data-valor="carta"]'); await p.click('#b-pdf-diagrama'); await p.waitForSelector('#t-res-diagrama-pdf'); const carta = await pdfDe(await bajar('#resultado-diagrama button:has-text("Descargar")'));
      await foto('2-treinta');
      return { ms, cifras, errores, png, svgKB: Math.round(svg.length / 1024), pdf, carta,
        bien: /^30 pasos/.test(cifras) && errores === 0 && png.firma === 'PNG' && png.w > 600 && /^<svg xmlns/.test(svg) && !/foreignObject/.test(svg) && pdf.paginas === 1 && pdf.kb < 40 && [carta.w, carta.h].sort((a, b) => a - b).join('x') === '612x792' };
    });
    await paso('3 mapa mental y línea de tiempo (ejemplos), tema oscuro y letra grande', async () => {
      await p.click('[data-modo="mapa"]'); await previaLista(); const mapa = await p.textContent('#cifras-diagrama');
      await p.click('[data-op="tema"][data-valor="oscuro"]'); await p.click('[data-op="tam"][data-valor="grande"]'); await previaLista();
      // Color del fondo de la vista previa (esquina): el tema oscuro es #1f1f1d.
      const oscuro = await p.evaluate(async () => { const i = document.querySelector('#previa-diagrama'); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 40, 40); const d = x.getImageData(1, 1, 1, 1).data; return d[0] < 50 && d[1] < 50 && d[2] < 50; });
      await foto('3-mapa');
      await p.click('[data-modo="linea"]'); await previaLista(); const linea = await p.textContent('#cifras-diagrama');
      await p.click('#ejemplos-diagrama button:has-text("Mi semestre")'); await previaLista(); const semestre = await p.textContent('#cifras-diagrama');
      return { mapa, oscuro, linea, semestre, bien: /^18 ideas/.test(mapa) && oscuro && /^5 hitos/.test(linea) && /^5 hitos/.test(semestre) };
    });
    await paso('4 «Mis diagramas»: guardar, cambiar, abrir y borrar; el texto de cada modo se recuerda al recargar', async () => {
      await p.click('[data-modo="flujo"]'); await escribirTexto('A[Mi proceso] --> B[Fin]');
      await p.click('#b-guardar-diagrama'); await p.waitForSelector('dialog[open]'); await p.fill('dialog[open] input', 'Proceso de inscripción'); await p.click('dialog[open] button[value=ok]');
      await esperarEstado(/Guardado «Proceso de inscripción»/);
      await p.click('[data-modo="mapa"]'); await previaLista(); await p.waitForTimeout(150);
      await p.reload(); await p.waitForSelector('#texto-diagrama'); await previaLista();
      const modoTras = await p.getAttribute('[data-modo="mapa"]', 'aria-checked'); const temaTras = await p.getAttribute('[data-op="tema"][data-valor="oscuro"]', 'aria-checked');
      await p.click('#lista-diagramas button[data-diagrama]'); await previaLista();
      const abierto = { modo: await p.getAttribute('[data-modo="flujo"]', 'aria-checked'), texto: await p.inputValue('#texto-diagrama') };
      await p.click('#lista-diagramas button[aria-label^="Borrar"]'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => /Todavía no guardaste/.test(document.querySelector('#lista-diagramas').textContent)); const vacia = await p.textContent('#lista-diagramas');
      return { modoTras, temaTras, abierto, vacia, bien: modoTras === 'true' && temaTras === 'true' && abierto.modo === 'true' && abierto.texto === 'A[Mi proceso] --> B[Fin]' && /Todavía no guardaste/.test(vacia) };
    });
    await paso('5 guardar el PDF en un proyecto (tipo diagrama)', async () => {
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Biología', { plantilla: 'libre' }); });
      await p.click('#b-pdf-diagrama'); await p.waitForSelector('#t-res-diagrama-pdf');
      await p.click('#resultado-diagrama button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado/);
      const recs = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.tipo}:${x.mime}`); });
      return { recs, bien: recs.join() === 'diagrama:application/pdf' };
    });
    await paso('6 sin conexión tras descargar: los ejemplos y el PDF funcionan', async () => {
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/diagramas', '#texto-diagrama'); await p.click('[data-modo="linea"]'); await previaLista();
        await p.click('#b-pdf-diagrama'); await p.waitForSelector('#t-res-diagrama-pdf');
        return { bien: true };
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
