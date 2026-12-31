// Bloque 24: Gráficos desde datos pegados (INSTRUCTIONS 6.1, CONTEXT §9.12) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque24.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b24-${n}-`));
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
  const EXCEL = 'Mes\tIngresos\tGastos\nEnero\t12.450,50\t9.870,25\nFebrero\t13.100,00\t10.250,75\nMarzo\t11.875,30\t9.990,00\nAbril\t14.020,80\t10.400,10\n';
  const pngDe = (f) => { const b = fs.readFileSync(f); return { firma: b.subarray(1, 4).toString(), w: b.readUInt32BE(16), h: b.readUInt32BE(20), kb: Math.round(b.length / 1024) }; };
  const previaLista = () => p.waitForFunction(() => { const i = document.querySelector('#previa-grafico'); return i && /^blob:/.test(i.src) && i.complete && i.naturalWidth > 0; });
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 aceptación: pegar de Excel con coma decimal → columnas y números correctos, gráfico dibujado', async () => {
      await p.click('a[href="#/m/graficos"]'); await p.waitForSelector('#datos-grafico');
      await p.fill('#datos-grafico', EXCEL); await previaLista();
      const resumen = await p.textContent('#resumen-datos'); const nota = await p.textContent('#nota-decimal');
      const series = await p.$$eval('.series-grafico input:checked', (x) => x.map((e) => e.nextElementSibling.textContent));
      await p.click('#tabla-grafico summary'); const celdas = await p.$$eval('#tabla-grafico td', (x) => x.slice(0, 2).map((e) => e.textContent));
      const alt = await p.getAttribute('#previa-grafico', 'alt'); await foto('1-excel');
      return { resumen, nota, series, celdas, alt, bien: /4 filas y 3 columnas, de Excel/.test(resumen) && /Detectado: coma/.test(nota) && series.join() === 'Ingresos,Gastos' && celdas.join('|') === '12.450,5|9.870,25' && /Barras: Ingresos, Gastos por Mes/.test(alt) };
    });
    await paso('2 cambiar el separador decimal cambia los números (por eso se confirma)', async () => {
      await p.click('[data-decimal="."]'); const celdas = await p.$$eval('#tabla-grafico td', (x) => x.slice(0, 2).map((e) => e.textContent));
      await p.click('[data-decimal=","]'); const vuelta = await p.$$eval('#tabla-grafico td', (x) => x.slice(0, 2).map((e) => e.textContent));
      return { celdas, vuelta, bien: celdas.join('|') !== vuelta.join('|') && vuelta.join('|') === '12.450,5|9.870,25' };
    });
    await paso('3 los 8 tipos se dibujan sin error; título y ejes; el estilo se conserva al cambiar de tipo', async () => {
      await p.fill('#titulo-grafico', 'Ingresos y gastos'); await p.fill('#eje-y', 'RD$');
      await p.click('summary:has-text("Estilo y tamaño")'); await p.check('#con-etiquetas'); await p.click('[data-op="paleta"][data-valor="tol"]');
      const out = {}; let bien = true;
      for (const t of await p.$$eval('[data-op="tipo"]', (x) => x.map((e) => e.dataset.valor))) {
        await p.click(`[data-op="tipo"][data-valor="${t}"]`); await previaLista();
        const errores = await p.$$eval('#avisos-grafico li', (x) => x.map((e) => e.textContent));
        out[t] = errores.join(' ') || 'ok';
        // La dispersión necesita un eje X de números: con «Mes» lo explica en lugar de fallar.
        if (t === 'dispersion' ? !/eje X debe tener números/.test(out[t]) : /No hay|no tienen|debe/.test(out[t])) bien = false;
      }
      const abierto = await p.$eval('details.plegable:has(#con-etiquetas)', (e) => e.open);
      await p.click('[data-op="tipo"][data-valor="barras"]'); await p.waitForSelector('#b-png-grafico', { state: 'visible' }); await previaLista(); await foto('3-tipos');
      return { ...out, abierto, bien: bien && abierto };
    });
    await paso('4 exportar PNG a 2× y 3× (nítido), SVG vectorial; se recuerda al recargar', async () => {
      await p.click('#b-png-grafico'); await p.waitForSelector('#t-res-grafico-png'); const p2 = pngDe(await bajar('#resultado-grafico button:has-text("Descargar")'));
      await p.click('[data-op="escala"][data-valor="3"]'); await p.click('#b-png-grafico'); await p.waitForSelector('#t-res-grafico-png'); const p3 = pngDe(await bajar('#resultado-grafico button:has-text("Descargar")'));
      await p.click('#b-svg-grafico'); await p.waitForSelector('#t-res-grafico-svg'); const svg = fs.readFileSync(await bajar('#resultado-grafico button:has-text("Descargar")'), 'utf8');
      await p.reload(); await p.waitForSelector('#datos-grafico'); await previaLista();
      const tras = { titulo: await p.inputValue('#titulo-grafico'), datos: (await p.inputValue('#datos-grafico')).length, paleta: await p.getAttribute('[data-op="paleta"][data-valor="tol"]', 'aria-checked') };
      return { p2, p3, svgKB: Math.round(svg.length / 1024), tras,
        bien: p2.firma === 'PNG' && p2.w === 1920 && p2.h === 1080 && p3.w === 2880 && p3.h === 1620 && /^<svg xmlns/.test(svg) && /Ingresos y gastos/.test(svg) && tras.titulo === 'Ingresos y gastos' && tras.datos === EXCEL.length && tras.paleta === 'true' };
    });
    await paso('5 CSV en inglés importado, JSON pegado, y guardar el gráfico en un proyecto (tipo grafico)', async () => {
      const f = path.join(dir, 'datos.csv'); fs.writeFileSync(f, 'Year,Value\n2020,"1,500.5"\n2021,"2,000.25"\n2022,"2,750"\n');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-importar-datos')]); await fc.setFiles(f); await esperarEstado(/datos\.csv/);
      const nota = await p.textContent('#nota-decimal'); const csv = await p.$$eval('#tabla-grafico td', (x) => x.map((e) => e.textContent));
      await p.fill('#datos-grafico', '[{"curso":"A","notas":85},{"curso":"B","notas":92.5}]'); await previaLista();
      const json = await p.textContent('#resumen-datos');
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Informe', { plantilla: 'libre' }); });
      await p.click('#b-png-grafico'); await p.waitForSelector('#t-res-grafico-png');
      await p.click('#resultado-grafico button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado/);
      const recs = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.tipo}:${x.mime}`); });
      return { nota, csv, json, recs, bien: /Detectado: punto/.test(nota) && csv.slice(0, 3).join('|') === '1,500.5|2,000.25|2,750' && /2 filas y 2 columnas, JSON/.test(json) && recs.join() === 'grafico:image/png' };
    });
    await paso('6 sin conexión tras descargar: pega, dibuja y exporta', async () => {
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/graficos', '#datos-grafico'); await p.fill('#datos-grafico', EXCEL); await previaLista();
        await p.click('#b-png-grafico'); await p.waitForSelector('#t-res-grafico-png');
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
