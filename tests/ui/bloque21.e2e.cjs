// Bloque 21: Corrector ortográfico (INSTRUCTIONS 4.3, CONTEXT §9.7, ADR-018) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque21.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;
const TEXTO = 'La fotosintesis es un proseso que tambien estudian en la UASD. Cogí la guagua para ir al Cibao y comí mangú con Xiomarita.\n\nVa a haber examen, a ver si lo he hecho bien porque no sé por qué el proseso tarda.';

function fixtures() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-b21-fx-'));
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t xml:space="preserve">El analisis de los datos fue nesesario.</w:t></w:r></w:p></w:body></w:document>`;
  fs.writeFileSync(path.join(dir, 'document.xml'), xml);
  execFileSync('python3', ['-I', '-c', `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED)
z.writestr('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>')
z.write(sys.argv[2],'word/document.xml'); z.close()`, path.join(dir, 'informe.docx'), path.join(dir, 'document.xml')]);
  fs.writeFileSync(path.join(dir, 'mis-palabras.txt'), '# mías\nPUCMM\nGuarionex\nmangulina\n');
  return dir;
}

async function caso(n, fx) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b21-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob|file):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const esperarEstado = (re, timeout = 30000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout });
  const cifras = () => p.textContent('#cifras-corrector');
  const esperarCifras = (re, timeout = 30000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#cifras-corrector')?.textContent || ''), re.source, { timeout });
  const pos = () => p.textContent('#pos-duda');
  const marcas = () => p.$$eval('.capa-corrector mark.duda', (x) => x.map((e) => e.textContent));
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 dudas subrayadas sobre el texto, sugerencias en orden y corregir una', async () => {
      await p.click('a[href="#/m/corrector"]'); await p.waitForSelector('#texto-corrector');
      const aviso = await p.textContent('#aviso-gramatica');
      await p.fill('#texto-corrector', TEXTO);
      await esperarCifras(/dudas/); await p.waitForSelector('#panel-duda:not([hidden]) .sugerencia');
      const c = await cifras(); const m = await marcas(); const s1 = await p.$$eval('.sugerencia', (x) => x.map((e) => e.textContent));
      // La marca cae justo bajo la palabra del textarea: misma caja que un rango medido en la capa.
      const alineado = await p.evaluate(() => { const t = document.querySelector('#texto-corrector'), c = document.querySelector('.capa-corrector'); const a = t.getBoundingClientRect(), b = c.getBoundingClientRect(); return Math.abs(a.x - b.x) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 2; });
      await foto('1-dudas');
      await p.click('.sugerencia >> nth=0'); await esperarCifras(/4 dudas|3 palabras distintas/);
      const tras = await p.inputValue('#texto-corrector');
      await p.click('#b-duda-sig'); await p.waitForFunction(() => document.querySelector('#duda-palabra')?.textContent === 'tambien' && document.querySelector('#sugerencias .sugerencia')); const p2 = await pos(); const w2 = await p.textContent('#duda-palabra'); const s2 = await p.$$eval('.sugerencia', (x) => x.map((e) => e.textContent));
      return { aviso: aviso.slice(0, 50), c, m, s1, alineado, tras: tras.slice(0, 30), p2, w2, s2,
        bien: /no la gramática/.test(aviso) && m.join(',') === 'fotosintesis,proseso,tambien,Xiomarita,proseso' && s1[0] === 'fotosíntesis' && alineado && tras.startsWith('La fotosíntesis es') && w2 === 'tambien' && s2[0] === 'también' };
    });
    await paso('2 cambiar todas, ignorar, añadir al diccionario (persiste) y tocar una palabra marcada', async () => {
      await p.click('#b-duda-ant'); const w = await p.textContent('#duda-palabra');
      await p.click('summary:has-text("Más opciones")'); await p.check('#cambiar-todas');
      await p.click('.sugerencia >> text=proceso'); await esperarCifras(/2 dudas/);
      const sinProseso = !(await p.inputValue('#texto-corrector')).includes('proseso');
      // Tocar «Xiomarita» en el textarea abre esa duda.
      await p.evaluate(() => { const t = document.querySelector('#texto-corrector'); const i = t.value.indexOf('Xiomarita') + 3; t.setSelectionRange(i, i); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
      const tocada = await p.textContent('#duda-palabra');
      await p.click('#b-anadir'); await esperarEstado(/está en tu diccionario/); await esperarCifras(/1 duda/);
      await p.click('#b-ignorar'); await esperarCifras(/sin dudas/);
      const ok = await p.isVisible('#sin-dudas');
      const dic = await p.evaluate(async () => (await import('./js/core/ajustes.js')).ajustes().diccionario);
      await p.reload(); await p.waitForSelector('#texto-corrector');
      await p.fill('#texto-corrector', 'Xiomarita fue con Xiomarita.'); await esperarCifras(/sin dudas/);
      return { w, sinProseso, tocada, ok, dic, bien: w === 'proseso' && sinProseso && tocada === 'Xiomarita' && ok && dic.includes('Xiomarita') };
    });
    await paso('3 avisos de confusión (desactivados de serie), .docx, diccionario: importar y quitar', async () => {
      await p.fill('#texto-corrector', TEXTO); await esperarCifras(/dudas/);
      const antes = await p.$$eval('mark.aviso-confusion', (x) => x.length);
      await p.check('#avisos-confusion'); await esperarCifras(/avisos de confusión/);
      const avisos = await p.$$eval('#lista-avisos li b', (x) => x.map((e) => e.textContent));
      await foto('3-avisos'); await p.uncheck('#avisos-confusion');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-abrir-corrector')]); await fc.setFiles(path.join(fx, 'informe.docx'));
      await esperarCifras(/2 dudas/); const docx = await marcas();
      await p.click('summary:has-text("Tu diccionario")');
      const [fc2] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-importar-dic')]); await fc2.setFiles(path.join(fx, 'mis-palabras.txt'));
      await esperarEstado(/3 palabras importadas/);
      const lista = await p.$$eval('#lista-diccionario li', (x) => x.map((e) => e.firstChild.textContent));
      await p.click('#lista-diccionario button[aria-label="Quitar «Guarionex» del diccionario"]');
      await p.waitForFunction(() => ![...document.querySelectorAll('#lista-diccionario li')].some((l) => l.firstChild.textContent === 'Guarionex'));
      return { antes, avisos, docx, lista, bien: antes === 0 && avisos.join(',') === 'haber,a ver,hecho,porque,por qué' && docx.join(',') === 'analisis,nesesario' && ['Guarionex', 'PUCMM', 'Xiomarita', 'mangulina'].every((x) => lista.includes(x)) };
    });
    await paso('4 aceptación: 5.000 palabras revisadas; guardar el texto corregido en un proyecto', async () => {
      const frase = 'La fotosíntesis es el proceso mediante el cual las plantas convierten la luz en energía química y liberan oxígeno. ';
      const t = frase.repeat(300) + 'Un proseso con tambien.';
      const t0 = Date.now(); await p.fill('#texto-corrector', t); await esperarCifras(/5\.\d{3} palabras revisadas · 2 dudas/); const ms = Date.now() - t0;
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Tesis', { plantilla: 'libre' }); });
      await p.click('#b-guardar-corrector'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado en el proyecto/);
      const rec = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const [x] = await P.listarTodosRecursos(); return `${x.nombre}|${x.origen}|${x.mime}`; });
      return { ms, c: await cifras(), rec, bien: ms < 8000 && /\|corrector\|text\/plain/.test(rec) };
    });
    await paso('5 sin conexión tras descargar: carga el diccionario y revisa', async () => {
      await ir('#/m/corrector', '#texto-corrector');
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 }).catch(async () => { throw new Error(`descarga: «${await p.textContent('.descarga')}»`); });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/corrector', '#texto-corrector');
        await p.evaluate(() => { window.__b21 = document.querySelector('#texto-corrector'); });
        await p.fill('#texto-corrector', 'Un proseso sin red.');
        try { await esperarCifras(/1 duda/); } catch (e) {
          const d = await p.evaluate(() => ({ recargada: !('__b21' in window), mismaCaja: window.__b21 === document.querySelector('#texto-corrector'), valor: document.querySelector('#texto-corrector')?.value, hash: location.hash }));
          throw new Error(`sin red: estado «${await p.textContent('.estado-fijo p')}», cifras «${await cifras()}», ${JSON.stringify(d)}`);
        }
        return { bien: true };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const fx = fixtures();
  await ctl('shellVersion=22&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, fx);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  fs.rmSync(fx, { recursive: true, force: true });
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
