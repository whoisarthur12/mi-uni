// Bloque 7: «Unir y ordenar PDF» de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770).
// Los PDF de prueba se generan aquí con @cantoo/pdf-lib (cada página lleva su etiqueta: «A-1», «B-2»…) y el
// resultado se lee con pypdf (python3) para comprobar orden, giro y texto de cada página. Nunca PDFs del usuario.
// FX_S12 (opcional): PDFs sintéticos de spikes/s12-pdf para contraseña, restricciones, dañado y cancelar.
// Uso: node tests/ui/bloque7.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
// Chromium en Linux da «download» como nombre si el nombre lleva tildes y LANG no es UTF-8 (medido 30-dic-2026).
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const FX = process.env.FX_S12;
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
// Sin conexión como en shell.e2e: el servidor cae (503) y, salvo en WebKit, también setOffline (en el WebKit de
// Playwright setOffline corta hasta lo que responde el service worker).
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };

async function generar() {
  const L = await import(path.join(__dirname, '../../js/vendor/cantoo-pdf-lib-2.11.1/pdf-lib.esm.min.js'));
  const hacer = async (letra, n, [w, h]) => {
    const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
    for (let i = 1; i <= n; i++) { const p = d.addPage([w, h]); p.drawText(`${letra}-${i}`, { x: 50, y: h - 80, size: 40, font: f }); p.drawRectangle({ x: 50, y: 50, width: w - 100, height: 40, color: L.rgb(0.2 * i % 1, 0.4, 0.7) }); }
    return Buffer.from(await d.save());
  };
  return { A: await hacer('A', 5, [612, 792]), B: await hacer('B', 3, [842, 595]) };
}

// Texto y giro de cada página del PDF con pypdf: [{ t: 'A-1', r: 0 }, …]
function leerPdf(file) {
  const py = 'import sys,json,pypdf\nr=pypdf.PdfReader(sys.argv[1])\nprint(json.dumps([{"t":(p.extract_text() or "").strip().split()[0] if (p.extract_text() or "").strip() else "", "r":p.rotation} for p in r.pages]))';
  return JSON.parse(execFileSync('python3', ['-I', '-c', py, file]).toString());
}

async function caso(n, pdfs) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b7-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), caret: 'initial' }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 300); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 400)); };
  const estado = () => p.textContent('.estado-fijo [role=status]');
  const esperarEstado = (re, timeout = 60000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''), re.source, { timeout });
  const anadir = async (archivos) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('button:has-text("Añadir")')]); await fc.setFiles(archivos); };
  const orden = () => p.$$eval('.pagina', (ls) => ls.map((l) => `${l.querySelector('.pagina-letra')?.textContent || ''}${l.dataset.giro !== '0' ? '@' + l.dataset.giro : ''}`));
  const tocar = async (etiqueta) => p.click(`.pagina:has(.pagina-letra:text-is("${etiqueta}")) .pagina-btn >> nth=0`);
  const crear = async (boton = 'button:has-text("Crear PDF (")') => {
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), (async () => { await p.click(boton); await p.waitForSelector('text=PDF listo', { timeout: 120000 }); await p.click('.ventana button:has-text("Descargar")'); })()]);
    const f = path.join(dir, `salida-${Date.now()}.pdf`); await dl.saveAs(f); return { nombre: dl.suggestedFilename(), paginas: leerPdf(f), bytes: fs.statSync(f).size };
  };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 abrir desde Inicio y añadir dos PDF', async () => {
      await p.click('a[href="#/m/unir"]'); await p.waitForSelector('button:has-text("Añadir PDF")');
      await foto('vacio');
      await anadir([{ name: 'Tesis.pdf', mimeType: 'application/pdf', buffer: pdfs.A }, { name: 'anexo.pdf', mimeType: 'application/pdf', buffer: pdfs.B }]);
      await p.waitForFunction(() => document.querySelectorAll('.pagina').length === 8);
      await p.waitForFunction(() => document.querySelectorAll('.pagina.pintada').length >= 3, null, { timeout: 30000 });
      const alPrincipio = await p.$$eval('.pagina.pintada', (e) => e.length);
      await p.evaluate(() => scrollTo(0, 0)); await foto('rejilla');
      for (let y = 0; y < 3000; y += 300) { await p.evaluate((yy) => scrollTo(0, yy), y); await p.waitForTimeout(150); }
      await p.waitForFunction(() => document.querySelectorAll('.pagina.pintada').length === 8, null, { timeout: 30000 });
      await p.evaluate(() => scrollTo(0, 0));
      return { orden: (await orden()).join(' '), archivos: await p.$$eval('.archivos-unir .recurso-nombre', (e) => e.map((x) => x.textContent)), alPrincipio, pintadas: await p.$$eval('.pagina.pintada', (e) => e.length), boton: await p.textContent('button:has-text("Crear PDF (")') };
    });
    await paso('2 quitar, girar, duplicar, deshacer y mover con botones', async () => {
      await tocar('A2'); await p.click('.barra-paginas button:has-text("Quitar")');
      await tocar('B2'); await p.click('.barra-paginas button:has-text("Girar")'); await p.click('.barra-paginas button:has-text("Seleccionar todas")'); await p.click('.barra-paginas button:has-text("Quitar selección")');
      await tocar('A1'); await p.click('.barra-paginas button:has-text("Duplicar")');
      await p.locator('.paginas').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, -120)); await foto('seleccion');
      const conDuplicado = (await orden()).join(' ');
      await p.click('.barra-paginas button:has-text("Deshacer")');
      const trasDeshacer = (await orden()).join(' ');
      await p.click('.barra-paginas button:has-text("Seleccionar todas")'); await p.click('.barra-paginas button:has-text("Quitar selección")');
      await tocar('B1'); await p.click('.barra-paginas button:has-text("Mover antes")'); await p.click('.barra-paginas button:has-text("Mover antes")');
      const sel = await p.textContent('.barra-paginas span');
      return { conDuplicado, trasDeshacer, final: (await orden()).join(' '), sel };
    });
    await paso('3 arrastrar con el ratón', async () => {
      await p.$$eval('.pagina-btn[aria-pressed=true]', (bs) => bs.forEach((b) => b.click()));
      const de = await p.$('.pagina:has(.pagina-letra:text-is("A5")) .pagina-btn'); const a = await p.$('.pagina:has(.pagina-letra:text-is("A1")) .pagina-btn');
      const bd = await de.boundingBox(); const ba = await a.boundingBox();
      await p.mouse.move(bd.x + bd.width / 2, bd.y + bd.height / 2); await p.mouse.down();
      await p.mouse.move(bd.x + bd.width / 2 + 20, bd.y + bd.height / 2, { steps: 3 });
      await p.mouse.move(ba.x + 10, ba.y + ba.height / 2, { steps: 8 });
      const marca = await p.$$eval('.pagina.antes', (e) => e.length);
      await p.mouse.up();
      return { marcaAntes: marca, orden: (await orden()).join(' ') };
    });
    await paso('4 crear PDF y comprobarlo con pypdf', async () => {
      const esperado = (await orden()).map((x) => { const [e, g] = x.split('@'); return { t: `${e[0]}-${e.slice(1)}`, r: Number(g || 0) }; });
      const s = await crear(); await foto('resultado');
      return { nombre: s.nombre, kb: Math.round(s.bytes / 1000), igual: JSON.stringify(s.paginas) === JSON.stringify(esperado), salida: s.paginas.map((x) => x.t + (x.r ? '@' + x.r : '')).join(' ') };
    });
    await paso('5 extraer seleccionadas y guardar en un proyecto', async () => {
      await p.click('button:has-text("Seguir editando")');
      await tocar('B3'); await tocar('A4');
      const s = await crear('.barra-paginas button:has-text("Crear PDF con estas")');
      await p.evaluate(async () => { const E = await import('./js/core/events.js'); window.__ev = []; E.suscribir('documento:generado', (d) => window.__ev.push(Object.keys(d).sort().join(','))); });
      await p.click('.ventana button:has-text("Guardar en un proyecto")'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]');
      await p.waitForSelector('dialog[open] input'); await p.fill('dialog[open] input', 'Entregas'); await p.click('dialog[open] button[value=ok]');
      await esperarEstado(/Guardado en el proyecto/);
      const rec = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const [x] = await P.listarTodosRecursos(); return `${x.nombre}|${x.origen}|${x.mime}`; });
      return { nombre: s.nombre, salida: s.paginas.map((x) => x.t).join(' '), rec, eventos: await p.evaluate(() => window.__ev) };
    });
    if (FX) {
      await paso('6 contraseña, restricciones y dañado', async () => {
        await p.click('button:has-text("Seguir editando")');
        await anadir(path.join(FX, 'sint-cifrado-usuario.pdf'));
        await p.waitForSelector('dialog[open] input[type=password]'); await p.fill('dialog[open] input', 'mala'); await p.click('dialog[open] button[value=ok]');
        await p.waitForSelector('dialog[open] :text("Contraseña incorrecta")'); await p.fill('dialog[open] input', 'clave'); await p.click('dialog[open] button[value=ok]');
        await esperarEstado(/añadido: 30 páginas/);
        await anadir(path.join(FX, 'sint-cifrado-solo-dueno.pdf'));
        await p.waitForSelector('dialog[open] :text("restricciones")'); await p.click('dialog[open] button:has-text("No")');
        await esperarEstado(/no se añadió/); const sinPermiso = await estado();
        await anadir(path.join(FX, 'sint-cifrado-solo-dueno.pdf'));
        await p.waitForSelector('dialog[open] :text("restricciones")'); await p.click('dialog[open] button[value=ok]');
        await esperarEstado(/solo-dueno.pdf» añadido/);
        await anadir(path.join(FX, 'sint-corrupto.pdf')); await esperarEstado(/dañado|No se puede abrir|No se pudo/);
        const danado = await estado();
        const archivos = await p.$$eval('.archivos-unir .recurso-nombre', (e) => e.map((x) => x.textContent));
        await foto('archivos');
        return { sinPermiso, danado, archivos, paginas: await p.$$eval('.pagina', (e) => e.length) };
      });
      await paso('7 cancelar a mitad y volver a crear', async () => {
        for (const b of await p.$$('.archivos-unir button:has-text("Quitar")')) await p.click('.archivos-unir button:has-text("Quitar") >> nth=0');
        await anadir(path.join(FX, 'sint-100p.pdf')); await esperarEstado(/añadido: 100 páginas/, 120000);
        // Miniaturas que se liberan (CONTEXT §9.3): recorrer las 100 páginas y contar los canvas con contenido.
        const vivos = () => p.$$eval('.pagina canvas', (e) => e.filter((c) => c.width > 1).length);
        let maxVivos = 0;
        for (let y = 0; y < 40; y++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(120); maxVivos = Math.max(maxVivos, await vivos()); }
        const alFinal = await p.$$eval('.pagina.pintada', (e) => e.map((x) => Number(x.dataset.indice)));
        await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
        await p.evaluate(() => document.querySelector('.paginas').scrollIntoView()); 
        await p.waitForFunction(() => document.querySelector('.pagina')?.classList.contains('pintada'), null, { timeout: 30000 });
        const miniaturas = { maxVivos, pintadasAlFinal: alFinal.length, primeraAlFinal: Math.min(...alFinal), primeraRepintada: true };
        // Crear y Cancelar en la misma tarea: con dos clics de Playwright, WebKit a veces terminaba antes del segundo
        // (1 de 3 vueltas, 30-dic-2026). Hasta mostrar el progreso, crear() es síncrono: el worker ya tiene el trabajo.
        await p.evaluate(() => {
          [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Crear PDF (')).click();
          document.querySelector('.progreso:not([hidden]) button').click();
        });
        await esperarEstado(/Cancelado/);
        const cancelado = await estado();
        const s = await crear();
        if (miniaturas.maxVivos > 60 || miniaturas.primeraAlFinal < 20) throw new Error('las miniaturas no se liberan: ' + JSON.stringify(miniaturas));
        return { cancelado, paginas: s.paginas.length, mb: +(s.bytes / 1e6).toFixed(1), miniaturas };
      });
    }
    await paso('8 diagnóstico y memoria', async () => p.evaluate(async () => {
      const D = await import('./js/core/diag.js'); const A = await import('./js/core/ajustes.js');
      return { diagActivo: (await A.cargarAjustes()).datos.diagnostico, registros: (await D.listarDiag()).filter((x) => x.modulo === 'unir').length, marca: sessionStorage.length };
    }));
    await paso('9 descargar para usar sin conexión y unir sin red', async () => {
      await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.rejilla');
      await p.evaluate(() => { location.hash = '#/m/unir'; }); await p.waitForSelector('.descarga button:not([hidden])');
      const t0 = Date.now(); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      const ms = Date.now() - t0;
      const cache = await p.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('assets-')));
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await p.evaluate(() => { location.hash = '#/m/unir'; }); await p.waitForSelector('button:has-text("Añadir PDF")');
        await anadir([{ name: 'sin red.pdf', mimeType: 'application/pdf', buffer: pdfs.B }]);
        await p.waitForFunction(() => document.querySelectorAll('.pagina').length === 3, null, { timeout: 30000 });
        await p.waitForFunction(() => document.querySelectorAll('.pagina.pintada').length >= 1, null, { timeout: 30000 });
        const s = await crear();
        return { ms, cache, sinRed: s.paginas.map((x) => x.t).join(' '), nombre: s.nombre };
      } finally { await sinRed(n, ctx, false); }
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const pdfs = await generar();
  await ctl('shellVersion=22&down=false');
  const motores = (process.argv[2] || 'chromium,firefox,webkit').split(',');
  let mal = 0;
  for (const n of motores) {
    const r = await caso(n, pdfs);
    console.log(n, JSON.stringify(r, null, 1));
    mal += Object.values(r).filter((v) => typeof v === 'string' && v.startsWith('ERROR')).length + r.errores.length + r.peticionesAjenas.length;
  }
  console.log(mal ? `FALLOS: ${mal}` : 'OK: 0 fallos');
  process.exit(mal ? 1 : 0);
})();
