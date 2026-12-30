// Bloque 6 (ADR-015) de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770):
// cursos del perfil, proyectos con plantilla y curso, papelera (restaurar y vaciar), y lo que se añada después.
// Deja capturas del tamaño de la pantalla en $CAPTURAS (SIN_FOTOS=1: ninguna).
// Uso: node tests/ui/bloque6.e2e.cjs [chromium,firefox,webkit]
// Consola: en WebKit, page.screenshot() inyecta una hoja que la CSP rechaza (ADR-014): ese aviso se ignora.
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b6-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  const foto = async (k, abajo = false) => { if (process.env.SIN_FOTOS) return; if (abajo) await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), caret: 'initial' }); };
  const paso = async (k, fn) => { try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 240); } };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel); };
  // Oyente de eventos de la app; se vuelve a poner tras cada recarga.
  const escuchar = () => p.evaluate(async () => { const E = await import('./js/core/events.js'); window.__ev = [];
    for (const t of ['curso:cambiado', 'proyecto:creado']) E.suscribir(t, (d) => window.__ev.push(`${t} ${Object.keys(d).sort().join(',')}`)); });
  const eventos = () => p.evaluate(() => window.__ev);
  const estado = () => p.textContent('.estado-fijo [role=status]');
  const dialogo = async (valores, boton = 'dialog button[value=ok]') => {
    await p.waitForSelector('dialog[open]');
    for (const [sel, v] of Object.entries(valores)) { const el = await p.$(`dialog[open] ${sel}`); if ((await el.evaluate((e) => e.tagName)) === 'SELECT') await el.selectOption(v); else await el.fill(v); }
    await p.click(boton); await p.waitForSelector('dialog[open]', { state: 'detached' });
  };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');

    await paso('1 cursos', async () => {
      await ir('#/ajustes/cursos', 'text=Añadir curso'); await escuchar();
      await p.click('text=Añadir curso'); await p.click('dialog button[value=ok]');
      const vacio = await p.textContent('dialog[open] .dialogo-error');
      await dialogo({ '#dlg-c0': 'Química Orgánica', '#dlg-c1': 'QUI-201', '#dlg-c2': '03', '#dlg-c3': 'Dra. Peña', '#dlg-c4': '2027-1' });
      await p.click('text=Añadir curso'); await dialogo({ '#dlg-c0': 'Cálculo II' });
      await p.click('text=Añadir curso'); await dialogo({ '#dlg-c0': 'Historia Dominicana' });
      await p.click('[aria-label="Archivar Historia Dominicana"]'); await p.waitForSelector('text=Archivados');
      await p.click('[aria-label="Editar Cálculo II"]'); await dialogo({ '#dlg-c3': 'Prof. Gómez' });
      await foto('cursos'); const ev = await eventos();
      await p.reload(); await p.waitForSelector('text=Archivados');
      return p.evaluate(async (v) => { const A = await import('./js/core/ajustes.js'); const a = await A.cargarAjustes();
        return { eventos: v.ev, vacio: v.vacio, cursos: a.cursos.map((c) => `${c.nombre}|${c.codigo}|${c.profesor}|${c.archivado}`), filas: document.querySelectorAll('.recurso').length }; }, { vacio, ev });
    });
    await paso('2 proyecto con plantilla y curso', async () => {
      await ir('#/proyectos', '.vacio'); await escuchar();
      await p.click('text=Crear proyecto');
      const opciones = await p.$$eval('dialog[open] select', (ss) => ss.map((s) => [...s.options].map((o) => o.textContent)));
      await foto('nuevo-proyecto');
      const curso = await p.$eval('dialog[open] #dlg-c2', (s) => [...s.options].find((o) => o.textContent.startsWith('Química')).value);
      await dialogo({ '#dlg-c0': 'Informe de laboratorio 3', '#dlg-c1': 'trabajo', '#dlg-c2': curso });
      await p.waitForSelector('text=Herramientas sugeridas');
      await foto('proyecto-sugerencias', true);
      const ev = await eventos();
      return p.evaluate(([ops, ev]) => ({ eventos: ev, opciones: ops, subtitulo: document.querySelector('#contenido h1 + p.suave')?.textContent,
        sugeridas: [...document.querySelectorAll('#contenido .fila-proy .fila-nombre')].map((x) => x.textContent),
        enlaceCompresor: !!document.querySelector('#contenido .fila-proy a[href="#/m/compresor"]') }), [opciones, ev]);
    });
    await paso('3 papelera de archivos', async () => {
      const pid = await p.evaluate(() => decodeURIComponent(location.hash.split('/')[2]));
      await p.evaluate(async (id) => { const P = await import('./js/core/proyectos.js');
        await P.guardarRecurso(id, new Blob([new Uint8Array(300_000)], { type: 'application/pdf' }), { nombre: 'borrador.pdf', origen: 'compresor' });
        await P.guardarRecurso(id, new Blob([new Uint8Array(100_000)], { type: 'application/pdf' }), { nombre: 'anexo.pdf' }); }, pid);
      await p.reload(); await p.waitForSelector('.recurso');
      await p.click('[aria-label="Quitar borrador.pdf"]'); await p.waitForFunction(() => document.querySelectorAll('.recurso').length === 1);
      const tras = { estado: await estado(), quedan: await p.$$eval('.recurso-nombre', (x) => x.map((e) => e.textContent)) };
      const fuera = await p.evaluate(async (id) => { const P = await import('./js/core/proyectos.js'); const S = await import('./js/core/search.js');
        const ix = S.indice({ proyectos: await P.listarProyectos(), recursos: await P.listarTodosRecursos() });
        const z = await P.exportarProyecto(id); const ent = await (await import('./js/core/zip.js')).readZip(new File([z.zip], 'z.zip'));
        return { buscador: S.buscar('borrador', ix).length, zip: ent.map((e) => e.name.replace(/^archivos\/[0-9a-f-]{36}-/, '')).sort() }; }, pid);
      await ir('#/proyectos', '.tarjeta-proy');
      const enlace = await p.textContent('a[href="#/proyectos/papelera"]');
      await ir('#/proyectos/papelera', 'text=Restaurar');
      await foto('papelera');
      await p.click('[aria-label="Restaurar borrador.pdf"]'); await p.waitForSelector('text=La papelera está vacía.');
      const restaurado = await estado();
      return { ...tras, ...fuera, enlace, restaurado, enProyecto: await p.evaluate(async (id) => (await (await import('./js/core/proyectos.js')).listarRecursos(id)).length, pid) };
    });
    await paso('4 papelera de proyectos y vaciar', async () => {
      const pid = await p.evaluate(async () => (await (await import('./js/core/proyectos.js')).listarProyectos())[0].id);
      await ir(`#/proyectos/${pid}`, 'text=Mover a la papelera');
      await p.click('button:has-text("Mover a la papelera")'); await p.click('dialog button[value=ok]');
      await p.waitForSelector('.vacio');
      const lista = await p.textContent('a[href="#/proyectos/papelera"]');
      const directo = await (async () => { await ir(`#/proyectos/${pid}`, 'h1'); return p.textContent('h1'); })();
      await ir('#/proyectos/papelera', 'text=Vaciar papelera');
      await p.click('text=Vaciar papelera'); await p.click('dialog button[value=ok]');
      await p.waitForSelector('text=La papelera está vacía.');
      const vaciado = await estado();
      const quedan = await p.evaluate(async () => { const D = await import('./js/core/db.js'); const db = await D.abrirDB();
        const cuenta = (s) => D.prom(db.transaction(s).objectStore(s).count());
        return { proyectos: await cuenta('proyectos'), recursos: await cuenta('recursos'), trozos: await cuenta('trozos') }; });
      return { lista, directo, vaciado, quedan };
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const motores = (process.argv[2] || 'chromium,firefox,webkit').split(',');
  for (const n of motores) console.log(n, JSON.stringify(await caso(n), null, 1));
  if (!process.env.SIN_FOTOS) console.log('capturas en', CAPT);
})();
