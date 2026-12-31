// Fase 8: auditoría del modelo de proyectos y eventos (INSTRUCTIONS Fase 8). Un recurso de cada herramienta, eventos
// solo con identificadores, y exportar/importar el proyecto sin perder nada. Chromium, Firefox y WebKit contra
// pages-server.cjs (:8770). Uso: LANG=C.UTF-8 node tests/ui/fase8.e2e.cjs [chromium,firefox,webkit]
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const PUERTO = process.env.PUERTO || 8770; const BASE = `http://localhost:${PUERTO}/mi-uni/`;
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const ctl = (q) => fetch(`http://localhost:${PUERTO}/__ctl?` + q).then((x) => x.json());
const sinRed = async (n, ctx, on) => { await ctl('down=' + on); if (n !== 'webkit') await ctx.setOffline(on); };
const ESPERADO = /Refused to apply a stylesheet|status of 503/;

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-f8-${n}-`));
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
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 un proyecto con un recurso de cada una de las 23 herramientas: eventos solo con ids', async () => {
      return p.evaluate(async () => {
        const { HERRAMIENTAS } = await import('./js/shell/registry.js');
        const { CATALOGO } = await import('./js/core/events-modelo.js');
        const ev = await import('./js/core/events.js'); const P = await import('./js/core/proyectos.js');
        const vistos = []; const bajas = Object.keys(CATALOGO).map((t) => ev.suscribir(t, (d) => vistos.push([t, Object.keys(d).sort().join(','), JSON.stringify(d)])));
        const pr = await P.crearProyecto('Auditoría «Fase 8» — ñ, comillas "y" barras \\ /');
        const ids = HERRAMIENTAS.filter((t) => t.estado === 'disponible').map((t) => t.id);
        const azar = (n, s) => { const u = new Uint8Array(n); let x = s; for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; u[i] = x >>> 24; } return u; };
        for (const [i, id] of ids.entries()) await P.guardarRecurso(pr.id, new Blob([azar(1000 + i * 997, i + 1)], { type: 'application/pdf' }), { nombre: `${id} — resultado ${i}.pdf`, origen: id });
        // Uno grande (pasa de un trozo de 8 MB), una nota y una referencia hechas por el usuario.
        await P.guardarRecurso(pr.id, new Blob([azar(P.TROZO + 12345, 99)], { type: 'application/octet-stream' }), { nombre: 'grande.bin' });
        await P.guardarRecurso(pr.id, new Blob(['# Nota\nTexto privado que no debe salir en un evento.'], { type: 'text/markdown' }), { nombre: 'nota.md', tipo: 'nota' });
        await P.guardarRecurso(pr.id, new Blob([JSON.stringify({ type: 'book', title: 'Libro', author: [{ family: 'Bosch' }] })], { type: 'application/json' }), { nombre: 'ref.json', tipo: 'referencia' });
        bajas.forEach((b) => b());
        const conTexto = vistos.filter(([, , j]) => /resultado|privado|Libro|Auditoría|\.pdf|\.md/.test(j));
        const fuera = vistos.filter(([t, k]) => k.split(',').some((c) => c && c !== 'origen' && !CATALOGO[t].includes(c)));
        const porTipo = vistos.reduce((a, [t]) => ({ ...a, [t]: (a[t] || 0) + 1 }), {});
        window.__f8 = { pid: pr.id };
        return { herramientas: ids.length, porTipo, conTexto: conTexto.length, fuera: fuera.length,
          bien: ids.length === 23 && porTipo['proyecto:creado'] === 1 && porTipo['documento:generado'] === 23 && porTipo['documento:importado'] === 1 && porTipo['referencia:añadida'] === 1 && !conTexto.length && !fuera.length };
      });
    });
    await paso('2 exportar, borrar e importar: mismos nombres, tipos, orígenes y bytes (SHA-256)', async () => {
      return p.evaluate(async () => {
        const P = await import('./js/core/proyectos.js');
        const sha = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())), (x) => x.toString(16).padStart(2, '0')).join('');
        const huella = async (pid) => (await Promise.all((await P.listarRecursos(pid)).map(async (r) => [r.nombre, r.tipo, r.origen || '', r.mime, r.size, await sha(await P.leerRecurso(r.id))].join('|')))).sort();
        const { pid } = window.__f8; const antes = await huella(pid); const proy = await P.obtenerProyecto(pid);
        const r = await P.exportarProyecto(pid); const { nombre, bytes } = r;
        // Como la descarga: se leen los bytes del ZIP antes de borrar. En WebKit el Blob exportado sigue apuntando a los
        // trozos guardados en IndexedDB, y si se borran antes de leerlo, ya no se puede leer (medido el 31-dic-2026).
        const zip = new Blob([await r.zip.arrayBuffer()], { type: 'application/zip' });
        await P.borrarProyecto(pid);
        const borrado = !(await P.obtenerProyecto(pid)) && (await P.listarRecursos(pid)).length === 0;
        const imp = await P.importarProyecto(new File([zip], nombre));
        const despues = await huella(imp.id); const proy2 = await P.obtenerProyecto(imp.id);
        // Importar otra vez el mismo ZIP: copia con ids nuevos, sin tocar el primero.
        const copia = await P.importarProyecto(new File([zip], nombre)); const proy3 = await P.obtenerProyecto(copia.id);
        const iguales = JSON.stringify(antes) === JSON.stringify(despues) && JSON.stringify(await huella(copia.id)) === JSON.stringify(antes);
        for (const x of [imp.id, copia.id]) await P.borrarProyecto(x);
        return { recursos: antes.length, mb: +(bytes / 1048576).toFixed(1), borrado, mismoId: imp.id === pid, copia: copia.copia, nombreCopia: proy3.nombre.endsWith('(copia)'), iguales,
          bien: antes.length === 26 && borrado && imp.id === pid && proy2.nombre === proy.nombre && iguales && copia.copia && copia.id !== pid && proy3.nombre.endsWith('(copia)') };
      });
    });
    await paso('3 la copia completa lleva el horario fijado (contrato) y lo restaura para Plantillas', async () => {
      return p.evaluate(async () => {
        const db = await import('./js/core/db.js'); const B = await import('./js/core/backup.js'); const H = await import('./js/core/horario-fijado.js');
        await db.escribir('ajustes', 'horarios', { materias: [{ id: 'm1', nombre: 'Química', secciones: [{ id: 's1', nombre: '01', bloques: [{ dia: 2, ini: 480, fin: 600 }] }] }], fijada: { m1: 's1' } });
        await H.publicarHorarioFijado([{ dia: 2, ini: 480, fin: 600, materia: 'Química', seccion: '01' }]);
        const r = await B.exportarTodo(); const zip = new Blob([await r.zip.arrayBuffer()]);
        await db.escribir('ajustes', 'horarios', { materias: [] }); await H.publicarHorarioFijado(null);
        const vacio = await H.leerHorarioFijado();
        const res = await B.importarTodo(zip, { conAjustes: true });
        const vuelto = await H.leerHorarioFijado();
        return { vacio, vuelto, bien: vacio === null && vuelto?.length === 1 && vuelto[0].materia === 'Química' && vuelto[0].dia === 2 && res.proyectos >= 0 };
      });
    });
    await paso('4 recordatorio de respaldo: cancelar «Exportar todo» no cuenta como copia; renombrar sí cuenta como cambio', async () => {
      const P = './js/core/proyectos.js';
      const pid = await p.evaluate(async (P) => { const M = await import(P); const pr = await M.crearProyecto('Respaldo F8'); await M.guardarRecurso(pr.id, new Blob(['x']), { nombre: 'a.txt' }); return pr.id; }, P);
      const leer = () => p.evaluate(async ([P, id]) => (await (await import(P)).obtenerProyecto(id)), [P, pid]);
      // Cancelar el selector de guardado (Chromium); en Firefox y WebKit no hay selector: la descarga clásica sí cuenta.
      await p.evaluate(() => { if (self.showSaveFilePicker) self.showSaveFilePicker = async () => { throw new DOMException('cancelado', 'AbortError'); }; });
      const conSelector = await p.evaluate(() => typeof self.showSaveFilePicker === 'function');
      await ir('#/ajustes/copias', 'text=Exportar todo'); await p.click('text=Exportar todo'); await p.waitForSelector('dialog[open] input[type=password]');
      const descarga = conSelector ? null : p.waitForEvent('download');
      await p.click('dialog[open] button:has-text("Exportar")'); await esperarEstado(conSelector ? /No se guardó la copia/ : /Copia lista/);
      if (descarga) await descarga;
      const tras = await leer();
      const renombrado = await p.evaluate(async ([P, id]) => { const M = await import(P); await M.marcarRespaldo([id], new Date(Date.now() - 60000).toISOString()); await M.renombrarProyecto(id, 'Respaldo F8 (nuevo nombre)'); const x = await M.obtenerProyecto(id); return x.modificado > x.ultimoRespaldo; }, [P, pid]);
      await p.evaluate(async ([P, id]) => (await import(P)).borrarProyecto(id), [P, pid]);
      return { conSelector, ultimoRespaldo: tras.ultimoRespaldo || null, renombrado,
        bien: (conSelector ? !tras.ultimoRespaldo : !!tras.ultimoRespaldo) && renombrado };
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
