// Bloque 5 (ADR-014) de punta a punta en Chromium, Firefox y WebKit, contra pages-server.cjs (:8770):
// buscador global, diagnóstico opt-in (nada se anota apagado; rotación; reporte sin nombres de archivo),
// bus de eventos (payload inválido rechazado; las bajas del canal se prueban en Node) y ninguna petición
// a otro origen. Deja capturas en $CAPTURAS (por defecto, una carpeta temporal).
// Uso: node tests/ui/bloque5.e2e.cjs [chromium,firefox,webkit]
// Consola: se ignoran los rechazos de eventos que la prueba provoca a propósito y, en WebKit, el aviso de CSP
// por la hoja que page.screenshot() inyecta (medido: 7 capturas → 7 avisos; SIN_FOTOS=1 → 0).
const pw = require('playwright'); const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = 'http://localhost:8770/mi-uni/';
const CAPT = process.env.CAPTURAS || fs.mkdtempSync(path.join(os.tmpdir(), 'miuni-capturas-'));
const NOMBRE_SECRETO = 'tesis-secreta-de-ana.pdf';

async function caso(n) {
  const r = {}; const errs = []; const ajenas = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `miuni-b5-${n}-`));
  const ctx = await pw[n].launchPersistentContext(dir, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = ctx.pages()[0] || await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/Evento rechazado|Refused to apply a stylesheet/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  ctx.on('request', (q) => { if (!q.url().startsWith('http://localhost:8770/') && !/^(data|blob):/.test(q.url())) ajenas.push(q.url()); });
  // Capturas del tamaño de la pantalla (390×844), como la vería alguien en el teléfono; `abajo` recorre la página.
  const foto = async (k, abajo = false) => { if (process.env.SIN_FOTOS) return; if (abajo) await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.screenshot({ path: path.join(CAPT, `${n}-${k}.png`), caret: 'initial' }); }; // caret 'initial': sin hoja inyectada (la CSP de WebKit la rechaza)
  const paso = async (k, fn) => { try { r[k] = await fn(); } catch (e) { r[k] = 'ERROR ' + String(e.message).slice(0, 240); } };
  const ir = async (hash, sel) => { await p.evaluate((x) => { location.hash = x; }, hash); await p.waitForSelector(sel); };
  try {
    await p.goto(BASE); await p.waitForSelector('.rejilla .tarjeta');
    await paso('1 datos de prueba', () => p.evaluate(async (secreto) => {
      const P = await import('./js/core/proyectos.js');
      const a = await P.crearProyecto('Tesis de Biología');
      const b = await P.crearProyecto('Informe de Química Orgánica');
      const pdf = (kb) => new Blob([new Uint8Array(kb * 1000)], { type: 'application/pdf' });
      await P.guardarRecurso(a.id, pdf(200), { nombre: 'capítulo 2 (comprimido).pdf', origen: 'compresor' });
      await P.guardarRecurso(a.id, pdf(50), { nombre: secreto });
      await P.guardarRecurso(b.id, pdf(80), { nombre: 'práctica 3.pdf', origen: 'compresor' });
      return { proyectos: (await P.listarProyectos()).length };
    }, NOMBRE_SECRETO));
    await p.reload(); await p.waitForSelector('.rejilla .tarjeta');
    await paso('2 buscador', async () => {
      const out = {};
      for (const q of ['achicar', 'QUIMICA', 'capitulo pdf', 'comprimri', 'caratula', 'zzzz']) {
        await p.fill('.buscar input', q); await p.waitForTimeout(50);
        out[q] = await p.evaluate(() => ({
          estado: document.querySelector('[role=status][aria-live]').textContent,
          secciones: [...document.querySelectorAll('#contenido h2')].map((x) => x.textContent),
          primero: document.querySelector('#contenido .tarjeta-titulo, #contenido .fila-nombre')?.textContent || null,
        }));
        if (q === 'capitulo pdf') await foto('buscar');
      }
      return out;
    });
    await paso('3 archivo resaltado', async () => {
      await p.fill('.buscar input', 'capitulo');
      await p.click('#contenido .fila-proy a');
      await p.waitForSelector('.recurso[aria-current]');
      await p.waitForTimeout(200);
      await foto('resaltado');
      return p.evaluate(() => ({ hash: location.hash.replace(/[0-9a-f-]{36}/g, 'ID'), resaltado: document.querySelector('.recurso[aria-current] .recurso-nombre').textContent, foco: document.activeElement.matches('.recurso[aria-current]') }));
    });
    await paso('4 apagado no anota', async () => {
      await ir('#/m/compresor', '.descarga'); await ir('#/', '.rejilla');
      await ir('#/ajustes/diagnostico', '#diag-activo');
      await foto('diagnostico-apagado');
      return p.evaluate(async () => ({ activo: document.querySelector('#diag-activo').checked, registros: (await (await import('./js/core/diag.js')).listarDiag()).length }));
    });
    await paso('5 encendido anota', async () => {
      await p.check('#diag-activo'); await p.waitForTimeout(100);
      await ir('#/m/compresor', '.descarga'); await ir('#/proyectos', 'h1');
      await p.evaluate(async () => { const P = await import('./js/core/proyectos.js'); await P.borrarRecurso('no-existe'); });
      await ir('#/ajustes/diagnostico', '#diag-activo');
      await p.waitForSelector('#contenido .lista .recurso');
      await foto('diagnostico'); await foto('diagnostico-abajo', true);
      return p.evaluate(async () => {
        const rs = await (await import('./js/core/diag.js')).listarDiag();
        return { registros: rs.map((x) => `${x.evento}/${x.modulo}/${x.exito}`), filas: [...document.querySelectorAll('#contenido .lista .recurso')].map((x) => x.textContent), integracion: document.querySelector('#integracion').textContent, persiste: (await (await import('./js/core/ajustes.js')).cargarAjustes()).datos.diagnostico };
      });
    });
    await paso('6 reporte sin nombres', async () => {
      const txt = await p.evaluate(async () => {
        const D = await import('./js/core/diag.js'); const M = await import('./js/core/diag-modelo.js'); const P = await import('./js/core/proyectos.js');
        D.diag('prueba:texto', { modulo: 'compresor', exito: false, codigo: 'No se pudo abrir tesis-secreta-de-ana.pdf', message: 'tesis-secreta-de-ana.pdf', nombre: 'tesis-secreta-de-ana.pdf' });
        await D.diagAlDia();
        return M.reporte(await D.listarDiag(), { ...D.contextoDiag(), integ: M.integracion(await P.listarTodosRecursos()) });
      });
      return { lineas: txt.split('\n').length, contieneNombre: txt.includes('tesis-secreta'), contieneProyecto: txt.includes('Biología'), cabecera: txt.split('\n').slice(0, 6) };
    });
    await paso('7 copiar reporte', async () => {
      await p.reload(); await p.waitForSelector('#contenido .lista .recurso');
      await p.click('text=Copiar reporte'); await p.waitForTimeout(300);
      return p.evaluate(() => ({ estado: document.querySelector('.estado-fijo [role=status]').textContent, manual: !document.querySelector('textarea.reporte').hidden }));
    });
    await paso('8 rotación 500', () => p.evaluate(async () => {
      const D = await import('./js/core/diag.js');
      for (let i = 0; i < 520; i++) D.diag('prueba:rotacion', { modulo: 'nucleo', exito: true, duracionMs: i, i });
      await D.diagAlDia();
      const rs = await D.listarDiag();
      return { n: rs.length, ultimo: rs.at(-1).i, primeroDeRotacion: rs.find((x) => x.evento === 'prueba:rotacion').i };
    }));
    await paso('9 eventos', () => p.evaluate(async () => {
      const E = await import('./js/core/events.js');
      const vistos = [];
      const baja = E.suscribir('documento:generado', (d) => vistos.push(d));
      const P = await import('./js/core/proyectos.js');
      const [pr] = await P.listarProyectos();
      const rec = await P.guardarRecurso(pr.id, new Blob([new Uint8Array(10)]), { nombre: 'x.pdf', origen: 'compresor' });
      const invalido = E.publicar('documento:generado', { proyectoId: pr.id, nombre: 'tesis.pdf' });
      baja();
      return { recibidos: vistos.length, payload: Object.keys(vistos[0] || {}).sort(), mismoRecurso: vistos[0]?.recursoId === rec.id, invalidoPublicado: invalido };
    }));
    await paso('10 inicio y ajustes (capturas)', async () => {
      await ir('#/', '.rejilla'); await foto('inicio');
      await ir('#/ajustes', '.panel-ajustes'); await foto('ajustes', true);
      return 'ok';
    });
    r.errores = errs; r.peticionesAjenas = ajenas;
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  return r;
}

(async () => {
  const motores = (process.argv[2] || 'chromium,firefox,webkit').split(',');
  for (const n of motores) console.log(n, JSON.stringify(await caso(n), null, 1));
  console.log('capturas en', CAPT);
})();
