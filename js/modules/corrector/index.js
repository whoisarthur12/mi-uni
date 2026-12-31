// Corrector ortográfico (INSTRUCTIONS 4.3, CONTEXT §9.7, ADR-018): nspell + diccionario es_DO en un worker que vive
// mientras la herramienta está abierta. El texto se escribe en un <textarea>; detrás, una capa con el mismo texto
// subraya las palabras dudosas (un textarea no permite subrayar). Se recorren las dudas una a una con sugerencias,
// «Ignorar» y «Añadir al diccionario». El diccionario personal vive en Ajustes (entra en las copias de seguridad).
import { h, descargarBlob } from '../../core/dom.js';
import { pedirTexto } from '../../core/dialogo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar } from '../../core/files.js';
import { elegirDeProyecto, guardarEnProyectoUI } from '../../core/elegir-proyecto.js';
import { createWorker } from '../../core/workers.js';
import { fetchLocal } from '../../core/net-guard.js';
import { ajustes, guardarAjustes } from '../../core/ajustes.js';
import { TIPOS_TEXTO, tipoDeArchivo, extraerTexto } from '../../engines/text/extraer.js';
import { avisosConfusion, leerDiccionario, escribirDiccionario } from '../../engines/text/ortografia.js';
import { textoDePdf } from '../../engines/pdf/texto.js';

const WORKER = new URL('../../engines/text/ortografia-worker.js', import.meta.url).href;
const DIC = new URL('../../vendor/rla-es-2.9-es_DO/', import.meta.url).href;
const CLAVE = 'mi-uni:corrector';
const NUM = new Intl.NumberFormat('es', { useGrouping: 'always' });
const n = (x) => NUM.format(x);
let worker = null, limpiar = [];

/** Llamadas al worker con respuesta: { id, op } → promesa. */
function rpc(w) {
  let sig = 0; const pend = new Map();
  w.onmessage = ({ data }) => { const p = pend.get(data.id); if (!p) return; pend.delete(data.id); if (data.type === 'done') p.ok(data.payload); else p.mal(Object.assign(new Error(data.payload?.message || 'Error del corrector'), { code: 'CORRECTOR' })); };
  w.onerror = (e) => { for (const p of pend.values()) p.mal(new Error(e.message || 'El corrector se detuvo.')); pend.clear(); };
  return (op, datos = {}, transfer = []) => new Promise((ok, mal) => { const id = ++sig; pend.set(id, { ok, mal }); w.postMessage({ id, op, ...datos }, transfer); });
}

export default {
  desmontar() {
    worker?.terminate(); worker = null;
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = [];
  },

  async montar(zona) {
    let prefs; try { prefs = { confusiones: false, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { prefs = { confusiones: false }; }
    const guardarPrefs = () => { try { localStorage.setItem(CLAVE, JSON.stringify(prefs)); } catch { /* modo privado */ } };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    let llamar = null, listo = null; // listo: promesa del diccionario cargado
    let dudas = [], avisos = [], actual = -1, ignoradas = new Set(), temporizador = 0, nombre = '', turno = 0;
    const sugerencias = new Map();

    // ---------- Diccionario ----------
    function arrancar() {
      if (listo) return listo;
      avisar('Cargando el diccionario (la primera vez tarda un segundo)…');
      worker = createWorker(WORKER, { name: 'corrector' }); llamar = rpc(worker);
      const t0 = performance.now();
      listo = (async () => {
        const [aff, dic] = await Promise.all(['es_DO.aff', 'es_DO.dic'].map((f) => fetchLocal(DIC + f).then((r) => { if (!r.ok) throw new Error(`No se pudo leer el diccionario (${r.status}).`); return r.text(); })));
        const r = await llamar('cargar', { aff, dic, personal: ajustes()?.diccionario || [] });
        diag('corrector:cargar', { modulo: 'corrector', exito: true, duracionMs: performance.now() - t0, cargaMs: r.ms });
        avisar('');
      })();
      listo.catch((e) => { avisar(`No se pudo cargar el diccionario: ${e.message}`); diag('corrector:cargar', { modulo: 'corrector', exito: false, codigo: codigoDeError(e) }); listo = null; worker?.terminate(); worker = null; });
      return listo;
    }

    // ---------- Editor con capa ----------
    const area = h('textarea', { id: 'texto-corrector', spellcheck: 'false', autocapitalize: 'sentences', placeholder: 'Pega o escribe aquí tu texto…', 'aria-describedby': 'nota-corrector' });
    const capa = h('div.capa-corrector', { 'aria-hidden': 'true' });
    const editor = h('div.editor-corrector', {}, capa, area);
    const ajustarAlto = () => { area.style.height = 'auto'; area.style.height = `${Math.max(area.scrollHeight + 2, 192)}px`; };
    function pintarCapa() {
      const t = area.value; const out = []; let k = 0;
      const marcas = [...dudas.map((d, j) => ({ i: d.i, len: d.w.length, cls: j === actual ? 'duda actual' : 'duda' })),
        ...(prefs.confusiones ? avisos.map((a) => ({ i: a.i, len: a.len, cls: 'aviso-confusion' })) : [])].sort((a, b) => a.i - b.i);
      for (const m of marcas) { if (m.i < k) continue; out.push(t.slice(k, m.i), h(`mark.${m.cls.replace(' ', '.')}`, {}, t.slice(m.i, m.i + m.len))); k = m.i + m.len; }
      out.push(t.slice(k), '\n'); // el salto final deja el mismo alto que el textarea con una línea vacía al final
      capa.replaceChildren(...out);
    }

    // ---------- Panel de la duda actual ----------
    const cifras = h('p.suave', { id: 'cifras-corrector', 'aria-live': 'polite' });
    const palabra = h('p.duda-palabra', { id: 'duda-palabra' });
    const contexto = h('p.suave.pequeno', { id: 'duda-contexto' });
    const lista = h('div.acciones-fila.sugerencias', { id: 'sugerencias' });
    const todas = h('input', { id: 'cambiar-todas', type: 'checkbox' });
    const otra = h('input', { id: 'otra-palabra', type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Escribir otra palabra' });
    const posicion = document.createTextNode('');
    const bAnt = h('button.pildora.pildora-sec.icono-solo', { type: 'button', id: 'b-duda-ant', 'aria-label': 'Duda anterior', on: { click: () => ir(actual - 1) } }, '‹');
    const bSig = h('button.pildora.pildora-sec.icono-solo', { type: 'button', id: 'b-duda-sig', 'aria-label': 'Duda siguiente', on: { click: () => ir(actual + 1) } }, '›');
    const panel = h('section.panel-duda', { id: 'panel-duda', hidden: true, 'aria-labelledby': 'pos-duda' },
      h('div.panel-duda-cabeza', {}, h('span.suave.pequeno', { id: 'pos-duda' }, posicion), palabra, h('span.navegar-dudas', {}, bAnt, bSig)),
      contexto, lista,
      h('div.acciones-fila', {},
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-ignorar', on: { click: ignorar } }, 'Ignorar en este texto'),
        h('button.pildora.pildora-sec', { type: 'button', id: 'b-anadir', on: { click: anadir } }, 'Añadir al diccionario')),
      h('details.plegable.mas-duda', {}, h('summary', {}, 'Más opciones'),
        h('div.pila', {},
          h('label.opcion-check', { for: 'cambiar-todas' }, todas, h('span', {}, 'Cambiar todas las veces que aparece')),
          h('div.fila-otra', {}, otra, h('button.pildora.pildora-sec', { type: 'button', id: 'b-cambiar-otra', on: { click: () => { const v = otra.value.trim(); if (v) cambiar(v); } } }, 'Cambiar')))));
    const sinDudas = h('p.estado-ok', { id: 'sin-dudas', hidden: true }, 'No hay palabras dudosas.');

    async function mostrar() {
      if (actual < 0 || actual >= dudas.length) { panel.hidden = true; return; }
      const d = dudas[actual]; const t = area.value;
      panel.hidden = false;
      posicion.data = `Duda ${actual + 1} de ${dudas.length}`;
      palabra.textContent = d.w;
      const a = Math.max(0, d.i - 40), b = Math.min(t.length, d.i + d.w.length + 40);
      contexto.replaceChildren(a > 0 ? '…' : '', t.slice(a, d.i), h('b', {}, d.w), t.slice(d.i + d.w.length, b), b < t.length ? '…' : '');
      bAnt.disabled = actual === 0; bSig.disabled = actual === dudas.length - 1;
      otra.value = d.w;
      const w = d.w;
      if (!sugerencias.has(w)) { lista.replaceChildren(h('span.suave.pequeno', {}, 'Buscando sugerencias…')); const r = await llamar('sugerir', { palabras: [w] }); Object.entries(r).forEach(([k, v]) => sugerencias.set(k, v)); }
      if (dudas[actual]?.w !== w) return; // ya se movió a otra
      const s = sugerencias.get(w);
      lista.replaceChildren(...(s.length ? s.map((x) => h('button.pildora.pildora-prim.sugerencia', { type: 'button', on: { click: () => cambiar(x) } }, x)) : [h('span.suave.pequeno', {}, 'Sin sugerencias: escribe la palabra correcta abajo o añádela al diccionario.')]));
      // La marca actual a la vista (sin abrir el teclado del teléfono).
      capa.querySelector('mark.actual')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    function ir(k) { actual = Math.max(0, Math.min(dudas.length - 1, k)); pintarCapa(); mostrar(); }

    function cambiar(nuevo) {
      const d = dudas[actual]; if (!d) return;
      const viejo = d.w; let t = area.value;
      if (todas.checked) {
        const re = new RegExp(`(?<![\\p{L}])${viejo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'gu');
        t = t.replace(re, nuevo);
        area.value = t;
      } else area.setRangeText(nuevo, d.i, d.i + viejo.length, 'end');
      ajustarAlto(); revisarYa({ desde: d.i });
      diag('corrector:cambiar', { modulo: 'corrector', exito: true, todas: todas.checked });
    }
    function ignorar() { const d = dudas[actual]; if (!d) return; ignoradas.add(d.w.toLowerCase()); revisarYa({ desde: d.i }); }
    async function anadir() {
      const d = dudas[actual]; if (!d) return;
      const w = d.w; const dic = [...new Set([...(ajustes()?.diccionario || []), w])];
      await llamar('añadir', { w }); await guardarAjustes({ diccionario: dic }); pintarDiccionario();
      avisar(`«${w}» está en tu diccionario.`); revisarYa({ desde: d.i });
    }

    // ---------- Revisar ----------
    async function revisarYa({ desde } = {}) {
      clearTimeout(temporizador);
      const texto = area.value; const yo = ++turno;
      if (!texto.trim()) { dudas = []; avisos = []; actual = -1; pintarCapa(); panel.hidden = true; sinDudas.hidden = true; cifras.textContent = ''; listaDudas.replaceChildren(); resumenLista.textContent = 'Lista de dudas'; return; }
      try { await arrancar(); } catch { return; }
      const r = await llamar('revisar', { texto, ignorar: [...ignoradas] });
      if (yo !== turno) return; // llegó otra revisión más nueva
      dudas = r.dudas; avisos = prefs.confusiones ? avisosConfusion(texto) : [];
      const antes = desde ?? (dudas[actual]?.i ?? 0);
      actual = dudas.length ? Math.max(0, dudas.findIndex((d) => d.i >= antes)) : -1;
      if (actual < 0 && dudas.length) actual = dudas.length - 1;
      cifras.textContent = `${n(r.palabras)} ${r.palabras === 1 ? 'palabra revisada' : 'palabras revisadas'} · ${dudas.length ? `${n(dudas.length)} ${dudas.length === 1 ? 'duda' : 'dudas'} (${n(r.distintas)} ${r.distintas === 1 ? 'palabra distinta' : 'palabras distintas'})` : 'sin dudas'}${prefs.confusiones ? ` · ${n(avisos.length)} ${avisos.length === 1 ? 'aviso' : 'avisos'} de confusión` : ''}.`;
      sinDudas.hidden = dudas.length > 0;
      pintarCapa(); pintarLista(); mostrar();
    }
    const programar = () => { clearTimeout(temporizador); temporizador = setTimeout(() => revisarYa(), 450); };
    area.addEventListener('input', () => { nombre = nombre && area.value ? nombre : ''; ajustarAlto(); pintarCapa(); programar(); });
    // Tocar una palabra marcada la abre en el panel.
    const alTocar = () => { const p = area.selectionStart; const k = dudas.findIndex((d) => p >= d.i && p <= d.i + d.w.length); if (k >= 0 && k !== actual) ir(k); };
    area.addEventListener('click', alTocar); area.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) alTocar(); });

    // ---------- Lista de dudas y avisos ----------
    const resumenLista = h('summary', {}, 'Lista de dudas');
    const listaDudas = h('ul.lista-dudas', { id: 'lista-dudas' });
    const listaAvisos = h('ul.lista-dudas', { id: 'lista-avisos' });
    function pintarLista() {
      const grupos = new Map();
      dudas.forEach((d, k) => { const c = d.w.toLowerCase(); if (!grupos.has(c)) grupos.set(c, { w: d.w, k, veces: 0 }); grupos.get(c).veces++; });
      resumenLista.textContent = `Lista de dudas (${n(grupos.size)})`;
      listaDudas.replaceChildren(...[...grupos.values()].map((g) => h('li', {}, h('button.enlace.enlace-boton', { type: 'button', on: { click: () => ir(g.k) } }, g.w), h('span.suave.pequeno', {}, g.veces > 1 ? ` ×${g.veces}` : ''))));
      listaAvisos.replaceChildren(...avisos.map((a) => h('li', {}, h('b', {}, a.w), h('span.suave.pequeno', {}, ` — ${a.nota}`))));
      bloqueAvisos.hidden = !prefs.confusiones || !avisos.length;
    }
    const bloqueAvisos = h('div.pila', { hidden: true }, h('h2.titulo-seccion', {}, 'Avisos de confusión'), h('p.suave.pequeno', {}, 'Las dos formas existen: revisa que sea la que quieres.'), listaAvisos);
    const chkConf = h('input', { id: 'avisos-confusion', type: 'checkbox', checked: prefs.confusiones, on: { change: () => { prefs.confusiones = chkConf.checked; guardarPrefs(); revisarYa(); } } });

    // ---------- Diccionario personal ----------
    const listaDic = h('ul.lista-dudas', { id: 'lista-diccionario' });
    const resumenDic = h('summary', {}, 'Tu diccionario');
    function pintarDiccionario() {
      const d = ajustes()?.diccionario || [];
      resumenDic.textContent = `Tu diccionario (${n(d.length)} ${d.length === 1 ? 'palabra' : 'palabras'})`;
      listaDic.replaceChildren(...(d.length ? [...d].sort((a, b) => a.localeCompare(b, 'es')).map((w) => h('li', {}, w,
        h('button.pildora.pildora-sec.icono-solo', { type: 'button', 'aria-label': `Quitar «${w}» del diccionario`, on: { click: async () => {
          await guardarAjustes({ diccionario: (ajustes()?.diccionario || []).filter((x) => x !== w) }); if (llamar && listo) await llamar('quitar', { w }); pintarDiccionario(); revisarYa();
        } } }, '✕'))) : [h('li.suave.pequeno', {}, 'Vacío. Añade nombres, términos de tu carrera o palabras que el corrector no conoce.')]));
    }
    const bExportar = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => descargarBlob(new Blob([escribirDiccionario(ajustes()?.diccionario || [])], { type: 'text/plain' }), 'Diccionario personal.txt') } }, 'Exportar');
    const bImportar = h('button.pildora.pildora-sec', { type: 'button', id: 'b-importar-dic', on: { click: async () => {
      const [f] = await elegirArchivos({ accept: '.txt,text/plain' }); if (!f) return;
      const nuevas = leerDiccionario(await f.text());
      const dic = [...new Set([...(ajustes()?.diccionario || []), ...nuevas])];
      await guardarAjustes({ diccionario: dic });
      if (llamar && listo) for (const w of nuevas) await llamar('añadir', { w });
      pintarDiccionario(); avisar(`${n(nuevas.length)} ${nuevas.length === 1 ? 'palabra importada' : 'palabras importadas'}.`); revisarYa();
    } } }, 'Importar');

    // ---------- Abrir y guardar ----------
    async function abrir(f, nom) {
      const tipo = tipoDeArchivo(nom, f.type || '');
      if (!tipo) { avisar(`«${nom}» no es un texto que se pueda leer aquí. Usa .txt, .md, .docx o .pdf.`); return; }
      avisar(`Leyendo «${nom}»…`);
      try {
        let texto, extra = [];
        if (tipo === 'pdf') {
          const bytes = new Uint8Array(await f.arrayBuffer()); let password;
          for (;;) {
            try { const r = await textoDePdf(bytes, { password }); texto = r.texto; if (r.sinTexto) extra.push('Este PDF no tiene texto (parece escaneado).'); break; }
            catch (e) {
              if (e.code !== 'PDF_CONTRASENA') throw e;
              const pw = await pedirTexto(password ? 'Contraseña incorrecta' : 'Este PDF tiene contraseña', { tipo: 'password', etiqueta: `Contraseña de «${nom}»`, autocomplete: 'off', mensajeVacio: 'Escribe la contraseña.' }, { aceptar: 'Abrir' });
              if (pw == null) { avisar(`Sin la contraseña no se puede leer «${nom}».`); return; }
              password = pw;
            }
          }
        } else ({ texto, avisos: extra } = await extraerTexto(f, nom));
        area.value = texto; nombre = nom; ajustarAlto(); ignoradas = new Set();
        await revisarYa({ desde: 0 });
        avisar([`Texto de «${nom}».`, ...extra.filter((x) => !/notas al pie/.test(x))].join(' '));
      } catch (e) { avisar(`No se pudo leer «${nom}»: ${e.message}`); }
    }
    const base = () => (nombre ? nombre.replace(/\.[^.]+$/, '') : 'Texto');
    const archivoTexto = () => new Blob([area.value], { type: 'text/plain' });
    const acciones = h('div.acciones-fila', {},
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-abrir-corrector', on: { click: async () => { const [f] = await elegirArchivos({ accept: TIPOS_TEXTO }); if (f) abrir(f, f.name); } } }, 'Abrir un archivo'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
        const r = await elegirDeProyecto({ titulo: 'Elige un texto', filtro: (x) => !!tipoDeArchivo(x.nombre, x.mime || '') });
        if (r === null) { avisar('No hay textos (.txt, .md, .docx o .pdf) en tus proyectos todavía.'); return; }
        if (r.length) abrir(r[0].blob, r[0].nombre);
      } } }, 'De un proyecto'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { area.value = ''; nombre = ''; ignoradas = new Set(); ajustarAlto(); revisarYa(); area.focus(); } } }, 'Borrar'));
    const salida = h('div.acciones-fila', {},
      h('button.pildora.pildora-prim', { type: 'button', id: 'b-copiar-corrector', on: { click: async () => { try { await navigator.clipboard.writeText(area.value); avisar('Texto copiado.'); } catch { area.select(); avisar('Selecciona y copia el texto.'); } } } }, 'Copiar el texto'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: () => descargarBlob(archivoTexto(), `${base()} (corregido).txt`) } }, 'Descargar .txt'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-guardar-corrector', on: { click: async () => { const m = await guardarEnProyectoUI([archivoTexto()], [`${base()} (corregido).txt`], { origen: 'corrector', tipo: 'nota' }); if (m) avisar(m); } } }, 'Guardar en un proyecto'));

    limpiar.push(zonaSoltar(zona, { accept: TIPOS_TEXTO, alSoltar: ([f]) => abrir(f, f.name), alRechazar: () => avisar('Eso no es un texto que se pueda leer aquí.') }));
    // Si cambia el ancho (girar el teléfono), cambia el alto del texto; solo el ancho, para no entrar en bucle.
    let ancho = 0; const r0 = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== ancho) { ancho = w; requestAnimationFrame(ajustarAlto); } });
    r0.observe(editor); limpiar.push(() => r0.disconnect());

    zona.append(
      h('h1.par', {}, 'Corrector. ', h('span.suave', {}, 'Ortografía, sin enviar tu texto a ningún sitio.')),
      h('p.aviso-corrector', { id: 'aviso-gramatica' }, h('b', {}, 'Revisa la ortografía, no la gramática. '), '«Va a haber» y «a ver», o «hecho» y «echo», pasan como correctas porque las dos formas existen.'),
      h('div.campo.campo-texto', {}, h('label', { for: 'texto-corrector' }, 'Tu texto'), editor,
        h('span.suave.pequeno', { id: 'nota-corrector' }, 'También puedes abrir un .txt, .md, .docx o .pdf, o soltarlo aquí. Las palabras dudosas se subrayan; toca una para corregirla.')),
      acciones, cifras, sinDudas, panel,
      h('details.plegable', {}, resumenLista, listaDudas),
      h('label.opcion-check', { for: 'avisos-confusion' }, chkConf, h('span', {}, 'Avisar de confusiones frecuentes', h('span.suave.pequeno.bloque', {}, 'haber/a ver, hecho/echo, hay/ahí/ay, porque/por qué… Desactivado de serie: puede marcar palabras bien usadas.'))),
      bloqueAvisos,
      h('h2.titulo-seccion', {}, 'Tu texto corregido'), salida,
      h('details.plegable', {}, resumenDic, h('div.pila', {}, listaDic, h('div.acciones-fila', {}, bExportar, bImportar),
        h('p.suave.pequeno', {}, 'Se guarda en este navegador con tus ajustes y viaja en las copias de seguridad.'))),
      h('div.estado-fijo', {}, estado));
    ajustarAlto(); pintarDiccionario();
    arrancar().catch(() => {}); // carga el diccionario mientras se escribe
  },
};
