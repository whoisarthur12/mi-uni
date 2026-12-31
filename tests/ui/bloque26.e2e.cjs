// Bloque 26: Editor de ecuaciones (INSTRUCTIONS 6.4, CONTEXT §9.15) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque26.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b26-${n}-`));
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
  const pngDe = (f) => { const b = fs.readFileSync(f); return { firma: b.subarray(1, 4).toString(), w: b.readUInt32BE(16), h: b.readUInt32BE(20), tipoColor: b[25] }; };
  const previaLista = () => p.waitForFunction(() => { const i = document.querySelector('#previa-ecuacion'); return i && !i.hidden && /^blob:/.test(i.src) && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
  const escribirTex = async (t) => { await p.fill('#latex-ecuacion', t); await p.waitForTimeout(200); };
  // Píxel de la vista previa (para ver la transparencia del PNG y el color).
  const alfaEsquina = (f) => p.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, i.width, i.height).data; let max = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > max) max = d[k]; return [d[7], max]; }, fs.readFileSync(f).toString('base64'));
  const INTEGRAL = String.raw`\int_{0}^{\infty} \frac{x^{2}}{e^{x}-1}\,dx = \frac{\pi^{4}}{15}`;
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 desde Inicio: el ejemplo se dibuja; la fórmula de aceptación (integral con límites y fracciones) también', async () => {
      await p.click('a[href="#/m/ecuaciones"]'); await p.waitForSelector('#latex-ecuacion'); const t0 = Date.now(); await previaLista(); const primera = Date.now() - t0;
      await escribirTex(INTEGRAL); await p.waitForFunction((t) => document.querySelector('#previa-ecuacion').alt === `Fórmula: ${t}`, INTEGRAL); await previaLista();
      const cifras = await p.textContent('#cifras-ecuacion'); const teclas = await p.$$eval('#teclado-ecuacion .tecla-ecuacion img[src^="blob:"]', (x) => x.length);
      await foto('1-integral');
      return { primeraMs: primera, cifras, teclas, bien: /^\d+ × \d+ px$/.test(cifras) && teclas >= 15 };
    });
    await paso('2 PNG transparente a 2×, SVG de trazos y MathML; copiar LaTeX (Chromium)', async () => {
      await p.click('#b-png-ecuacion'); await p.waitForSelector('#t-res-ecuacion-png'); const f = await bajar('#resultado-ecuacion button:has-text("Descargar")'); const png = pngDe(f); const [alfa, alfaMax] = await alfaEsquina(f);
      await p.click('#b-svg-ecuacion'); await p.waitForSelector('#t-res-ecuacion-svg'); const svg = fs.readFileSync(await bajar('#resultado-ecuacion button:has-text("Descargar")'), 'utf8');
      let latex = 'sin probar', mathml = 'sin probar';
      if (n === 'chromium') {
        await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
        await p.click('#b-copiar-latex'); await esperarEstado(/LaTeX copiado/); latex = await p.evaluate(() => navigator.clipboard.readText());
        await p.click('#b-copiar-mathml'); await esperarEstado(/MathML copiado/); mathml = (await p.evaluate(() => navigator.clipboard.readText())).slice(0, 80);
      }
      const hist = await p.$$eval('#historial-ecuacion button', (x) => x.length);
      return { png, alfa, alfaMax, svgKB: Math.round(svg.length / 1024), latexOk: latex === 'sin probar' || latex === INTEGRAL, mathml, hist,
        bien: png.firma === 'PNG' && png.tipoColor === 6 && alfa === 0 && alfaMax === 255 && png.w > 600 && /^<svg xmlns/.test(svg) && !/foreignObject|style=/.test(svg) && (latex === 'sin probar' || (latex === INTEGRAL && /^<math xmlns/.test(mathml))) && hist === 1 };
    });
    await paso('3 errores en español y se conserva la última vista correcta', async () => {
      await escribirTex(String.raw`\frac{1}{`); await p.waitForSelector('#error-ecuacion:not([hidden])');
      const e1 = await p.textContent('#error-ecuacion'); const sigue = await p.isVisible('#previa-ecuacion');
      await escribirTex(String.raw`\raiz{x}`); await p.waitForFunction(() => /desconocido/.test(document.querySelector('#error-ecuacion').textContent)); const e2 = await p.textContent('#error-ecuacion');
      await escribirTex('x^2'); await p.waitForSelector('#error-ecuacion[hidden]', { state: 'attached' });
      return { e1, e2, sigue, bien: e1 === 'Falta cerrar una llave «}».' && sigue && e2 === String.raw`Comando desconocido: \raiz.` };
    });
    await paso('4 plantillas: seleccionar «x+1» y pulsar Fracción lo pone arriba; Tab salta a la casilla; símbolo griego', async () => {
      await escribirTex('x+1'); await p.focus('#latex-ecuacion'); await p.evaluate(() => document.querySelector('#latex-ecuacion').setSelectionRange(0, 3));
      await p.click('.tecla-ecuacion[aria-label="Fracción"]');
      const tras = await p.evaluate(() => { const a = document.querySelector('#latex-ecuacion'); return { v: a.value, s: [a.selectionStart, a.selectionEnd], foco: document.activeElement === a }; });
      await p.keyboard.type('2'); const lleno = await p.inputValue('#latex-ecuacion');
      await p.keyboard.press('End'); await p.click('[data-grupo="calculo"]'); await p.click('.tecla-ecuacion[aria-label="Integral definida"]');
      await p.keyboard.type('0'); await p.keyboard.press('Tab'); await p.keyboard.type('1'); const integral = await p.inputValue('#latex-ecuacion');
      await p.waitForFunction(() => /quedan 2 casillas/.test(document.querySelector('#cifras-ecuacion').textContent), null, { timeout: 5000 }).catch(() => {}); const casillas = await p.textContent('#cifras-ecuacion'); const boton = await p.isVisible('#b-casilla');
      await p.keyboard.press('End'); await p.click('[data-grupo="griego"]'); await p.click('.tecla-ecuacion[aria-label="Letra pi"]'); const conPi = await p.inputValue('#latex-ecuacion');
      await foto('4-plantillas');
      return { tras, lleno, integral, casillas, boton, conPi,
        bien: tras.v === String.raw`\frac{x+1}{⬚}` && tras.s.join() === '11,12' && tras.foco && lleno === String.raw`\frac{x+1}{2}` && integral === String.raw`\frac{x+1}{2}\int_{0}^{1} ⬚ \, d⬚` && /quedan 2 casillas/.test(casillas) && boton && /\\pi $/.test(conPi) };
    });
    await paso('5 favoritos e historial sobreviven a recargar; opciones (blanco sobre fondo oscuro, en línea)', async () => {
      await escribirTex(String.raw`E = mc^2`); await previaLista();
      await p.click('#b-favorito'); await p.waitForSelector('dialog[open]'); await p.fill('dialog[open] input', 'Einstein'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Einstein/);
      await p.click('.plegable > summary'); await p.click('[data-op="color"][data-valor="#ffffff"]'); await p.click('[data-op="display"][data-valor="false"]'); await previaLista();
      const oscuro = await p.getAttribute('#marco-ecuacion', 'class');
      await p.reload(); await p.waitForSelector('#latex-ecuacion'); await previaLista();
      const tras = { latex: await p.inputValue('#latex-ecuacion'), fav: await p.textContent('#favoritos-ecuacion'), hist: await p.$$eval('#historial-ecuacion button', (x) => x.map((b) => b.title)), color: await p.getAttribute('[data-op="color"][data-valor="#ffffff"]', 'aria-checked') };
      await escribirTex('y'); await p.click('#favoritos-ecuacion button[data-favorito]'); const usado = await p.inputValue('#latex-ecuacion');
      return { oscuro, tras, usado, bien: /oscuro/.test(oscuro) && tras.latex === 'E = mc^2' && /Einstein/.test(tras.fav) && tras.hist[0] === INTEGRAL && tras.color === 'true' && usado === 'E = mc^2' };
    });
    await paso('6 guardar la imagen en un proyecto y funcionar sin conexión tras descargar', async () => {
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Cálculo', { plantilla: 'libre' }); });
      await p.click('#b-png-ecuacion'); await p.waitForSelector('#t-res-ecuacion-png');
      await p.click('#resultado-ecuacion button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado/);
      const recs = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.tipo}:${x.mime}`); });
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/ecuaciones', '#latex-ecuacion'); await escribirTex(String.raw`\sqrt[3]{\frac{a}{b}}`); await previaLista();
        await p.click('#b-png-ecuacion'); await p.waitForSelector('#t-res-ecuacion-png');
        return { recs, bien: recs.join() === 'grafico:image/png' };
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
