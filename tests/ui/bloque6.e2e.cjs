// Bloque 6 (ADR-015) de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770):
// cursos del perfil, proyectos con plantilla y curso, papelera (restaurar y vaciar), y lo que se añada después.
// Deja capturas del tamaño de la pantalla en $CAPTURAS (SIN_FOTOS=1: ninguna).
// Uso: node tests/ui/bloque6.e2e.cjs [chromium,firefox,webkit]
// Consola: en WebKit, page.screenshot() inyecta una hoja que la CSP rechaza (ADR-014): ese aviso se ignora.
// Chromium en Linux da «download» como nombre si el nombre lleva tildes y LANG no es UTF-8 (medido 30-dic-2026).
process.env.LANG = process.env.LANG || 'C.UTF-8';
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const FX = process.env.FX_S12; // PDFs sintéticos (spikes/s12-pdf/gen_fixtures.py) para soltar un PDF en el Compresor
// En los pasos generales no hay selector de «Guardar como»: así la copia completa sale como descarga y se puede
// capturar. guardarArchivo() con selector se prueba aparte, con uno simulado (paso 6).
const SIN_SELECTOR = () => { try { delete window.showSaveFilePicker; } catch { window.showSaveFilePicker = undefined; } };

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b6-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(SIN_SELECTOR);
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
    await paso('5 copia completa: exportar y restaurar en otro navegador', async () => {
      const datos = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const A = await import('./js/core/ajustes.js');
        await A.guardarAjustes({ perfil: { nombre: 'Ana Pérez', universidad: 'UASD' } });
        const a = await P.crearProyecto('Tesis', { plantilla: 'investigacion' }); const b = await P.crearProyecto('Exposición', { plantilla: 'presentacion' });
        const bytes = (n, k) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * k) & 255; return new Blob([u], { type: 'application/pdf' }); };
        await P.guardarRecurso(a.id, bytes(9_000_000, 7), { nombre: 'capítulo 1.pdf', origen: 'compresor' }); // > 1 trozo de 8 MB
        await P.guardarRecurso(a.id, bytes(120_000, 3), { nombre: 'índice.pdf' });
        await P.guardarRecurso(b.id, bytes(50_000, 5), { nombre: 'guion.pdf' });
        const rs = await P.listarTodosRecursos(); return { crc: rs.map((x) => `${x.nombre}:${x.size}:${x.crc32}`).sort(), proyectos: (await P.listarProyectos()).length }; });
      await ir('#/ajustes/copias', 'text=Exportar todo');
      await p.click('text=Exportar todo'); await p.waitForSelector('dialog[open] input[type=password]');
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('dialog[open] button[value=ok]')]);
      const f = path.join(dir, 'copia.zip'); await dl.saveAs(f);
      const nombre = dl.suggestedFilename(); const bytes = fs.statSync(f).size; const msg = await estado();
      const respaldado = await p.evaluate(async () => (await (await import('./js/core/proyectos.js')).listarProyectos()).every((x) => x.ultimoRespaldo));
      // Otro navegador (perfil vacío): restaurar todo.
      const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b6r-${n}-`));
      const c2 = await pw[n].launchPersistentContext(dir2, { viewport: { width: 390, height: 844 } }); await c2.addInitScript(SIN_SELECTOR);
      const q = c2.pages()[0]; q.on('pageerror', (e) => errs.push('2: ' + e.message));
      try {
        await q.goto(BASE + '#/ajustes/copias'); await q.waitForSelector('text=Restaurar una copia');
        const elegir = async (archivo) => { const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('text=Restaurar una copia')]); await fc.setFiles(archivo); };
        await elegir(f); await q.waitForSelector('dialog[open]');
        const texto = await q.textContent('dialog[open] .suave');
        await q.selectOption('dialog[open] select', 'todo'); await q.click('dialog[open] button[value=ok]');
        await q.waitForFunction(() => /Restaurados/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''), null, { timeout: 60000 });
        const fin = await q.textContent('.estado-fijo [role=status]');
        const tras = await q.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const A = await import('./js/core/ajustes.js'); const a = await A.cargarAjustes();
          const rs = await P.listarTodosRecursos(); return { crc: rs.map((x) => `${x.nombre}:${x.size}:${x.crc32}`).sort(), proyectos: (await P.listarProyectos()).map((x) => `${x.nombre}/${x.plantilla}`).sort(), perfil: a.perfil.nombre, cursos: a.cursos.length,
            nombreEnPantalla: (await import('./js/core/ajustes.js')).ajustes().perfil.nombre, sigueEnCopias: !!document.querySelector('[data-clave=avisoRespaldoDias]') }; });
        // Otra vez, solo proyectos: entran como copia.
        await elegir(f); await q.waitForSelector('dialog[open]'); await q.click('dialog[open] button[value=ok]');
        await q.waitForFunction(() => /como copia/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''), null, { timeout: 60000 });
        const otraVez = await q.textContent('.estado-fijo [role=status]');
        // Un ZIP de un solo proyecto no es una copia completa.
        const solo = await q.evaluate(async () => { const P = await import('./js/core/proyectos.js'); const z = await P.exportarProyecto((await P.listarProyectos())[0].id);
          try { await (await import('./js/core/backup.js')).leerRespaldo(z.zip); return 'aceptado'; } catch (e) { return e.message; } });
        return { nombre, mb: +(bytes / 1e6).toFixed(2), msg, respaldado, texto, fin, mismosArchivos: JSON.stringify(tras.crc) === JSON.stringify(datos.crc), archivos: tras.crc.length,
          proyectos: tras.proyectos, perfil: tras.perfil, nombreEnPantalla: tras.nombreEnPantalla, cursos: tras.cursos, otraVez, solo };
      } finally { await c2.close(); fs.rmSync(dir2, { recursive: true, force: true }); }
    });
    await paso('5b copia cifrada: contraseña errónea y correcta', async () => {
      await ir('#/ajustes/copias', 'text=Exportar todo');
      await p.click('text=Exportar todo'); await p.waitForSelector('dialog[open] input[type=password]');
      await p.fill('#dlg-c0', 'corta'); await p.fill('#dlg-c1', 'corta'); await p.click('dialog[open] button[value=ok]');
      const corta = await p.textContent('dialog[open] .dialogo-error');
      await p.fill('#dlg-c0', 'mi clave de prueba'); await p.fill('#dlg-c1', 'mi clave distinta'); await p.click('dialog[open] button[value=ok]');
      const distinta = await p.textContent('dialog[open] .dialogo-error');
      await p.fill('#dlg-c1', 'mi clave de prueba');
      const t0 = Date.now();
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('dialog[open] button[value=ok]')]);
      const msCifrar = Date.now() - t0;
      const f = path.join(dir, 'copia.miuni'); await dl.saveAs(f);
      const cab = fs.readFileSync(f).subarray(0, 8).toString('latin1'); const bytes = fs.statSync(f).size;
      const textoClaro = fs.readFileSync(f).includes(Buffer.from('respaldo.json')); // el ZIP no debe verse por dentro
      const elegir = async () => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Restaurar una copia')]); await fc.setFiles(f); };
      await elegir(); await p.waitForSelector('dialog[open] input[type=password]');
      await p.fill('#dlg-c0', 'no es esta'); await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => /no es correcta/.test(document.querySelector('dialog[open] .suave')?.textContent || ''), null, { timeout: 60000 });
      const errada = await p.textContent('dialog[open] .suave');
      await p.fill('#dlg-c0', 'mi clave de prueba'); const t1 = Date.now(); await p.click('dialog[open] button[value=ok]');
      await p.waitForSelector('dialog[open] select', { timeout: 60000 }); const msDescifrar = Date.now() - t1;
      const resumen = await p.textContent('dialog[open] .suave');
      await p.click('dialog[open] button[value=ok]');
      await p.waitForFunction(() => /Restaurados/.test(document.querySelector('.estado-fijo [role=status]')?.textContent || ''), null, { timeout: 60000 });
      return { nombre: dl.suggestedFilename(), cab, mb: +(bytes / 1e6).toFixed(2), textoClaro, corta, distinta, errada, resumen, fin: await estado(), msCifrar, msDescifrar };
    });
    await paso('6 guardar con selector (simulado) o descarga', async () => p.evaluate(async () => {
      const F = await import('./js/core/files.js'); const b = new Blob([new Uint8Array(1234)], { type: 'application/pdf' });
      const out = {};
      window.showSaveFilePicker = async (o) => { out.sugerido = o.suggestedName; out.tipos = JSON.stringify(o.types); return { createWritable: async () => ({ write: async (x) => { out.escritos = x.size; }, close: async () => {} }) }; };
      out.conSelector = await F.guardarArchivo(b, 'informe final.pdf');
      window.showSaveFilePicker = async () => { throw new DOMException('cancelado', 'AbortError'); };
      out.cancelado = await F.guardarArchivo(b, 'x.pdf');
      window.showSaveFilePicker = async () => { throw new DOMException('no', 'SecurityError'); };
      out.fallaYDescarga = await F.guardarArchivo(b, 'x.pdf');
      delete window.showSaveFilePicker;
      out.sinSelector = await F.guardarArchivo(b, 'x.pdf');
      return out;
    }));
    await paso('7 soltar un PDF en el Compresor', async () => {
      if (!FX) return 'sin FX_S12';
      await ir('#/m/compresor', 'text=Elegir un PDF');
      const pista = await p.isVisible('text=También puedes soltar un PDF aquí.');
      const soltar = async (nombre, tipo, b64) => p.evaluate(async ([nombre, tipo, b64]) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const dt = new DataTransfer(); dt.items.add(new File([bytes], nombre, { type: tipo }));
        // Se suelta sobre el botón (como una persona): el evento sube hasta la zona del módulo.
        const blanco = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Elegir un PDF'));
        const zona = blanco.closest('#contenido > div > div');
        for (const t of ['dragenter', 'dragover']) blanco.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
        const marcada = zona.classList.contains('soltando');
        blanco.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
        return { marcada, quitada: !zona.classList.contains('soltando') };
      }, [nombre, tipo, b64]);
      const txt = await soltar('apuntes.txt', 'text/plain', Buffer.from('hola').toString('base64'));
      const rechazo = await estado();
      const pdf = await soltar('práctica.pdf', 'application/pdf', fs.readFileSync(path.join(FX, 'sint-texto-30p.pdf')).toString('base64'));
      await p.waitForSelector('text=¿Cómo lo quieres?', { timeout: 60000 });
      return { pista, txt, rechazo, pdf, archivo: await p.textContent('.archivo-nombre') };
    });
    await paso('8 compartir un archivo del proyecto (hoja simulada)', async () => {
      const pid = await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); return (await P.listarProyectos()).find((x) => x.nombre === 'Tesis').id; });
      await p.evaluate(() => { window.__compartido = null; navigator.canShare = (d) => !!d.files; navigator.share = async (d) => { window.__compartido = d.files.map((x) => `${x.name}|${x.type}|${x.size}`); }; });
      await ir(`#/proyectos/${pid}`, '.recurso');
      await p.click('[aria-label="Compartir índice.pdf"]'); await p.waitForFunction(() => window.__compartido);
      await foto('proyecto-compartir');
      return p.evaluate(() => window.__compartido);
    });
    await paso('9 ajustes: almacenamiento y red; inicio por categorías', async () => {
      await ir('#/ajustes/almacenamiento', '#uso-proyectos');
      await p.waitForFunction(() => !/Calculando/.test(document.querySelector('#uso-proyectos')?.closest('.grupo')?.textContent || 'Calculando'));
      const almacen = await p.$eval('#uso-proyectos', (e) => e.closest('.grupo').innerText.replace(/\n+/g, ' | '));
      await foto('ajustes-almacen');
      await ir('#/ajustes/red', '#peticiones');
      const red = await p.$eval('#peticiones', (e) => e.closest('.grupo').innerText.replace(/\n+/g, ' | '));
      const bloq = await p.evaluate(async () => { const N = await import('./js/core/net-guard.js'); try { await N.fetchLocal('https://ejemplo.invalid/x'); } catch {} return N.registroRed(); });
      await foto('ajustes-red');
      await ir('#/', '.titulo-cat');
      const cats = await p.$$eval('.titulo-cat', (e) => e.map((x) => `${x.textContent}:${x.nextElementSibling.children.length}`));
      await foto('inicio-categorias');
      return { almacen, red, bloqueadas: bloq.bloqueadas, ultimaBloqueada: JSON.stringify(bloq.ultimas.at(-1)), cats };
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
