// Spike S4: mide nspell con dos diccionarios es_DO en un worker módulo, con la CSP de la app.
const texto = Array.from({ length: 400 }, () => 'La fotosíntesis es el proceso mediante el cual las plantas convierten la luz en energía química y los estudiantes de la universidad estuvieran analizando esos datos.').join(' ');
const probar = ['fotosintesis', 'proseso', 'tambien', 'despues', 'nesesario', 'exepción', 'pingüino', 'concho', 'guagua', 'motoconcho', 'yipeta'];
const correr = (dic) => new Promise((ok) => { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { ok(e.data); w.terminate(); }; w.onerror = (e) => ok({ ok: false, error: e.message || 'error del worker' }); w.postMessage({ dic, texto, probar }); });
window.resultado = (async () => { const r = {}; for (const d of ['es_DO', 'npm-es_DO']) r[d] = await correr(d); document.getElementById('out').textContent = JSON.stringify(r, null, 1); return r; })();
