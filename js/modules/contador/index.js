// «Contador de palabras» (CONTEXT §9.8, INSTRUCTIONS 3.2). Motor: engines/text (análisis en un worker, así 100.000
// palabras no congelan la pantalla). El texto no sale del teléfono ni se guarda, salvo que el usuario guarde el informe.
import { h } from '../../core/dom.js';
import { pedirTexto } from '../../core/dialogo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos, zonaSoltar } from '../../core/files.js';
import { elegirDeProyecto, guardarEnProyectoUI } from '../../core/elegir-proyecto.js';
import { runOnce } from '../../core/workers.js';
import { ajustes } from '../../core/ajustes.js';
import { TIPOS_TEXTO, tipoDeArchivo, extraerTexto } from '../../engines/text/extraer.js';
import { palabrasPorPagina, minutos, ANCHO_FUENTE } from '../../engines/text/analisis.js';
import { textoDePdf } from '../../engines/pdf/texto.js';

const WORKER = new URL('../../engines/text/analizar-worker.js', import.meta.url).href;
const CLAVE = 'mi-uni:contador';
// Mismo formato que el resto de la app: coma decimal y punto de miles («1.776», «79,6»).
const NUM = new Intl.NumberFormat('es', { maximumFractionDigits: 1, useGrouping: 'always' });
const NUM2 = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n = (x) => NUM.format(x);
const plural = (x, uno, varios) => `${n(x)} ${x === 1 ? uno : varios}`;
let ctrl = null, temporizador = 0, limpiar = [];

/** Preferencias del Contador (no son datos personales): papel, fuente, interlineado, velocidades, límite. */
function leerPrefs() {
  const f = ajustes()?.formato || {};
  const def = { fuente: ANCHO_FUENTE[f.fuente] ? f.fuente : 'Times New Roman', tamano: f.tamanoPt || 12, interlineado: 2, margenCm: f.margenCm || 2.54, papel: f.papel || 'carta', lectura: 230, oral: 140, largaDesde: 40, limite: '' };
  try { return { ...def, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return def; }
}
const guardarPrefs = (p) => { try { localStorage.setItem(CLAVE, JSON.stringify(p)); } catch { /* modo privado: solo en memoria */ } };

/** «3 min 20 s», «1 h 5 min», «menos de 1 min». */
function duracion(min) {
  if (min < 1) return min * 60 < 1 ? '0 s' : `${Math.round(min * 60)} s`;
  const h = Math.floor(min / 60), m = Math.floor(min % 60), s = Math.round((min * 60) % 60);
  if (h) return `${h} h ${m} min`;
  return s && m < 10 ? `${m} min ${s} s` : `${Math.round(min)} min`;
}

const cifra = (id, etiqueta) => h('div.cifra-caja', {}, h('span.cifra-valor', { id }, '0'), h('span.suave.pequeno', {}, etiqueta));
const campoNum = (id, etiqueta, attrs) => h('label.campo', { for: id }, h('span', {}, etiqueta), h('input', { id, type: 'number', inputmode: 'decimal', ...attrs }));
const campoSel = (id, etiqueta, opciones) => h('label.campo', { for: id }, h('span', {}, etiqueta), h('select', { id }, ...opciones.map(([v, t]) => h('option', { value: v }, t))));

export default {
  desmontar() {
    ctrl?.abort(); ctrl = null; clearTimeout(temporizador);
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = [];
  },

  async montar(zona) {
    const prefs = leerPrefs();
    let ultimo = null; // último análisis
    let origen = null; // nombre del archivo del que salió el texto, si hay
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    // ---------- Entrada ----------
    const area = h('textarea', { id: 'texto', rows: '9', spellcheck: 'false', placeholder: 'Pega o escribe aquí tu texto…', 'aria-describedby': 'texto-nota' });
    const bAbrir = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => { const [f] = await elegirArchivos({ accept: TIPOS_TEXTO }); if (f) abrir(f, f.name); } } }, 'Abrir un archivo');
    const bProyecto = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
      const r = await elegirDeProyecto({ titulo: 'Elige un texto', filtro: (x) => !!tipoDeArchivo(x.nombre, x.mime || '') });
      if (r === null) { avisar('No hay textos (.txt, .md, .docx o .pdf) en tus proyectos todavía.'); return; }
      if (r.length) abrir(r[0].blob, r[0].nombre);
    } } }, 'De un proyecto');
    const bBorrar = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { area.value = ''; origen = null; area.focus(); programar(0); } } }, 'Borrar');
    const entrada = h('div.pila', {},
      h('label.campo.campo-texto', { for: 'texto' }, h('span', {}, 'Tu texto'), area,
        h('span.suave.pequeno', { id: 'texto-nota' }, 'También puedes abrir un .txt, .md, .docx o .pdf, o soltarlo aquí. El texto no sale de este teléfono.')),
      h('div.acciones-fila', {}, bAbrir, bProyecto, bBorrar));

    async function abrir(f, nombre) {
      if (ctrl) ctrl.abort();
      const tipo = tipoDeArchivo(nombre, f.type || '');
      if (!tipo) { avisar(`«${nombre}» no es un texto que se pueda leer aquí. Usa .txt, .md, .docx o .pdf.`); return; }
      avisar(`Leyendo «${nombre}»…`); const t0 = performance.now();
      try {
        let texto, avisos = [];
        if (tipo === 'pdf') {
          const bytes = new Uint8Array(await f.arrayBuffer()); let password;
          for (;;) {
            try { const r = await textoDePdf(bytes, { password, alAvanzar: (p) => avisar(`Leyendo «${nombre}»: página ${p.pagina} de ${p.total}…`) }); texto = r.texto; if (r.sinTexto) avisos.push('Este PDF no tiene texto (parece escaneado): no hay nada que contar.'); break; }
            catch (e) {
              if (e.code !== 'PDF_CONTRASENA') throw e;
              const pw = await pedirTexto(password ? 'Contraseña incorrecta' : 'Este PDF tiene contraseña', { tipo: 'password', etiqueta: `Contraseña de «${nombre}»`, autocomplete: 'off', mensajeVacio: 'Escribe la contraseña.' }, { aceptar: 'Abrir' });
              if (pw == null) { avisar(`Sin la contraseña no se puede leer «${nombre}».`); return; }
              password = pw;
            }
          }
          avisos.push('En un PDF, los saltos de párrafo se adivinan por la posición del texto: el número de párrafos es aproximado.');
        } else ({ texto, avisos } = await extraerTexto(f, nombre));
        area.value = texto; origen = nombre;
        programar(0);
        avisar([`Texto de «${nombre}».`, ...avisos].join(' '));
        diag('contador:abrir', { modulo: 'contador', exito: true, duracionMs: performance.now() - t0, entrada: f.size });
      } catch (e) {
        avisar(`No se pudo leer «${nombre}»: ${e.message}`);
        diag('contador:abrir', { modulo: 'contador', exito: false, codigo: codigoDeError(e) });
      }
    }

    // ---------- Resultados ----------
    const cifras = h('div.cifras', {}, cifra('c-palabras', 'palabras'), cifra('c-caracteres', 'caracteres'), cifra('c-sin-espacios', 'sin espacios'),
      cifra('c-oraciones', 'oraciones'), cifra('c-parrafos', 'párrafos'), cifra('c-paginas', 'páginas aprox.'));
    const inLimite = h('input', { id: 'limite', type: 'number', min: '1', step: '1', inputmode: 'numeric', placeholder: 'Por ejemplo, 1500', value: prefs.limite });
    const msgLimite = h('p.limite-msg', { id: 'msg-limite', 'aria-live': 'polite', hidden: true });
    const tiempos = h('dl.datos', { id: 'tiempos' });
    const legib = h('div.pila', { id: 'legibilidad' });
    const listas = h('div.pila', { id: 'listas' });
    const resultados = h('div.pila', { hidden: true, id: 'resultados' },
      cifras,
      h('label.campo', { for: 'limite' }, h('span', {}, 'Límite de palabras (opcional)'), inLimite), msgLimite,
      h('h2.titulo-seccion', {}, 'Tiempo'), tiempos,
      h('h2.titulo-seccion', {}, 'Legibilidad'), legib,
      listas);

    // ---------- Ajustes de página y velocidades ----------
    const ajustesForm = h('details.plegable', {}, h('summary', {}, 'Ajustes de páginas y tiempos'),
      h('div.grupo', {},
        campoSel('a-fuente', 'Fuente', Object.keys(ANCHO_FUENTE).map((f) => [f, f])),
        campoNum('a-tamano', 'Tamaño (pt)', { min: '8', max: '20', step: '0.5' }),
        campoSel('a-interlineado', 'Interlineado', [['1', 'Sencillo'], ['1.15', '1,15'], ['1.5', '1,5'], ['2', 'Doble (APA)']]),
        campoNum('a-margen', 'Márgenes (cm)', { min: '0.5', max: '5', step: '0.1' }),
        campoSel('a-papel', 'Papel', [['carta', 'Carta'], ['a4', 'A4']]),
        campoNum('a-lectura', 'Lectura (palabras por minuto)', { min: '50', max: '600', step: '10' }),
        campoNum('a-oral', 'Exposición oral (palabras por minuto)', { min: '50', max: '300', step: '5' }),
        campoNum('a-larga', 'Oración larga desde (palabras)', { min: '15', max: '120', step: '1' })),
      h('p.suave.pequeno', {}, 'Las páginas y los tiempos son aproximados: dependen del formato real y de quien lee.'));
    const ENLACE = { 'a-fuente': 'fuente', 'a-tamano': 'tamano', 'a-interlineado': 'interlineado', 'a-margen': 'margenCm', 'a-papel': 'papel', 'a-lectura': 'lectura', 'a-oral': 'oral', 'a-larga': 'largaDesde' };
    for (const [id, k] of Object.entries(ENLACE)) ajustesForm.querySelector(`#${id}`).value = String(prefs[k]);
    ajustesForm.addEventListener('change', (e) => {
      const k = ENLACE[e.target.id]; if (!k) return;
      const v = ['fuente', 'papel'].includes(k) ? e.target.value : Number(e.target.value);
      if (typeof v === 'number' && !(v > 0)) return;
      prefs[k] = v; guardarPrefs(prefs);
      if (k === 'largaDesde') programar(0); else pintar();
    });
    inLimite.addEventListener('input', () => { prefs.limite = inLimite.value; guardarPrefs(prefs); pintar(); });

    // ---------- Guardar informe ----------
    const bGuardar = h('button.pildora.pildora-sec.ancho', { type: 'button', on: { click: async () => {
      if (!ultimo) return;
      const base = (origen || 'Texto').replace(/\.[^.]+$/, '').slice(0, 80);
      const msg = await guardarEnProyectoUI([new Blob([informe()], { type: 'text/markdown' })], [`${base} - conteo.md`], { origen: 'contador', tipo: 'nota' });
      if (msg) avisar(msg);
    } } }, 'Guardar el informe en un proyecto');
    const bCopiar = h('button.pildora.pildora-sec.ancho', { type: 'button', on: { click: async () => {
      if (!ultimo) return;
      try { await navigator.clipboard.writeText(informe()); avisar('Informe copiado.'); } catch { avisar('Este navegador no dejó copiar. Usa «Guardar el informe».'); }
    } } }, 'Copiar el informe');
    const salida = h('div.pila', { hidden: true }, bCopiar, bGuardar);

    // ---------- Análisis ----------
    function programar(ms = 300) {
      clearTimeout(temporizador);
      temporizador = setTimeout(analizarAhora, ms);
    }
    async function analizarAhora() {
      ctrl?.abort();
      const texto = area.value;
      if (!texto.trim()) { ultimo = null; resultados.hidden = true; salida.hidden = true; return; }
      ctrl = new AbortController(); const yo = ctrl;
      const largo = texto.length > 200000;
      if (largo) avisar('Analizando…');
      try {
        const r = await runOnce(WORKER, { texto, opciones: { largaDesde: prefs.largaDesde } }, { signal: yo.signal, name: 'contador' });
        if (yo !== ctrl) return;
        ultimo = r; pintar();
        if (largo) avisar('');
        diag('contador:analizar', { modulo: 'contador', exito: true, duracionMs: r.ms, palabras: r.conteos.palabras });
      } catch (e) {
        if (e.name !== 'AbortError') { avisar(`No se pudo analizar: ${e.message}`); diag('contador:analizar', { modulo: 'contador', exito: false, codigo: codigoDeError(e) }); }
      } finally { if (yo === ctrl) ctrl = null; }
    }

    function pintar() {
      const r = ultimo; if (!r) return;
      const c = r.conteos;
      const ppp = palabrasPorPagina(prefs);
      const paginas = c.palabras / ppp;
      const fija = (id, v) => { zona.querySelector(`#${id}`).textContent = v; };
      fija('c-palabras', n(c.palabras)); fija('c-caracteres', n(c.caracteres)); fija('c-sin-espacios', n(c.caracteresSinEspacios));
      fija('c-oraciones', n(c.oraciones)); fija('c-parrafos', n(c.parrafos)); fija('c-paginas', paginas < 0.1 && c.palabras ? `< ${n(0.1)}` : n(Math.round(paginas * 10) / 10));
      // Límite
      const lim = Math.trunc(Number(inLimite.value));
      msgLimite.hidden = !(lim > 0);
      if (lim > 0) {
        const resta = lim - c.palabras;
        msgLimite.textContent = resta >= 0 ? `Dentro del límite: te ${resta === 1 ? 'queda' : 'quedan'} ${plural(resta, 'palabra', 'palabras')}.` : `Te pasas del límite por ${plural(-resta, 'palabra', 'palabras')}.`;
        msgLimite.classList.toggle('limite-pasado', resta < 0);
      }
      tiempos.replaceChildren(
        h('dt', {}, 'Lectura en silencio'), h('dd', {}, `${duracion(minutos(c.palabras, prefs.lectura))} (a ${n(prefs.lectura)} palabras por minuto)`),
        h('dt', {}, 'Exposición oral'), h('dd', {}, `${duracion(minutos(c.palabras, prefs.oral))} (a ${n(prefs.oral)} palabras por minuto)`),
        h('dt', {}, 'Páginas'), h('dd', {}, `unas ${n(ppp)} palabras por página (${prefs.fuente} ${n(prefs.tamano)}, interlineado ${n(prefs.interlineado)}, márgenes de ${n(prefs.margenCm)} cm, ${prefs.papel === 'a4' ? 'A4' : 'Carta'})`));
      // Legibilidad
      const l = r.legibilidad;
      if (!l || c.oraciones < 3 || r.conteos.palabrasAnalisis < 100) {
        legib.replaceChildren(h('p.suave', {}, 'Escribe al menos 100 palabras y 3 oraciones para calcular la legibilidad.'));
      } else {
        const v = Math.max(0, Math.min(100, l.inflesz));
        legib.replaceChildren(
          h('div.tarjeta-dato', {}, h('span.cifra-valor', { id: 'c-inflesz' }, n(v)), h('span', {}, h('strong', {}, l.grado.nombre), ` · como ${l.grado.ejemplo}`)),
          h('dl.datos', {},
            h('dt', {}, 'Índice Flesch-Szigriszt (INFLESZ)'), h('dd', {}, `${n(l.inflesz)} de 100`),
            h('dt', {}, 'Índice Fernández-Huerta'), h('dd', {}, `${n(l.huerta)} de 100`),
            h('dt', {}, 'Sílabas por palabra'), h('dd', {}, NUM2.format(l.silabasPorPalabra)),
            h('dt', {}, 'Palabras por oración'), h('dd', {}, n(l.palabrasPorOracion))),
          h('p.suave.pequeno', {}, 'Cuanto más alto, más fácil de leer. Es una medida orientativa: cuenta el largo de palabras y oraciones, no si el texto está bien escrito.'));
      }
      // Listas
      const seccion = (titulo, id, items, vacio) => [h('h2.titulo-seccion', {}, titulo), items.length ? h('ol.lista-conteo', { id }, ...items) : h('p.suave', { id }, vacio)];
      listas.replaceChildren(
        ...seccion('Palabras más usadas', 'frecuentes', r.frecuentes.slice(0, 10).map((f) => h('li', {}, h('span', {}, f.palabra), h('span.suave', {}, plural(f.veces, 'vez', 'veces')))), 'Sin palabras repetidas todavía.'),
        ...seccion('Repetidas muy cerca', 'repeticiones', r.repeticiones.slice(0, 10).map((f) => h('li', {}, h('span', {}, f.palabra), h('span.suave', {}, plural(f.veces, 'vez', 'veces')))), 'Ninguna palabra se repite a menos de 30 palabras de distancia.'),
        ...seccion(`Oraciones de ${n(prefs.largaDesde)} palabras o más`, 'largas', r.largas.slice(0, 10).map((o) => h('li', {}, h('span', {}, `${o.inicio}${o.inicio.length >= 90 ? '…' : ''}`), h('span.suave', {}, `${n(o.palabras)} palabras`))), 'Ninguna.'),
        ...seccion('Muletillas', 'muletillas', r.muletillas.map((m) => h('li', {}, h('span', {}, `«${m.expresion}»`), h('span.suave', {}, plural(m.veces, 'vez', 'veces')))), 'No se encontraron muletillas frecuentes.'));
      resultados.hidden = false; salida.hidden = false;
    }

    /** Informe en Markdown (lo que se copia o se guarda como nota). */
    function informe() {
      const r = ultimo, c = r.conteos, l = r.legibilidad, ppp = palabrasPorPagina(prefs);
      const fecha = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short', timeZone: ajustes()?.region?.zonaHoraria || 'America/Santo_Domingo' }).format(new Date());
      const L = [`# Conteo${origen ? ` de «${origen}»` : ''}`, '', `${fecha}`, '',
        `- Palabras: ${n(c.palabras)}`, `- Caracteres: ${n(c.caracteres)} (sin espacios: ${n(c.caracteresSinEspacios)})`, `- Oraciones: ${n(c.oraciones)}`, `- Párrafos: ${n(c.parrafos)}`,
        `- Páginas aprox.: ${n(Math.round((c.palabras / ppp) * 10) / 10)} (${prefs.fuente} ${n(prefs.tamano)}, interlineado ${n(prefs.interlineado)})`,
        `- Lectura: ${duracion(minutos(c.palabras, prefs.lectura))} · Exposición oral: ${duracion(minutos(c.palabras, prefs.oral))}`];
      if (l && c.oraciones >= 3 && c.palabrasAnalisis >= 100) L.push(`- Legibilidad INFLESZ: ${n(l.inflesz)} (${l.grado.nombre}) · Fernández-Huerta: ${n(l.huerta)}`);
      const lim = Math.trunc(Number(inLimite.value)); if (lim > 0) L.push(`- Límite: ${n(lim)} palabras (${c.palabras <= lim ? 'dentro' : `se pasa por ${n(c.palabras - lim)}`})`);
      if (r.frecuentes.length) L.push('', '## Palabras más usadas', ...r.frecuentes.slice(0, 10).map((f) => `- ${f.palabra}: ${n(f.veces)}`));
      if (r.muletillas.length) L.push('', '## Muletillas', ...r.muletillas.map((m) => `- «${m.expresion}»: ${n(m.veces)}`));
      if (r.totalLargas) L.push('', `## Oraciones de ${n(prefs.largaDesde)} palabras o más: ${n(r.totalLargas)}`);
      return L.join('\n') + '\n';
    }

    area.addEventListener('input', () => { origen = origen && area.value ? origen : null; programar(); });
    limpiar.push(zonaSoltar(zona, { accept: TIPOS_TEXTO, alSoltar: ([f]) => abrir(f, f.name), alRechazar: () => avisar('Eso no es un texto que se pueda leer aquí.') }));
    zona.append(
      h('h1.par', {}, 'Contador de palabras. ', h('span.suave', {}, 'Cuenta y analiza tu texto sin enviarlo a ningún sitio.')),
      entrada, resultados, ajustesForm, salida,
      h('div.estado-fijo', {}, estado));
  },
};
