// Bloque 11: «Rellenar formulario» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// Formularios de prueba de tests/core/formulario-fx.mjs (8 campos de todos los tipos, XFA, sin campos). Lo que queda
// en el PDF lo lee pypdf: valores de los campos y, aplanado, el texto de la página.
// Uso: LANG=C.UTF-8 node tests/ui/bloque11.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };
// pdf-lib avisa por consola cuando quita el XFA de un formulario: es lo esperado en el caso XFA.
const ESPERADO = /Refused to apply a stylesheet|Removing XFA form data/;

function leer(file) {
  const py = `import sys,json,pypdf
r=pypdf.PdfReader(sys.argv[1]); fs=r.get_fields() or {}
print(json.dumps({"campos":{k:(v.get('/V') if isinstance(v.get('/V'),list) else (str(v.get('/V')) if v.get('/V') is not None else None)) for k,v in fs.items()},"texto":' '.join(' '.join((p.extract_text() or '').split()) for p in r.pages),"paginas":len(r.pages)}, ensure_ascii=False, default=str))`;
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, file]).toString());
}

async function caso(n, fx) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b11-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k, sel) => { if (!process.env.SIN_FOTOS) await (sel ? p.locator(sel) : p).screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: !sel }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 600)); };
  const elegir = async (archivo, boton = 'button:has-text("Elegir un PDF")') => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(boton)]); await fc.setFiles(archivo); };
  const entrar = async () => { await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla .tarjeta'); await p.evaluate(() => { location.hash = '#/m/formulario'; }); await p.waitForSelector('button:has-text("Elegir un PDF")'); };
  const guardar = async () => { await p.click('button:has-text("Guardar el PDF relleno")'); await p.waitForSelector('.ventana :text("PDF listo")', { timeout: 120000 }); };
  const bajar = async () => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.ventana button:has-text("Descargar")')]); const f = path.join(dir, dl.suggestedFilename()); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), ...leer(f) }; };
  const campo = (nombre) => `[data-campo="${nombre}"]`;
  const rellenarTodo = async () => {
    await p.fill(campo('datos.nombre_completo'), 'María José Peña');
    await p.fill(campo('motivo'), 'Necesito la beca\npara el transporte.');
    await p.fill(campo('matricula'), '2024123456'); // maxlength 8: el navegador corta
    await p.check(campo('acepto_bases'));
    await p.locator(`${campo('turno')} label:has-text("Tarde")`).click();
    await p.selectOption(campo('carrera'), 'Ingeniería');
    for (const o of ['Español', 'Francés']) await p.locator(`${campo('idiomas')} label:has-text("${o}")`).click();
  };
  const formulario = { name: 'Solicitud de beca.pdf', mimeType: 'application/pdf', buffer: fx.formulario };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 abrir: los 8 campos por página, con tipo, solo lectura y máximo', async () => {
      await p.click('a[href="#/m/formulario"]'); await elegir(formulario); await p.waitForSelector('#campos [data-campo]');
      const v = await p.evaluate(() => ({
        meta: document.querySelector('#meta-formulario').textContent,
        paginas: [...document.querySelectorAll('#campos h3')].map((x) => x.textContent),
        campos: [...document.querySelectorAll('#campos [data-campo]')].map((x) => `${x.dataset.campo}:${x.tagName.toLowerCase()}${x.getAttribute('role') ? '/' + x.getAttribute('role') : ''}${x.disabled ? ':ro' : ''}${x.maxLength > 0 ? ':max' + x.maxLength : ''}`),
        etiqueta: document.querySelector('label[for="campo-0"]').textContent,
      }));
      await foto('campos');
      return { ...v, bien: v.campos.length === 8 && v.paginas.join() === 'Página 1,Página 2' && v.campos.includes('codigo_interno:input:ro') && v.campos.includes('matricula:input:max8') && /Nombre completo/.test(v.etiqueta) && /8 campos/.test(v.meta) };
    });
    await paso('2 rellenar y guardar: pypdf lee cada valor; solo lectura no cambia', async () => {
      await rellenarTodo(); await guardar(); const s = await bajar(); const c = s.campos;
      await foto('listo', '.ventana');
      return { nombre: s.nombre, c, bien: s.nombre === 'Solicitud de beca (relleno).pdf' && c['datos.nombre_completo'] === 'María José Peña' && c.motivo === 'Necesito la beca\npara el transporte.' && c.matricula === '20241234' && c.acepto_bases === '/Yes' && ['/Tarde', '/1'].includes(c.turno) /* pdf-lib nombra las opciones con «ñ» por su índice (/Opt) */ && c.carrera === 'Ingeniería' && JSON.stringify(c.idiomas) === '["Español","Francés"]' && c.codigo_interno === 'X-1' };
    });
    await paso('3 aplanar: sin campos, los valores en el texto de la página y vista previa', async () => {
      await p.check('#aplanar'); await guardar();
      await p.waitForSelector('#previa-formulario canvas.pintada', { timeout: 30000 });
      const s = await bajar(); await foto('aplanado', '.ventana');
      const lleva = ['María José Peña', 'Necesito la beca', 'para el transporte.', '20241234', 'Ingeniería'].filter((t) => !s.texto.includes(t));
      return { nombre: s.nombre, campos: Object.keys(s.campos).length, faltan: lleva, bien: s.nombre === 'Solicitud de beca (relleno y aplanado).pdf' && !Object.keys(s.campos).length && !lleva.length && s.paginas === 2 };
    });
    await paso('4 un carácter que la fuente no escribe: aviso claro y no se crea nada', async () => {
      await p.uncheck('#aplanar'); await p.fill(campo('motivo'), 'Listo ✓');
      await p.click('button:has-text("Guardar el PDF relleno")');
      await p.waitForFunction(() => /no se pueden escribir/.test(document.querySelector('.estado-fijo [role="status"]')?.textContent || ''), null, { timeout: 30000 });
      const t = await p.textContent('.estado-fijo [role="status"]'); const ventana = await p.isVisible('.ventana');
      return { t, ventana, bien: /Motivo/.test(t) && /✓/.test(t) && !ventana };
    });
    await paso('5 PDF sin campos y formulario XFA: se explica qué pasa', async () => {
      await entrar(); await elegir({ name: 'Carta.pdf', mimeType: 'application/pdf', buffer: fx.sin });
      await p.waitForSelector('#sin-campos:not([hidden])'); const sin = await p.textContent('#sin-campos');
      await entrar(); await elegir({ name: 'Formulario XFA.pdf', mimeType: 'application/pdf', buffer: fx.xfa });
      await p.waitForSelector('#sin-campos:not([hidden])'); const xfa = await p.textContent('#sin-campos');
      await foto('xfa');
      return { sin, xfa, bien: /no tiene campos/.test(sin) && /XFA/.test(xfa) && /Acrobat Reader/.test(xfa) };
    });
    await paso('6 sin conexión tras descargar la herramienta', async () => {
      await entrar();
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => /formulario/.test(k)));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/formulario'; }); await p.waitForSelector('button:has-text("Elegir un PDF")');
        await elegir(formulario); await p.waitForSelector('#campos [data-campo]');
        await p.fill(campo('datos.nombre_completo'), 'Sin red'); await guardar(); const s = await bajar();
        return { cache, nombre: s.campos['datos.nombre_completo'], bien: cache.length === 2 && s.campos['datos.nombre_completo'] === 'Sin red' };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const F = await import(path.join(__dirname, '../core/formulario-fx.mjs'));
  const fx = { formulario: Buffer.from(await F.formularioDePrueba(L)), xfa: Buffer.from(await F.formularioXfa(L)), sin: Buffer.from(await F.sinFormulario(L)) };
  await ctl('shellVersion=23&down=false');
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
