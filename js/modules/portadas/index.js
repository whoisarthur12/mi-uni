// «Portadas» (CONTEXT §9.5, INSTRUCTIONS 3.3). Motor: engines/portada (maqueta y .docx) y engines/pdf/portada.js.
// Los campos se llenan solos con el perfil y el curso elegido; lo que el usuario escribe a mano se respeta.
// Todo se queda en el teléfono: lo último usado y las plantillas propias se guardan en IndexedDB (clave «portadas»).
import { h } from '../../core/dom.js';
import { pedirTexto, confirmar } from '../../core/dialogo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos } from '../../core/files.js';
import { ventanaResultado } from '../../core/resultado.js';
import { ajustes, alCambiarAjustes } from '../../core/ajustes.js';
import { FUENTES } from '../../core/ajustes-modelo.js';
import { leer, escribir } from '../../core/db.js';
import { PLANTILLAS, CAMPOS, INTERLINEADOS } from '../../engines/portada/modelo.js';
import { docxDePortada } from '../../engines/portada/docx.js';
import { crearPortadaPdf, tipoImagen } from '../../engines/pdf/portada.js';
import { pintarPagina } from '../../engines/pdf/motores.js';

const CLAVE = 'portadas';
const MAX_LOGO = 5e6;
const MAX_PROPIAS = 20;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let limpiar = [], temporizador = 0;

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: ajustes()?.region?.zonaHoraria || 'America/Santo_Domingo' }).format(new Date());
/** «Portada - <título>.pdf», con el título recortado en una palabra entera (≤ 60 letras) y sin caracteres prohibidos. */
function nombreArchivo(titulo, ext) {
  let t = (titulo || 'sin título').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length > 60) { const corte = t.slice(0, 61).lastIndexOf(' '); t = t.slice(0, corte > 20 ? corte : 60).replace(/[\s.,;:–—-]+$/, ''); }
  return `Portada - ${t}.${ext}`;
}
const idNuevo = () => `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

async function leerGuardado() { try { return (await leer('ajustes', CLAVE)) || {}; } catch { return {}; } }
async function escribirGuardado(v) { try { await escribir('ajustes', CLAVE, v); return true; } catch { return false; } }

export default {
  desmontar() {
    clearTimeout(temporizador);
    for (const f of limpiar) { try { f(); } catch { /* nada */ } }
    limpiar = [];
  },

  async montar(zona) {
    const guardado = await leerGuardado();
    const u = guardado.ultimo || {};
    let propias = Array.isArray(guardado.propias) ? guardado.propias : [];
    const fmtDef = () => { const f = ajustes()?.formato || {}; return { papel: f.papel || 'carta', margenCm: f.margenCm || 2.54, fuente: f.fuente || 'Times New Roman', tamanoPt: f.tamanoPt || 12, interlineado: 2, alinear: 'centro' }; };
    const st = {
      eleccion: u.eleccion || 'apa', // id de plantilla incluida o «propia:<id>»
      formato: { ...fmtDef(), ...(u.formato || {}) },
      logo: u.logo || null, // { bytes, tipo, nombre }
      cursoId: u.cursoId || '',
      propios: u.propios && typeof u.propios === 'object' ? u.propios : {}, // campos escritos a mano: id → valor
    };
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    const base = () => (st.eleccion.startsWith('propia:') ? propias.find((p) => `propia:${p.id}` === st.eleccion)?.base : st.eleccion) || 'apa';
    const guardar = () => escribirGuardado({ ultimo: { eleccion: st.eleccion, formato: st.formato, logo: st.logo, cursoId: st.cursoId, propios: st.propios }, propias });

    // ---------- Plantilla ----------
    const selPlantilla = h('select', { id: 'plantilla', on: { change: () => elegirPlantilla(selPlantilla.value) } });
    const bBorrarPropia = h('button.pildora.pildora-sec', { type: 'button', hidden: true, on: { click: borrarPropia } }, 'Borrar esta plantilla');
    const nombreLogo = h('span.suave.pequeno', { id: 'logo-nombre' });
    const bLogo = h('button.pildora.pildora-sec', { type: 'button', on: { click: elegirLogo } }, 'Elegir el logo (PNG o JPG)');
    const bQuitarLogo = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { st.logo = null; pintarLogo(); cambio(); } } }, 'Quitar el logo');
    const cajaLogo = h('div.pila', { id: 'caja-logo', hidden: true }, h('div.acciones-fila', {}, bLogo, bQuitarLogo), nombreLogo);
    function pintarPlantillas() {
      selPlantilla.replaceChildren(
        h('optgroup', { label: 'Incluidas' }, ...PLANTILLAS.map((p) => h('option', { value: p.id }, p.nombre))),
        propias.length ? h('optgroup', { label: 'Tus plantillas' }, ...propias.map((p) => h('option', { value: `propia:${p.id}` }, p.nombre))) : '');
      if (![...selPlantilla.options].some((o) => o.value === st.eleccion)) st.eleccion = 'apa';
      selPlantilla.value = st.eleccion;
      bBorrarPropia.hidden = !st.eleccion.startsWith('propia:');
      cajaLogo.hidden = !PLANTILLAS.find((p) => p.id === base())?.logo;
    }
    function pintarLogo() { nombreLogo.textContent = st.logo ? `Logo: ${st.logo.nombre}` : 'Todavía no has elegido el logo.'; bQuitarLogo.hidden = !st.logo; }
    function elegirPlantilla(v) {
      st.eleccion = v;
      const propia = propias.find((p) => `propia:${p.id}` === v);
      if (propia) { st.formato = { ...fmtDef(), ...propia.formato }; if (propia.logo) st.logo = propia.logo; }
      else st.formato.interlineado = PLANTILLAS.find((p) => p.id === v)?.interlineado || 1.5;
      pintarPlantillas(); pintarFormato(); cambio();
    }
    async function elegirLogo() {
      const [f] = await elegirArchivos({ accept: 'image/png,image/jpeg,.png,.jpg,.jpeg' });
      if (!f) return;
      if (f.size > MAX_LOGO) { avisar('El logo pesa más de 5 MB; usa una imagen más pequeña.'); return; }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const tipo = tipoImagen(bytes);
      if (!tipo) { avisar('El logo tiene que ser una imagen PNG o JPG.'); return; }
      st.logo = { bytes, tipo, nombre: f.name.slice(0, 80) }; pintarLogo(); avisar(''); cambio();
    }
    async function borrarPropia() {
      const p = propias.find((x) => `propia:${x.id}` === st.eleccion); if (!p) return;
      if (!(await confirmar('¿Borrar la plantilla?', `Se borra «${p.nombre}» de este teléfono. Las portadas que ya creaste no cambian.`, { aceptar: 'Borrar', peligro: true }))) return;
      propias = propias.filter((x) => x !== p); st.eleccion = p.base; pintarPlantillas(); guardar(); avisar(`Plantilla «${p.nombre}» borrada.`); cambio();
    }
    async function guardarPropia() {
      if (propias.length >= MAX_PROPIAS) { avisar(`Ya tienes ${MAX_PROPIAS} plantillas propias; borra alguna primero.`); return; }
      const nombre = await pedirTexto('Guardar como plantilla propia', { etiqueta: 'Nombre de la plantilla', max: 60 }, { aceptar: 'Guardar', texto: 'Por ejemplo: «Portada de mi universidad». Guarda el diseño, la letra, los márgenes y el logo; no los datos del trabajo.' });
      if (!nombre) return;
      const p = { id: idNuevo(), nombre: nombre.trim().slice(0, 60), base: base(), formato: { ...st.formato }, logo: PLANTILLAS.find((x) => x.id === base())?.logo ? st.logo : null };
      propias = [...propias, p]; st.eleccion = `propia:${p.id}`; pintarPlantillas();
      avisar((await guardar()) ? `Plantilla «${p.nombre}» guardada en este teléfono.` : 'No se pudo guardar: este navegador no permite guardar datos (¿modo privado?).');
    }

    // ---------- Datos ----------
    const selCurso = h('select', { id: 'curso', on: { change: () => { st.cursoId = selCurso.value; rellenar(true); cambio(); } } });
    const notaPerfil = h('p.suave.pequeno', { id: 'nota-perfil' });
    const entradas = {};
    const campos = CAMPOS.map((c) => {
      const attrs = c.id === 'fecha' ? { type: 'date' } : { type: 'text', maxlength: c.id === 'titulo' ? '300' : '120', autocomplete: 'off' };
      const el = c.id === 'titulo' ? h('textarea', { id: `f-${c.id}`, rows: '2', maxlength: '300' }) : h('input', { id: `f-${c.id}`, ...attrs });
      el.addEventListener('input', () => { st.propios[c.id] = el.value; cambio(); });
      entradas[c.id] = el;
      return h('label.campo', { for: `f-${c.id}` }, h('span', {}, c.etiqueta), el);
    });
    const curso = () => (ajustes()?.cursos || []).find((x) => x.id === st.cursoId) || null;
    function automatico(c) {
      const p = ajustes()?.perfil || {};
      if (c.perfil) return p[c.perfil] || '';
      if (c.curso) return curso()?.[c.curso] || '';
      return c.id === 'fecha' ? hoy() : '';
    }
    /** Llena los campos que el usuario no escribió a mano. Al cambiar de curso, los del curso se reemplazan siempre. */
    function rellenar(cambioDeCurso = false) {
      for (const c of CAMPOS) {
        if (cambioDeCurso && c.curso) delete st.propios[c.id];
        entradas[c.id].value = c.id in st.propios ? st.propios[c.id] : automatico(c);
      }
      const p = ajustes()?.perfil || {};
      notaPerfil.replaceChildren(...(p.nombre || p.universidad ? ['Los campos vacíos no salen en la portada. Lo que escribas aquí no cambia tu perfil.']
        : ['Completa tu perfil en Ajustes y estos campos se llenarán solos. Los campos vacíos no salen en la portada. ', h('a.pildora.pildora-sec.enlace-perfil', { href: '#/ajustes/perfil' }, 'Completar mi perfil')]));
    }
    function pintarCursos() {
      const cs = (ajustes()?.cursos || []).filter((c) => !c.archivado || c.id === st.cursoId);
      selCurso.replaceChildren(h('option', { value: '' }, cs.length ? 'Ninguno' : 'No tienes materias en Ajustes'), ...cs.map((c) => h('option', { value: c.id }, c.codigo ? `${c.nombre} (${c.codigo})` : c.nombre)));
      if (!cs.some((c) => c.id === st.cursoId)) st.cursoId = '';
      selCurso.value = st.cursoId;
    }
    const datos = () => Object.fromEntries(CAMPOS.map((c) => [c.id, entradas[c.id].value]));

    // ---------- Formato ----------
    const opciones = (lista) => lista.map(([v, t]) => h('option', { value: String(v) }, t));
    const fm = {
      fuente: h('select', { id: 'a-fuente' }, ...opciones(FUENTES.map((f) => [f, f]))),
      tamanoPt: h('select', { id: 'a-tamano' }, ...opciones([10, 11, 12, 13, 14].map((n) => [n, `${n} pt`]))),
      interlineado: h('select', { id: 'a-interlineado' }, ...opciones(INTERLINEADOS.map((n) => [n, n === 1 ? 'Sencillo' : n === 2 ? 'Doble' : String(n).replace('.', ',')]))),
      alinear: h('select', { id: 'a-alinear' }, ...opciones([['centro', 'Centrado'], ['izquierda', 'A la izquierda']])),
      margenCm: h('input', { id: 'a-margen', type: 'number', inputmode: 'decimal', min: '1', max: '5', step: '0.01' }),
      papel: h('select', { id: 'a-papel' }, ...opciones([['carta', 'Carta'], ['a4', 'A4']])),
    };
    const etiquetas = { fuente: 'Letra', tamanoPt: 'Tamaño', interlineado: 'Interlineado', alinear: 'Alineación', margenCm: 'Márgenes (cm)', papel: 'Papel' };
    for (const [k, el] of Object.entries(fm)) el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => {
      const v = el.value; st.formato[k] = ['tamanoPt', 'interlineado', 'margenCm'].includes(k) ? Number(String(v).replace(',', '.')) : v; cambio();
    });
    function pintarFormato() { for (const [k, el] of Object.entries(fm)) el.value = String(st.formato[k]); }
    const formatoForm = h('details.plegable', {}, h('summary', {}, 'Letra, márgenes y papel'),
      h('div.pila', {}, ...Object.entries(fm).map(([k, el]) => h('label.campo', { for: el.id }, h('span', {}, etiquetas[k]), el)),
        h('p.suave.pequeno', {}, 'En el PDF, Arial y Calibri se ven con Helvetica, y Georgia con Times (son las letras que todo PDF trae). En el Word se usa la letra que elijas.')));

    // ---------- Vista previa y creación ----------
    const lienzo = h('canvas', { id: 'vista', role: 'img', 'aria-label': 'Vista previa de la portada' });
    const aviso = h('p.limite-msg.limite-pasado', { id: 'aviso-portada', hidden: true });
    const vista = h('figure.vista-portada', {}, lienzo, h('figcaption.suave.pequeno', {}, 'Vista previa. Se actualiza mientras escribes.'));
    const resultado = h('div', { id: 'resultado-portada', hidden: true });
    const bPdf = h('button.pildora.pildora-prim', { type: 'button', on: { click: () => crear('pdf') } }, 'Crear el PDF');
    const bDocx = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => crear('docx') } }, 'Crear el Word (.docx)');
    const bPropia = h('button.pildora.pildora-sec', { type: 'button', on: { click: guardarPropia } }, 'Guardar como plantilla propia');
    const config = () => ({ plantilla: base(), datos: datos(), formato: { ...st.formato }, logo: PLANTILLAS.find((p) => p.id === base())?.logo && st.logo ? st.logo : null });

    function cambio() { clearTimeout(temporizador); temporizador = setTimeout(previa, 350); guardar(); }
    let turno = 0;
    async function previa() {
      const yo = ++turno;
      try {
        const r = await crearPortadaPdf(config());
        if (yo !== turno) return;
        const vacia = !r.maqueta.elementos.length;
        aviso.hidden = !(r.maqueta.desborda || r.sustituidos || vacia);
        aviso.textContent = vacia ? 'Escribe al menos el título.' : r.maqueta.desborda ? 'No cabe en una página: acorta el título o baja el tamaño de la letra o el interlineado.' : `${r.sustituidos === 1 ? 'Una letra no se puede' : `${r.sustituidos} letras no se pueden`} poner en el PDF y sale como «?». En el Word sí se ve bien.`;
        await pintarPagina(r.bytes, 1, lienzo, Math.min(360, vista.clientWidth || 320));
        lienzo.dataset.listo = String(yo);
      } catch (e) { if (yo === turno) avisar(`No se pudo dibujar la vista previa: ${e.message}`); }
    }
    async function crear(tipo) {
      const t0 = performance.now(); const c = config();
      if (!c.datos.titulo.trim()) { avisar('Escribe el título del trabajo.'); entradas.titulo.focus(); return; }
      if (PLANTILLAS.find((p) => p.id === c.plantilla)?.logo && !c.logo) avisar('Esta plantilla lleva logo y no has elegido ninguno: sale sin logo.');
      try {
        const r = await crearPortadaPdf(c);
        const pdf = tipo === 'pdf';
        const blob = pdf ? new Blob([r.bytes], { type: 'application/pdf' }) : docxDePortada(r.maqueta, { logo: c.logo, titulo: c.datos.titulo.trim(), autor: c.datos.autor.trim() });
        const avisos = r.maqueta.desborda ? ['Ojo: no cabe en una página. Acorta el título o baja la letra.'] : [];
        if (pdf && r.sustituidos) avisos.push('Algunas letras salen como «?» en el PDF; en el Word se ven bien.');
        ventanaResultado(resultado, {
          id: 'portada', blob, nombre: nombreArchivo(c.datos.titulo.trim(), tipo), origen: 'portadas', avisar, avisos,
          titulo: pdf ? 'Portada lista (PDF)' : 'Portada lista (Word)', tipo: pdf ? 'application/pdf' : DOCX, cifra: '1 página',
          nota: pdf ? 'PDF vectorial: se imprime nítido a cualquier tamaño.' : 'Ábrelo con Word, Google Docs o Pages para editarlo o unirlo a tu trabajo.',
        });
        diag('portadas:crear', { modulo: 'portadas', exito: true, docx: !pdf, duracionMs: Math.round(performance.now() - t0) });
      } catch (e) {
        avisar(`No se pudo crear la portada: ${e.message}`);
        diag('portadas:crear', { modulo: 'portadas', exito: false, codigo: codigoDeError(e) });
      }
    }

    limpiar.push(alCambiarAjustes(() => { pintarCursos(); rellenar(false); cambio(); }));
    pintarPlantillas(); pintarLogo(); pintarCursos(); rellenar(false); pintarFormato();
    zona.append(
      h('h1.par', {}, 'Portadas. ', h('span.suave', {}, 'Con los datos de tu perfil y tu curso.')),
      h('div.pila', {},
        h('label.campo', { for: 'plantilla' }, h('span', {}, 'Plantilla'), selPlantilla),
        h('p.suave.pequeno', {}, 'Son puntos de partida: cada universidad tiene su formato. Ajusta lo que haga falta y guárdalo como plantilla propia.'),
        bBorrarPropia, cajaLogo),
      vista, aviso,
      h('h2.titulo-seccion', {}, 'Datos'),
      h('div.pila', {}, h('label.campo', { for: 'curso' }, h('span', {}, 'Materia de tus cursos'), selCurso), notaPerfil, ...campos),
      formatoForm,
      h('div.pila', {}, bPdf, bDocx, bPropia),
      resultado,
      h('div.estado-fijo', {}, estado));
    previa();
  },
};
