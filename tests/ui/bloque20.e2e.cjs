// Bloque 20: Comparador (INSTRUCTIONS 4.2, CONTEXT §9.9) en Chromium, Firefox y WebKit contra pages-server.cjs (:8770).
// Fixtures propios al empezar: un .docx (versión anterior) y un .txt (versión nueva), más 20.000 palabras pegadas.
// Uso: LANG=C.UTF-8 node tests/ui/bloque20.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const RAIZ = path.join(__dirname, '../..');
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

const V1 = [
  'La fotosíntesis es el proceso mediante el cual las plantas convierten la luz en energía química.',
  'Este proceso ocurre en los cloroplastos, principalmente en las hojas.',
  'El oxígeno se libera como subproducto y es esencial para la vida en la Tierra.',
  'Párrafo que se elimina en la segunda versión porque ya no hace falta.',
  'Conclusión: sin fotosíntesis no habría vida compleja.',
];
const V2 = [
  'La fotosíntesis es el proceso mediante el cual las plantas, algas y algunas bacterias convierten la energía de la luz en energía química.',
  'Este proceso ocurre en los cloroplastos, principalmente en las hojas.',
  'El oxígeno se libera como subproducto y resulta esencial para casi toda la vida en la Tierra.',
  'Un párrafo nuevo que explica la fase luminosa y la fase oscura (ciclo de Calvin).',
  'CONCLUSIÓN: sin fotosíntesis no habría vida compleja.',
];

function fixtures() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-b20-fx-'));
  fs.writeFileSync(path.join(dir, 'borrador-2.txt'), V2.join('\n'));
  // .docx mínimo con un párrafo por línea (Word lo abre; aquí solo hace falta word/document.xml).
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${V1.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`;
  fs.writeFileSync(path.join(dir, 'document.xml'), xml);
  execFileSync('python3', ['-I', '-c', `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED)
z.writestr('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
z.write(sys.argv[2],'word/document.xml'); z.close()`, path.join(dir, 'borrador-1.docx'), path.join(dir, 'document.xml')]);
  return dir;
}
/** Dos versiones de unas 20.000 palabras: un 5 % de palabras cambiadas, 1 de cada 40 párrafos quitado y 1 nuevo. */
function veinteMil() {
  let r = 11; const azar = (n) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
  const V = 'el la de que y en los se del las un por con no una su para es al lo como más pero sus le ya fotosíntesis energía planta célula proceso análisis resultado estudio datos método luz agua hoja raíz tallo semilla'.split(' ');
  const ps = []; let w = 0;
  while (w < 20000) { const n = 80 + azar(100); ps.push(Array.from({ length: n }, () => V[azar(V.length)]).join(' ') + '.'); w += n; }
  const B = ps.map((p) => p.split(' ').map((x) => (azar(100) < 5 ? V[azar(V.length)] : x)).join(' ')).filter((_, i) => i % 40 !== 7);
  B.splice(10, 0, 'Un párrafo nuevo del todo.');
  return [ps.join('\n'), B.join('\n')];
}

async function caso(n, fx, L) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b20-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob|file):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const estado = () => p.textContent('.estado-fijo p');
  const esperarEstado = (re, timeout = 60000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout });
  const abrir = async (lado, archivo) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(`#b-abrir-${lado}`)]); await fc.setFiles(path.join(fx, archivo)); await p.waitForFunction((l) => /De «/.test(document.querySelector(`#origen-${l}`).textContent), lado); };
  const comparar = async () => { await p.click('#b-comparar'); await esperarEstado(/cambio|iguales/); };
  const posicion = () => p.textContent('#pos-cambio');
  const bajar = async (sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); const f = path.join(dir, d.suggestedFilename()); await d.saveAs(f); return { f, nombre: d.suggestedFilename() }; };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 .docx contra .txt por palabra: cifras, marcas y recorrido cambio a cambio', async () => {
      await p.click('a[href="#/m/comparador"]'); await p.waitForSelector('#b-comparar');
      await abrir('a', 'borrador-1.docx'); await abrir('b', 'borrador-2.txt');
      await comparar();
      const cifras = await p.$$eval('#cifras-comparar .cifra-caja', (cs) => cs.map((c) => c.textContent));
      const ins = await p.$$eval('#vista-comparar ins', (x) => x.map((e) => e.textContent));
      const del = await p.$$eval('#vista-comparar del', (x) => x.map((e) => e.textContent));
      const inicio = await posicion();
      await p.click('#b-siguiente'); const uno = await posicion(); const marcado1 = await p.$$eval('.cambio-actual', (x) => x.map((e) => e.textContent).join('|'));
      await p.click('#b-siguiente'); const dos = await posicion();
      await p.click('#b-anterior'); const otraVez = await posicion();
      await foto('1-en-linea');
      return { cifras, ins, del, inicio, uno, marcado1, dos, otraVez,
        bien: /^\d+ cambios$/.test(inicio) && /^Cambio 1 de \d+$/.test(uno) && /^Cambio 2 de/.test(dos) && /^Cambio 1 de/.test(otraVez) && ins.map((x) => x.trim()).includes('resulta') && del.map((x) => x.trim()).includes('es') && marcado1.length > 0 && del.some((d) => /Párrafo que se elimina/.test(d)) };
    });
    await paso('2 lado a lado, solo cambios, ignorar mayúsculas y nivel párrafo', async () => {
      const antes = Number((await posicion()).match(/de (\d+)|^(\d+)/).slice(1).find(Boolean));
      await p.check('#vista-lado'); const filas = await p.$$eval('#vista-comparar .fila-lado:not(.cabecera-lado)', (x) => x.length);
      await p.check('#solo-cambios'); const saltos = await p.$$eval('.salto-iguales', (x) => x.map((e) => e.textContent));
      await foto('2-lado-a-lado');
      await p.click('summary:has-text("Qué no contar")'); await p.check('#ig-mayusculas'); await esperarEstado(/cambio/);
      const sinMayus = Number((await posicion()).match(/(\d+) cambio/)[1]);
      await p.check('#nivel-parrafo'); await esperarEstado(/cambio/);
      const porParrafo = await posicion();
      const celdasDel = await p.$$eval('#vista-comparar .fila-lado del', (x) => x.length);
      await p.check('#nivel-palabra'); await esperarEstado(/cambio/); await p.check('#vista-linea');
      return { antes, filas, saltos, sinMayus, porParrafo, celdasDel, bien: filas === 6 && // 3 iguales o modificados + el quitado y el nuevo en filas aparte + la conclusión
         saltos.length === 1 && sinMayus === antes - 1 && /^4 cambios$/.test(porParrafo) };
    });
    await paso('3 informes PDF y HTML: abren, con lo añadido y lo quitado; el PDF se guarda en un proyecto', async () => {
      await p.click('#b-informe-pdf'); await p.waitForSelector('#t-res-comparador', { timeout: 60000 });
      const pdf = await bajar('.ventana button:has-text("Descargar")');
      if (!process.env.SIN_FOTOS) fs.copyFileSync(pdf.f, path.join(CAPT, `${n}-informe.pdf`));
      const doc = await L.PDFDocument.load(fs.readFileSync(pdf.f));
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Ensayo de Biología', { plantilla: 'libre' }); });
      await p.click('.ventana button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await esperarEstado(/Guardado en el proyecto/);
      const rec = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const [x] = await P.listarTodosRecursos(); return `${x.nombre}|${x.origen}|${x.mime}`; });
      await p.click('#b-informe-html'); await p.waitForSelector('#t-res-comparador');
      const html = await bajar('.ventana button:has-text("Descargar")'); const texto = fs.readFileSync(html.f, 'utf8');
      // El informe HTML abre solo, sin red.
      const vista = await ctx.newPage(); await vista.goto('file://' + html.f); const titulo = await vista.textContent('h1'); const marcas = await vista.$$eval('ins,del', (x) => x.length); await vista.close();
      return { pdf: pdf.nombre, paginas: doc.getPageCount(), rec, html: html.nombre, titulo, marcas,
        bien: doc.getPageCount() >= 1 && /\|comparador\|application\/pdf$/.test(rec) && /<ins>/.test(texto) && /<del>/.test(texto) && marcas > 4 && titulo === 'Comparación de versiones' };
    });
    await paso('4 aceptación: dos versiones de 20.000 palabras pegadas', async () => {
      const [A, B] = veinteMil();
      await p.evaluate(([a, b]) => { document.querySelector('#texto-a').value = a; document.querySelector('#texto-b').value = b; document.querySelector('#texto-a').dispatchEvent(new Event('input')); document.querySelector('#texto-b').dispatchEvent(new Event('input')); }, [A, B]);
      const t0 = Date.now(); await comparar(); const ms = Date.now() - t0;
      const cifras = await p.$$eval('#cifras-comparar .cifra-caja', (cs) => cs.map((c) => c.textContent));
      const detalle = await p.textContent('#detalle-comparar');
      for (let k = 0; k < 3; k++) await p.click('#b-siguiente');
      const pos = await posicion();
      return { ms, cifras, detalle: detalle.slice(0, 160), pos, bien: ms < 5000 && /1 párrafo nuevo/.test(detalle) && /Cambio 3 de/.test(pos) };
    });
    await paso('5 sin conexión tras descargar: compara y arma el informe', async () => {
      await ir('#/m/comparador', '#b-comparar');
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/comparador', '#b-comparar');
        await p.fill('#texto-a', 'uno dos tres'); await p.fill('#texto-b', 'uno cuatro tres');
        await comparar(); const m = await estado();
        await p.click('#b-informe-pdf'); await p.waitForSelector('#t-res-comparador', { timeout: 60000 });
        return { m, bien: /1 cambio/.test(m) };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const fx = fixtures();
  const L = await import(path.join(RAIZ, 'js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  await ctl('shellVersion=24&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, fx, L);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  fs.rmSync(fx, { recursive: true, force: true });
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
