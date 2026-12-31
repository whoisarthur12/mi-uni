// Bloque 23: Plantillas imprimibles (INSTRUCTIONS 5.2, CONTEXT §9.11) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque23.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b23-${n}-`));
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
  const bajarPdf = async () => { const f = await bajar('#resultado-plantilla button:has-text("Descargar")'); const b = fs.readFileSync(f); const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
    const d = await L.PDFDocument.load(b); const t = d.getPage(0).getSize(); return { kb: Math.round(b.length / 102.4) / 10, paginas: d.getPageCount(), w: Math.round(t.width * 100) / 100, h: Math.round(t.height * 100) / 100, nombre: path.basename(f) }; };
  const crear = async () => { await p.click('#b-crear-plantilla'); await p.waitForSelector('#t-res-plantilla'); return bajarPdf(); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await p.evaluate(async () => { const A = await import('./js/core/ajustes.js'); await A.cargarAjustes(); await A.guardarAjustes({ perfil: { nombre: 'Ana Pérez', universidad: 'UASD', carrera: 'Medicina' }, cursos: [{ id: 'c1', nombre: 'Biología Celular' }], formato: { papel: 'a4' } }); });
    await paso('1 desde Inicio: la rayada en el papel de Ajustes (A4) con el nombre del perfil; PDF exacto y liviano', async () => {
      await p.click('a[href="#/m/plantillas"]'); await p.waitForSelector('#previa-plantilla');
      const tarjetas = await p.$$eval('.tarjeta-plantilla', (x) => x.length);
      const nombre = await p.inputValue('#enc-nombre'); await p.fill('#enc-materia', 'Biología Celular'); await p.dispatchEvent('#enc-materia', 'change');
      await p.fill('#paginas', '20'); await p.dispatchEvent('#paginas', 'change');
      const pie = await p.textContent('#pie-previa'); await foto('1-rayada');
      const pdf = await crear();
      return { tarjetas, nombre, pie, pdf, bien: tarjetas === 12 && nombre === 'Ana Pérez' && /A4 vertical/.test(pie) && /20 páginas/.test(pie) && pdf.paginas === 20 && pdf.w === 595.28 && pdf.h === 841.89 && pdf.kb < 20 && pdf.nombre === 'Rayada (A4).pdf' };
    });
    await paso('2 cada plantilla del catálogo: vista previa dibujada y PDF que abre con la orientación correcta', async () => {
      await p.fill('#paginas', '1'); await p.dispatchEvent('#paginas', 'change');
      const out = {}; let bien = true;
      for (const id of await p.$$eval('.tarjeta-plantilla', (x) => x.map((e) => e.dataset.plantilla))) {
        await p.click(`[data-plantilla="${id}"]`);
        const tinta = await p.evaluate(() => { const o = document.querySelector('#previa-plantilla'); const c = document.createElement('canvas'); c.width = o.width; c.height = o.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(o, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] < 235) n++; return n; });
        const pdf = await crear(); out[id] = `${pdf.w}x${pdf.h} ${pdf.kb}KB tinta ${tinta}`;
        const hor = ['semanal', 'mensual', 'horario'].includes(id);
        if (!(tinta > 50 && pdf.kb < 40 && (hor ? pdf.w > pdf.h : pdf.w < pdf.h))) bien = false;
      }
      return { ...out, bien };
    });
    await paso('3 parámetros: Carta, perforación, cuadros de 5 mm, color y grosor; se recuerdan al volver', async () => {
      await p.click('[data-plantilla="cuadriculada"]'); await p.click('#opciones-plantilla [data-valor="carta"]');
      await p.fill('#sep-mm', '5'); await p.dispatchEvent('#sep-mm', 'change');
      await p.click('summary:has-text("Márgenes, color y grosor")'); await p.check('#perforacion'); await p.click('[aria-label="Azul"]'); await p.click('#opciones-plantilla [data-valor="medio"]');
      const pie = await p.textContent('#pie-previa'); await foto('3-parametros'); const pdf = await crear();
      await p.reload(); await p.waitForSelector('#previa-plantilla');
      const tras = { sel: await p.$eval('.tarjeta-plantilla[aria-checked="true"]', (e) => e.dataset.plantilla), sep: await p.inputValue('#sep-mm'), pie: await p.textContent('#pie-previa') };
      return { pie, pdf, tras, bien: /Carta vertical/.test(pie) && /perforación/.test(pie) && /· 5 mm/.test(pie) && pdf.w === 612 && pdf.h === 792 && tras.sel === 'cuadriculada' && tras.sep === '5' && /perforación/.test(tras.pie) };
    });
    await paso('4 horario en blanco con el horario fijado en Horarios; planificador mensual de febrero de 2027', async () => {
      await p.evaluate(async () => { const { escribir } = await import('./js/core/db.js');
        await escribir('ajustes', 'horarios', { materias: [{ id: 'm1', nombre: 'Química', color: 'azul', secciones: [{ id: 's1', nombre: '01', bloques: [{ dia: 1, ini: 480, fin: 600, aula: 'Q-1' }] }] }], fijada: { m1: 's1' } }); });
      // Plantillas no lee el almacén de Horarios: Horarios publica el contrato «horario-fijado» al entrar.
      await p.evaluate(() => { location.hash = '#/m/horarios'; }); await p.waitForSelector('#semana-fijada');
      await p.waitForFunction(async () => (await (await import('./js/core/db.js')).leer('ajustes', 'horario-fijado'))?.bloques?.length === 1);
      await p.evaluate(() => { location.hash = '#/m/plantillas'; }); await p.waitForSelector('#previa-plantilla'); await p.click('[data-plantilla="horario"]');
      await p.waitForSelector('#con-horario'); const marcado = await p.isChecked('#con-horario');
      const pdfCon = await crear(); await foto('4-horario');
      await p.click('[data-plantilla="mensual"]'); await p.selectOption('#mes', '2'); await p.fill('#anio', '2027'); await p.dispatchEvent('#anio', 'change');
      const pdfMes = await crear();
      return { marcado, pdfCon, pdfMes, bien: marcado && pdfCon.w === 792 && pdfMes.w === 792 && pdfMes.nombre === 'Planificador mensual (Carta, horizontal).pdf' };
    });
    await paso('5 guardar el PDF en un proyecto', async () => {
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Cuaderno', { plantilla: 'libre' }); });
      await p.click('#resultado-plantilla button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado/);
      const recs = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.tipo}:${x.nombre}`); });
      return { recs, bien: recs.length === 1 && /Planificador mensual/.test(recs[0]) };
    });
    await paso('6 sin conexión tras descargar: crea el PDF', async () => {
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/plantillas', '#previa-plantilla'); await p.click('[data-plantilla="cornell"]'); const pdf = await crear();
        return { pdf, bien: pdf.paginas === 1 };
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
