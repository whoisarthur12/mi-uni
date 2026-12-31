// Bloque 22: Armador de horarios (INSTRUCTIONS 5.1, CONTEXT §9.10) en Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/bloque22.e2e.cjs [chromium,firefox,webkit]   (CAPTURAS=dir; SIN_FOTOS=1)
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch('http://localhost:8770/__ctl?' + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

// 6 materias × 3 secciones (criterio de aceptación), escritas como las publica la universidad.
const SEIS = [
  ['Cálculo II', 'MAT-201', ['Lu Mi 8:00-9:40 A-204', 'Ma Ju 10:00-11:40 B-12', 'Lu Mi 14:00-15:40 A-110']],
  ['Física I', 'FIS-101', ['Lu Mi 10:00-11:40 L-3', 'Ma Ju 8:00-9:40 L-3', 'Vi 8:00-11:40 L-1']],
  ['Introducción a la Programación', 'INF-110', ['Ma Ju 14:00-15:40 Lab 2', 'Lu Mi 16:00-17:40 Lab 2', 'Vi 14:00-17:40 Lab 1']],
  ['Lengua Española', 'LET-100', ['Vi 14:00-16:00 C-4', 'Sá 8:00-10:00 C-4', 'Ma Ju 16:00-17:00 C-2']],
  ['Química General', 'QUI-100', ['Lu Mi 10:00-11:40 Q-1', 'Ma Ju 8:00-9:40 Q-1', 'Ma Ju 16:00-17:40 Q-2']],
  ['Historia Dominicana', 'HIS-110', ['Vi 10:00-12:00 H-3', 'Sá 10:00-12:00 H-3', 'Lu Mi 12:00-13:00 H-1']],
];

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b22-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !ESPERADO.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob|file):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k) => { if (!process.env.SIN_FOTOS) await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), fullPage: true }); };
  const paso = async (k, fn) => { const t = Date.now(); try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 1200); } console.log(n, k, Date.now() - t, 'ms', JSON.stringify(r[k]).slice(0, 700)); };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel, { timeout: 30000 }); };
  const esperarEstado = (re, timeout = 30000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.estado-fijo p')?.textContent || ''), re.source, { timeout });
  const bajar = async (sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); const f = path.join(dir, await d.suggestedFilename()); await d.saveAs(f); return f; };
  const materia = async (k, nombre, codigo, secciones) => {
    // Desde la interfaz: añadir materia, nombre, código y las horas de cada sección escritas a mano.
    await p.click('#b-anadir-materia');
    const det = p.locator('#lista-materias details.materia').nth(k);
    await det.locator('input[id^="nom-"]').fill(nombre); await det.locator('.fila-seccion input').nth(1).fill(codigo);
    for (let i = 0; i < secciones.length; i++) {
      if (i > 0) { await det.locator('button:has-text("Añadir sección")').click(); }
      const sec = p.locator('#lista-materias details.materia').nth(k).locator('.seccion').nth(i);
      await sec.locator('summary:has-text("Escribir las horas")').click();
      await sec.locator('textarea').fill(secciones[i]); await sec.locator('button:has-text("Añadir estas horas")').click();
    }
  };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await p.evaluate(async () => { const A = await import('./js/core/ajustes.js'); await A.cargarAjustes(); await A.guardarAjustes({ perfil: { nombre: 'Ana Pérez', universidad: 'UASD' }, cursos: [{ id: 'c1', nombre: 'Cálculo II', codigo: 'MAT-201', profesor: 'Dra. Peña' }, { id: 'c2', nombre: 'Física I', codigo: 'FIS-101' }] }); });
    await paso('1 materias desde la interfaz (a mano y desde Ajustes) y aceptación 6×3 < 1 s', async () => {
      await p.click('a[href="#/m/horarios"]'); await p.waitForSelector('#b-anadir-materia');
      await p.click('#b-traer-cursos'); await esperarEstado(/2 materias añadidas/);
      const traidas = await p.$$eval('#lista-materias details.materia > summary', (x) => x.map((e) => e.textContent));
      // Se quitan para entrar las 6 a mano (las 2 traídas tienen una sección vacía: el aviso lo dice).
      await p.click('#b-generar'); const avisos = await p.$$eval('#avisos-datos li', (x) => x.map((e) => e.textContent));
      for (let i = 0; i < 2; i++) { const d0 = p.locator('#lista-materias details.materia').first(); if (!(await d0.evaluate((e) => e.open))) await d0.locator('> summary').click(); await d0.locator('button:has-text("Quitar materia")').click(); await p.click('dialog[open] button[value=ok]'); await p.waitForFunction((k) => document.querySelectorAll('#lista-materias details.materia').length === k, 1 - i); }
      for (let k = 0; k < SEIS.length; k++) await materia(k, ...SEIS[k]);
      await foto('1-materias');
      const bloques = await p.$$eval('.fila-bloque', (x) => x.length);
      const t0 = Date.now(); await p.click('#b-generar'); await p.waitForSelector('#semana-opcion'); const ms = Date.now() - t0;
      const resumen = await p.textContent('#resumen-opciones');
      return { traidas, avisos, bloques, ms, resumen, bien: traidas.length === 2 && avisos.some((a) => /no tiene horas/.test(a)) && bloques === 30 && ms < 1000 && /horarios sin choques/.test(resumen) };
    });
    await paso('2 opciones: sin choques, recorrer, comparar y preferencias (evitar sábado)', async () => {
      const sinChoques = await p.evaluate(() => { const bs = [...document.querySelectorAll('#semana-opcion .semana-col')].map((c) => [...c.children].map((b) => [parseFloat(b.style.top), parseFloat(b.style.top) + parseFloat(b.style.height)])); return bs.every((col) => col.every((a, i) => col.every((b, j) => i === j || a[1] <= b[0] + 0.01 || b[1] <= a[0] + 0.01))); });
      const c1 = await p.textContent('#cifras-opcion');
      await p.click('#b-op-sig'); const pos = await p.textContent('#pos-opcion');
      const filas = await p.$$eval('.comparar-opciones tbody tr', (x) => x.length);
      await p.click('.comparar-opciones tbody tr:nth-child(3) button'); const pos3 = await p.textContent('#pos-opcion');
      await p.check('#evitar-6'); const vieja = await p.isVisible('text=Cambiaste los datos');
      await p.click('#b-generar'); await p.waitForSelector('#semana-opcion');
      const sabado = await p.$$eval('#semana-opcion .semana-dia', (x) => x.map((e) => e.textContent).includes('Sá'));
      await foto('2-opciones');
      return { sinChoques, c1, pos, filas, pos3, vieja, sabado, bien: sinChoques && pos.startsWith('Opción 2 de') && filas === 8 && pos3.startsWith('Opción 3') && vieja && !sabado };
    });
    await paso('3 fijar, fechas, exportar PNG, PDF y .ics; persiste al recargar', async () => {
      await p.click('#b-fijar'); await p.waitForSelector('#semana-fijada');
      await p.click('#b-ics'); await esperarEstado(/fechas/); const sinFechas = await p.evaluate(() => document.activeElement?.id);
      await p.fill('#sem-inicio', '2027-01-11'); await p.fill('#sem-fin', '2027-04-30'); await p.dispatchEvent('#sem-fin', 'change'); await p.dispatchEvent('#sem-inicio', 'change');
      await p.click('#b-ics'); await p.waitForSelector('#t-res-horario-ics'); const fIcs = await bajar('#resultado-horario button:has-text("Descargar")');
      const ics = fs.readFileSync(fIcs, 'utf8');
      await p.click('#b-png'); await p.waitForSelector('#t-res-horario-png'); const fPng = await bajar('#resultado-horario button:has-text("Descargar")');
      const png = fs.readFileSync(fPng); const ancho = png.readUInt32BE(16), alto = png.readUInt32BE(20);
      await p.click('#b-pdf'); await p.waitForSelector('#t-res-horario-pdf'); const fPdf = await bajar('#resultado-horario button:has-text("Descargar")');
      const pdf = fs.readFileSync(fPdf);
      await foto('3-fijado');
      await p.reload(); await p.waitForSelector('#semana-fijada');
      const tras = { materias: await p.$$eval('#lista-materias details.materia', (x) => x.length), inicio: await p.inputValue('#sem-inicio') };
      const eventos = (ics.match(/BEGIN:VEVENT/g) || []).length;
      // Contrato compartido (core/horario-fijado.js): solo los campos para dibujar, nada del estado interno.
      const contrato = await p.evaluate(async () => (await (await import('./js/core/db.js')).leer('ajustes', 'horario-fijado')));
      const camposOk = contrato?.v === 1 && contrato.bloques.every((b) => Object.keys(b).every((k) => ['dia', 'ini', 'fin', 'materia', 'codigo', 'color', 'seccion', 'profesor', 'aula'].includes(k)));
      tras.contrato = { bloques: contrato?.bloques?.length, camposOk };
      return { sinFechas, eventos, png: `${ancho}x${alto}`, pdfKB: Math.round(pdf.length / 1024), tras,
        bien: !!camposOk && contrato.bloques.length > 0 && sinFechas === 'sem-inicio' && eventos >= 10 && /TZID=America\/Santo_Domingo/.test(ics) && /UNTIL=20270501T035959Z/.test(ics) && /\r\n/.test(ics) && ancho === 2000 && alto === 1360 && pdf.subarray(0, 5).toString() === '%PDF-' && pdf.length < 40000 && tras.materias === 6 && tras.inicio === '2027-01-11' };
    });
    await paso('4 sin solución: explica qué materias siempre chocan', async () => {
      await p.evaluate(async () => { const { escribir } = await import('./js/core/db.js'); const { leer } = await import('./js/core/db.js'); const v = await leer('ajustes', 'horarios'); await escribir('ajustes', 'horarios-copia', v);
        await escribir('ajustes', 'horarios', { materias: [{ id: 'a', nombre: 'Álgebra', secciones: [{ id: 'a1', nombre: '01', bloques: [{ dia: 1, ini: 480, fin: 600 }] }] }, { id: 'b', nombre: 'Biología', secciones: [{ id: 'b1', nombre: '01', bloques: [{ dia: 1, ini: 540, fin: 660 }] }] }] }); });
      await p.reload(); await p.waitForSelector('#b-generar'); await p.click('#b-generar'); await p.waitForSelector('#sin-opciones');
      const t = await p.textContent('#sin-opciones');
      await p.evaluate(async () => { const { escribir, leer } = await import('./js/core/db.js'); await escribir('ajustes', 'horarios', await leer('ajustes', 'horarios-copia')); });
      return { t, bien: /Siempre chocan: «Álgebra» y «Biología»/.test(t) };
    });
    await paso('5 guardar en proyecto (datos + PDF + PNG + .ics), exportar e importar datos, y entra en la copia completa', async () => {
      await p.reload(); await p.waitForSelector('#semana-fijada');
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.crearProyecto('Semestre 2027-1', { plantilla: 'libre' }); });
      await p.click('#b-guardar-horario'); await p.waitForSelector('dialog[open]'); await p.click('dialog[open] button[value=ok]'); await esperarEstado(/Guardado en el proyecto \(4 archivos\)/);
      const recs = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarTodosRecursos()).map((x) => `${x.tipo}:${x.mime}`).sort(); });
      await p.click('summary:has-text("Compartir o reutilizar")'); await p.click('button:has-text("Exportar datos")'); await p.waitForSelector('#t-res-horario-json');
      const fJson = await bajar('#resultado-horario button:has-text("Descargar")');
      await p.evaluate(async () => { const { escribir } = await import('./js/core/db.js'); await escribir('ajustes', 'horarios', { materias: [] }); });
      await p.reload(); await p.waitForSelector('#b-importar-horario', { state: 'attached' }); await p.click('summary:has-text("Compartir o reutilizar")');
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#b-importar-horario')]); await fc.setFiles(fJson);
      await esperarEstado(/6 materias importadas/);
      const copia = await p.evaluate(async () => { const B = await import('./js/core/backup.js'); const r = await B.exportarTodo(); const l = await B.leerRespaldo(r.zip); return l._man.horarios?.materias?.length; });
      return { recs, copia, bien: recs.join(',') === 'documento:application/pdf,documento:text/calendar,horario:application/json,imagen:image/png' && copia === 6 };
    });
    await paso('6 sin conexión tras descargar: genera y exporta el PDF', async () => {
      await ir('#/m/horarios', '#b-generar');
      await p.waitForSelector('.descarga button:not([hidden])'); await p.click('.descarga button:not([hidden]):has-text("Descargar")');
      await p.waitForFunction(() => /Descargado/.test(document.querySelector('.descarga')?.textContent || ''), null, { timeout: 120000 });
      await sinRed(n, ctx, true);
      try {
        await p.goto(BASE + '#/'); await p.waitForSelector('.rejilla .tarjeta', { timeout: 30000 });
        await ir('#/m/horarios', '#b-generar'); await p.click('#b-generar'); await p.waitForSelector('#semana-opcion');
        await p.click('#b-fijar'); await p.click('#b-pdf'); await p.waitForSelector('#t-res-horario-pdf');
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
