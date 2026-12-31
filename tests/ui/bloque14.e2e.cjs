// Bloque 14: «Contador de palabras» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// Textos de prueba hechos aquí: pegado, .docx (ZIP con word/document.xml), PDF (pdf-lib), .md y .txt en Windows-1252.
// Las cifras esperadas salen del propio motor en Node (tests/core/texto.test.mjs prueba el motor contra casos a mano).
// Uso: LANG=C.UTF-8 node tests/ui/bloque14.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet/;

const PARRAFO = 'El Gobierno aprobó ayer un plan para mejorar el transporte público en las principales ciudades del país. La medida incluye nuevas rutas de autobús, o sea, más frecuencias en horas de mayor demanda y descuentos para estudiantes. Según el Dr. Pérez, las obras empezarán en marzo y durarán dos años.';
const TEXTO = Array(6).fill(PARRAFO).join('\n\n');

async function fixtures() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const { buildZip } = await import(path.join(__dirname, '../../js/core/zip.js'));
  const { analizar } = await import(path.join(__dirname, '../../js/engines/text/analisis.js'));
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const parrafosDocx = ['Informe final', 'Primer párrafo con «comillas» & símbolos.', 'Segundo párrafo: dos oraciones. Esta es la otra.'];
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${parrafosDocx.map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(p)}</w:t></w:r></w:p>`).join('')}<w:p><w:del><w:r><w:delText>borrado no cuenta</w:delText></w:r></w:del></w:p></w:body></w:document>`;
  const docx = Buffer.from(await buildZip([{ name: '[Content_Types].xml', blob: new Blob(['<Types/>']) }, { name: 'word/document.xml', blob: new Blob([xml]) }]).arrayBuffer());
  // PDF: dos párrafos en varias líneas, con una palabra cortada por guion a final de línea.
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica); const pg = d.addPage([612, 792]);
  const lineas = [['La lectura atenta mejora la compren-', 700], ['sión de los textos académicos.', 686], ['Este es el segundo párrafo del documento.', 640]];
  for (const [t, y] of lineas) pg.drawText(t, { x: 72, y, size: 12, font: f });
  const pdf = Buffer.from(await d.save());
  const md = '# Título del ensayo\n\nUn texto con **negrita** y [un enlace](https://ejemplo.org).\n\n- primer punto\n- segundo punto\n';
  const txt1252 = Buffer.from([...Buffer.from('Ma'), 0xf1, ...Buffer.from('ana llega el ni'), 0xf1, ...Buffer.from('o.')]); // «Mañana llega el niño.»
  const largo = Array(Math.ceil(100000 / 50)).fill(PARRAFO).join('\n\n');
  const { textoDeMarkdown } = await import(path.join(__dirname, '../../js/engines/text/extraer.js'));
  const pal = (t) => analizar(t).conteos.palabras;
  return { docx, pdf, md, txt1252, largo, esperado: { texto: analizar(TEXTO).conteos, largo: analizar(largo).conteos,
    docx: pal(parrafosDocx.join('\n')), pdf: 17 /* 10 + 7, contadas a mano */, md: pal(textoDeMarkdown(md)), txt: 4 } };
}

async function caso(n, fx) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b14-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 600)); };
  const num = (s) => Number(String(s).replace(/\./g, '').replace(',', '.'));
  const cifras = () => p.evaluate(() => Object.fromEntries(['palabras', 'caracteres', 'sin-espacios', 'oraciones', 'parrafos', 'paginas'].map((k) => [k, document.querySelector(`#c-${k}`).textContent])));
  // Espera a que el análisis refleje el texto actual (el contador cambia tras el debounce y el worker).
  const esperarPalabras = (v) => p.waitForFunction((x) => document.querySelector('#c-palabras')?.textContent.replace(/\./g, '') === String(x) && !document.querySelector('#resultados').hidden, v, { timeout: 30000 })
    .catch(async (e) => { const st = await p.evaluate(() => ({ palabras: document.querySelector('#c-palabras')?.textContent, oculto: document.querySelector('#resultados')?.hidden, estado: document.querySelector('.estado-fijo [role="status"]')?.textContent, largo: document.querySelector('#texto')?.value.length })).catch(() => ({})); throw new Error(`${e.message.split('\n')[0]} · esperaba ${v} · ${JSON.stringify(st)}`); });
  const abrir = async (archivo) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Abrir un archivo")')]); await fc.setFiles(archivo); };
  const entrar = async () => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.evaluate(() => { location.hash = '#/m/contador'; }); await p.waitForSelector('#texto'); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 pegar texto: conteos como el motor, límite, legibilidad y muletillas', async () => {
      await p.click('a[href="#/m/contador"]'); await p.waitForSelector('#texto');
      await p.fill('#texto', TEXTO); await esperarPalabras(fx.esperado.texto.palabras);
      const c = await cifras(); const e = fx.esperado.texto;
      await p.fill('#limite', '200'); const pasa = await p.textContent('#msg-limite');
      await p.fill('#limite', '1000'); const dentro = await p.textContent('#msg-limite');
      const inf = await p.textContent('#c-inflesz'); const mul = await p.textContent('#muletillas');
      await foto('pegado');
      return { c, pasa, dentro, inf, mul, bien: num(c.palabras) === e.palabras && num(c.caracteres) === e.caracteres && num(c['sin-espacios']) === e.caracteresSinEspacios
        && num(c.oraciones) === e.oraciones && num(c.parrafos) === 6 && /pasas del límite por 100 palabras/.test(pasa) && /quedan 700 palabras/.test(dentro)
        && num(inf) > 55 && num(inf) < 80 && /o sea/.test(mul) && /6 veces/.test(mul) };
    });
    await paso('2 ajustes: interlineado sencillo dobla las palabras por página y se recuerda al volver', async () => {
      const antes = num((await cifras()).paginas);
      await p.click('summary:has-text("Ajustes")'); await p.selectOption('#a-interlineado', '1');
      await p.waitForFunction((a) => Number(document.querySelector('#c-paginas').textContent.replace(',', '.')) < a, antes);
      const despues = num((await cifras()).paginas);
      await entrar(); const guardado = await p.inputValue('#a-interlineado'); const limite = await p.inputValue('#limite');
      return { antes, despues, guardado, limite, bien: Math.abs(despues - antes / 2) <= 0.1 && guardado === '1' && limite === '1000' };
    });
    await paso('3 abrir .docx: texto visible, sin lo borrado con control de cambios', async () => {
      await abrir({ name: 'Informe.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: fx.docx });
      await esperarPalabras(fx.esperado.docx); const t = await p.inputValue('#texto'); const c = await cifras();
      return { c, bien: !/borrado/.test(t) && /«comillas» & símbolos/.test(t) && num(c.parrafos) === 3 && num(c.oraciones) === 4 && fx.esperado.docx === 16 };
    });
    await paso('4 abrir PDF: une la palabra cortada y separa párrafos', async () => {
      await abrir({ name: 'Lectura.pdf', mimeType: 'application/pdf', buffer: fx.pdf });
      await esperarPalabras(fx.esperado.pdf); const t = await p.inputValue('#texto'); const c = await cifras();
      return { t, c, bien: /comprensión de los textos/.test(t) && num(c.parrafos) === 2 && num(c.oraciones) === 2 };
    });
    await paso('5 abrir .md (sin marcas) y .txt en Windows-1252', async () => {
      await abrir({ name: 'Ensayo.md', mimeType: 'text/markdown', buffer: Buffer.from(fx.md) });
      await esperarPalabras(fx.esperado.md); const md = await p.inputValue('#texto');
      await abrir({ name: 'Nota.txt', mimeType: 'text/plain', buffer: fx.txt1252 });
      await esperarPalabras(4); const txt = await p.inputValue('#texto');
      return { md, txt, bien: !/[#*\[\]]/.test(md) && /un enlace/.test(md) && txt === 'Mañana llega el niño.' && fx.esperado.md === 14 };
    });
    await paso('6 guardar el informe como nota en un proyecto nuevo', async () => {
      await p.click('button:has-text("Guardar el informe en un proyecto")');
      await p.waitForSelector('dialog'); await p.click('dialog label:has-text("Nuevo proyecto")'); await p.click('dialog button:has-text("Elegir")');
      await p.waitForSelector('dialog input'); await p.fill('dialog input', 'Ensayo de Lengua'); await p.click('dialog button:has-text("Crear")');
      await p.waitForFunction(() => /Guardado en el proyecto/.test(document.querySelector('.estado-fijo [role="status"]')?.textContent || ''));
      const rec = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const [x] = await P.listarTodosRecursos(); return { nombre: x.nombre, tipo: x.tipo, origen: x.origen, texto: await (await P.leerRecurso(x.id)).text() }; });
      return { ...rec, texto: rec.texto.slice(0, 120), bien: rec.tipo === 'nota' && rec.nombre === 'Nota - conteo.md' && rec.origen === 'contador' && /Palabras: 4/.test(rec.texto) };
    });
    await paso('7 100.000 palabras: análisis en el worker sin congelar la pantalla', async () => {
      const m = await p.evaluate(async (t) => {
        let max = 0, prev = performance.now(), vivo = true;
        const tic = () => { const a = performance.now(); max = Math.max(max, a - prev); prev = a; if (vivo) requestAnimationFrame(tic); };
        requestAnimationFrame(tic);
        const area = document.querySelector('#texto'); area.value = t; const t0 = performance.now(); area.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((ok) => { const v = () => (document.querySelector('#c-palabras').textContent.replace(/\./g, '') !== '4' ? ok() : setTimeout(v, 20)); v(); });
        const ms = performance.now() - t0; vivo = false;
        return { ms: Math.round(ms), maxHuecoMs: Math.round(max), palabras: document.querySelector('#c-palabras').textContent };
      }, fx.largo);
      return { ...m, bien: num(m.palabras) === fx.esperado.largo.palabras && m.ms < 10000 };
    });
    await paso('8 sin conexión tras descargar la herramienta: abre un PDF', async () => {
      await entrar();
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /contador/.test(k)));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/contador'; }); await p.waitForSelector('#texto');
        await abrir({ name: 'Lectura.pdf', mimeType: 'application/pdf', buffer: fx.pdf }); await esperarPalabras(fx.esperado.pdf);
        return { cache, bien: cache.length === 2 };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const fx = await fixtures(); await ctl('shellVersion=23&down=false');
  let mal = 0;
  for (const n of (process.argv[2] || 'chromium,firefox,webkit').split(',')) {
    const r = await caso(n, fx);
    const flojos = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && v.bien === false).map(([k]) => k);
    if (flojos.length) console.log(n, 'NO CUMPLE:', flojos.join(', '));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length + flojos.length;
    if (r.errores.length || r.peticionesAjenas.length) console.log(n, JSON.stringify({ errores: r.errores, ajenas: r.peticionesAjenas }));
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
