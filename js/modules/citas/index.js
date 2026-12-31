// «Citas y bibliografía» (CONTEXT §9.6, bloque 16). Biblioteca de fuentes en IndexedDB (core/fuentes.js), motor CSL en un
// worker (engines/citas), búsqueda por DOI/ISBN solo al pulsar «Buscar» (modules/citas/lookup.js, ADR-007).
// Todo funciona sin conexión salvo esa búsqueda; nada más sale del teléfono.
import { h } from '../../core/dom.js';
import { confirmar } from '../../core/dialogo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { elegirArchivos } from '../../core/files.js';
import { ventanaResultado } from '../../core/resultado.js';
import { ajustes } from '../../core/ajustes.js';
import { leer, escribir } from '../../core/db.js';
import { listarProyectos } from '../../core/proyectos.js';
import { listarFuentes, guardarFuente, borrarFuente, importarFuentes, MAX_FUENTES } from '../../core/fuentes.js';
import { TIPOS, etiquetaCampo, CAMPOS_NOMBRE, CAMPOS_FECHA, clavesDuplicado, textoBusqueda, resumenCorto, normalizarCSL } from '../../core/fuentes-modelo.js';
import { normalizarDOI, normalizarISBN, consultasActivas } from '../../core/net-guard.js';
import { ESTILOS, estilo as estiloDe } from '../../engines/citas/estilos.js';
import { crearClienteCitas } from '../../engines/citas/motor.js';
import { trozos, aTexto, aMarkdown } from '../../engines/citas/cite.js';
import { importar, aBibtex, aRis, aCslJson } from '../../engines/citas/formatos.js';
import { docxDeBibliografia } from '../../engines/citas/docx.js';
import { crearBibliografiaPdf } from '../../engines/pdf/bibliografia.js';
import { buscarDOI, buscarISBN } from './lookup.js';

const CLAVE = 'citas';
const MAX_IMPORTAR = 5e6; // 5 MB de texto
const MAX_LISTA = 150;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let motor = null, temporizador = 0;

const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** El HTML de citeproc se pinta con nodos (nunca innerHTML): solo cursiva, negrita, voladita y subíndice. */
function pintarHtml(html) {
  return trozos(html).map((x) => {
    if (x.t === '\t') return ' ';
    let n = document.createTextNode(x.t);
    for (const [k, tag] of [['i', 'i'], ['b', 'b'], ['sup', 'sup'], ['sub', 'sub']]) if (x[k]) n = h(tag, {}, n);
    return n;
  });
}
/** HTML limpio para el portapapeles (Word y Google Docs conservan las cursivas). */
const htmlLimpio = (html) => trozos(html).map((x) => {
  if (x.t === '\t') return ' ';
  let t = escHtml(x.t);
  if (x.i) t = `<i>${t}</i>`; if (x.b) t = `<b>${t}</b>`; if (x.sup) t = `<sup>${t}</sup>`; if (x.sub) t = `<sub>${t}</sub>`;
  return t;
}).join('');
async function copiar(html, texto) {
  try {
    if (self.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texto], { type: 'text/plain' }) })]);
      return true;
    }
    await navigator.clipboard.writeText(texto); return true;
  } catch { return false; }
}
const fechaTexto = (d) => (d?.literal ? d.literal : (d?.['date-parts']?.[0] || []).map((v, i) => (i ? String(v).padStart(2, '0') : String(v))).join('-'));
const nombreArchivo = (base, ext) => `${base}.${ext}`;

export default {
  desmontar() { clearTimeout(temporizador); motor?.cerrar(); motor = null; },

  async montar(zona) {
    motor = crearClienteCitas();
    const guardado = (await leer('ajustes', CLAVE).catch(() => null)) || {};
    const st = {
      estilo: ESTILOS.some((e) => e.id === guardado.estilo) ? guardado.estilo : ajustes()?.formato?.estiloCita || 'apa',
      proyecto: guardado.proyecto || '', // '' = todas
      busca: '',
      fuera: new Set(Array.isArray(guardado.fuera) ? guardado.fuera : []), // ids que no van en la bibliografía
      fuentes: [], proyectos: [],
      editando: null, // { id?, csl, etiquetas, notas, proyectoId, revisar?, origen? }
    };
    const recordar = () => escribir('ajustes', CLAVE, { estilo: st.estilo, proyecto: st.proyecto, fuera: [...st.fuera].slice(0, MAX_FUENTES) }).catch(() => {});
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };

    // ---------- Arriba: estilo y proyecto ----------
    const selEstilo = h('select', { id: 'estilo', on: { change: () => { st.estilo = selEstilo.value; recordar(); pintar(); } } },
      ...ESTILOS.map((e) => h('option', { value: e.id }, e.nombre)));
    const selProyecto = h('select', { id: 'filtro-proyecto', on: { change: () => { st.proyecto = selProyecto.value; recordar(); pintar(); } } });
    const buscador = h('input', { id: 'buscar-fuente', type: 'search', placeholder: 'Autor, título, año o etiqueta', autocomplete: 'off', maxlength: '120', on: { input: () => { st.busca = buscador.value; clearTimeout(temporizador); temporizador = setTimeout(pintar, 200); } } });

    // ---------- Añadir: DOI / ISBN ----------
    const entradaId = h('input', { id: 'doi-isbn', type: 'text', inputmode: 'text', autocomplete: 'off', maxlength: '200', placeholder: '10.1038/nature12373 o 978-84-376-0494-7', on: { keydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } } } });
    const bBuscar = h('button.pildora.pildora-prim', { type: 'button', id: 'b-buscar', on: { click: buscar } }, 'Buscar');
    async function buscar() {
      const v = entradaId.value.trim();
      const doi = normalizarDOI(v); const isbn = doi ? null : normalizarISBN(v);
      if (!doi && !isbn) { avisar(v ? 'Eso no parece un DOI (empieza por «10.») ni un ISBN válido. Revisa los números o escribe la fuente a mano.' : 'Escribe un DOI o un ISBN.'); entradaId.focus(); return; }
      if (navigator.onLine === false) { avisar('Sin conexión: la búsqueda necesita internet. Puedes escribir la fuente a mano.'); return; }
      bBuscar.disabled = true; avisar(doi ? 'Buscando el DOI en CrossRef…' : 'Buscando el ISBN en Open Library…');
      const t0 = performance.now();
      try {
        const r = doi ? await buscarDOI(doi) : await buscarISBN(isbn);
        diag('citas:buscar', { modulo: 'citas', exito: !!r, isbn: !doi, duracionMs: Math.round(performance.now() - t0) });
        if (!r) { avisar(`No se encontró ese ${doi ? 'DOI' : 'ISBN'}. Revisa que esté bien escrito o escribe la fuente a mano.`); return; }
        abrirFormulario({ csl: normalizarCSL(r.item, 'nueva'), revisar: r.revisar, origen: r.fuente });
        avisar(`Datos de ${r.fuente}. Revísalos antes de guardar.`);
      } catch (e) {
        diag('citas:buscar', { modulo: 'citas', exito: false, codigo: codigoDeError(e) });
        avisar(e.message);
      } finally { bBuscar.disabled = false; }
    }

    // ---------- Formulario ----------
    const form = h('section.pila', { id: 'form-fuente', hidden: true, 'aria-labelledby': 't-form', on: { input: () => vistaFormulario() } });
    function abrirFormulario(datos) {
      st.editando = { etiquetas: [], notas: '', proyectoId: st.proyecto || null, ...datos, csl: { type: 'book', ...(datos?.csl || {}) } };
      pintarFormulario(); form.hidden = false;
      form.querySelector('select, input')?.focus();
      form.scrollIntoView?.({ block: 'start' });
    }
    function cerrarFormulario() { st.editando = null; form.hidden = true; form.replaceChildren(); }

    function filaNombre(n = {}, quitar) {
      const inst = h('input', { type: 'checkbox' });
      const nom = h('input', { type: 'text', maxlength: '100', autocomplete: 'off', 'aria-label': 'Nombre', placeholder: 'Nombre', value: n.given || '' });
      const ape = h('input', { type: 'text', maxlength: '100', autocomplete: 'off', 'aria-label': 'Apellidos', placeholder: 'Apellidos', value: n.family || '' });
      const lit = h('input', { type: 'text', maxlength: '200', autocomplete: 'off', 'aria-label': 'Nombre de la institución', placeholder: 'Nombre de la institución', value: n.literal || '' });
      const cajaPersona = h('div.fila-nombre', {}, ape, nom);
      const fila = h('div.nombre', {},
        cajaPersona, lit,
        h('div.acciones-fila', {}, h('label.opcion-check', {}, inst, h('span', {}, 'Es una institución')),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { fila.remove(); quitar?.(); vistaFormulario(); } } }, 'Quitar')));
      const cambiar = () => { cajaPersona.hidden = inst.checked; lit.hidden = !inst.checked; };
      inst.checked = !!n.literal; cambiar();
      inst.addEventListener('change', () => { if (inst.checked && !lit.value) lit.value = [nom.value, ape.value].filter(Boolean).join(' '); cambiar(); vistaFormulario(); });
      fila.leer = () => (inst.checked ? (lit.value.trim() ? { literal: lit.value.trim() } : null) : ape.value.trim() || nom.value.trim() ? { family: ape.value.trim(), given: nom.value.trim() } : null);
      return fila;
    }

    const lectores = {};
    let vistaForm = null;
    function pintarFormulario() {
      const ed = st.editando; const c = ed.csl;
      const tipo = TIPOS.find((t) => t.id === c.type) || TIPOS.at(-1);
      for (const k of Object.keys(lectores)) delete lectores[k];
      const selTipo = h('select', { id: 'f-tipo', on: { change: () => { ed.csl = { ...leerFormulario(), type: selTipo.value }; pintarFormulario(); } } },
        ...TIPOS.map((t) => h('option', { value: t.id }, t.nombre)));
      selTipo.value = tipo.id;
      const campos = tipo.campos.map((k) => {
        const etiqueta = etiquetaCampo(k, tipo.id);
        if (CAMPOS_NOMBRE.includes(k)) {
          const lista = h('div.pila.nombres', { id: `f-${k}` });
          const anadir = (n) => lista.append(filaNombre(n));
          for (const n of c[k] || []) anadir(n);
          if (k === 'author' && !(c[k] || []).length) anadir({});
          lectores[k] = () => [...lista.children].map((f) => f.leer()).filter(Boolean);
          return h('fieldset.opciones', {}, h('legend', {}, etiqueta), lista,
            h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { anadir({}); lista.lastChild.querySelector('input:not([type])')?.focus(); } } }, k === 'author' ? 'Añadir otro autor' : 'Añadir'));
        }
        const id = `f-${k.replace(/[^a-z]/gi, '')}`;
        const valor = CAMPOS_FECHA.includes(k) ? fechaTexto(c[k]) : c[k] ?? '';
        const el = k === 'title'
          ? h('textarea', { id, rows: '2', maxlength: '500' })
          : h('input', { id, type: k === 'URL' ? 'url' : 'text', maxlength: k === 'URL' ? '1000' : '300', autocomplete: 'off', inputmode: CAMPOS_FECHA.includes(k) ? 'numeric' : k === 'URL' ? 'url' : 'text', placeholder: CAMPOS_FECHA.includes(k) ? 'AAAA, AAAA-MM o AAAA-MM-DD' : '' });
        el.value = String(valor);
        lectores[k] = () => el.value.trim();
        return h('label.campo', { for: id }, h('span', {}, etiqueta), el);
      });
      const etq = h('input', { id: 'f-etiquetas', type: 'text', maxlength: '400', autocomplete: 'off', placeholder: 'tesis, capítulo 2', value: (ed.etiquetas || []).join(', ') });
      const notas = h('textarea', { id: 'f-notas', rows: '2', maxlength: '2000' }); notas.value = ed.notas || '';
      const proy = h('select', { id: 'f-proyecto' }, h('option', { value: '' }, 'Ninguno'), ...st.proyectos.map((p) => h('option', { value: p.id }, p.nombre)));
      proy.value = ed.proyectoId || '';
      lectores._extra = () => ({ etiquetas: etq.value.split(',').map((s) => s.trim()).filter(Boolean), notas: notas.value, proyectoId: proy.value || null });
      vistaForm = h('p.referencia', { id: 'f-vista', 'aria-live': 'polite' });
      form.replaceChildren(
        h('h2.titulo-seccion', { id: 't-form' }, ed.id ? 'Editar la fuente' : 'Nueva fuente'),
        ed.revisar?.length ? h('p.limite-msg.limite-pasado', { id: 'f-revisar' }, `Datos de ${ed.origen}. Revisa ${ed.revisar.join(', ')}.`) : '',
        h('label.campo', { for: 'f-tipo' }, h('span', {}, 'Tipo de fuente'), selTipo),
        ...campos,
        h('details.plegable', {}, h('summary', {}, 'Proyecto, etiquetas y notas'),
          h('div.pila', {}, h('label.campo', { for: 'f-proyecto' }, h('span', {}, 'Proyecto'), proy),
            h('label.campo', { for: 'f-etiquetas' }, h('span', {}, 'Etiquetas (separadas por comas)'), etq),
            h('label.campo.campo-texto', { for: 'f-notas' }, h('span', {}, 'Notas (no salen en la referencia)'), notas))),
        h('div.pila', {}, h('span.suave.pequeno', {}, `Así queda en ${estiloDe(st.estilo).nombre}:`), vistaForm),
        h('div.acciones-fila', {},
          h('button.pildora.pildora-prim', { type: 'button', id: 'b-guardar', on: { click: guardar } }, 'Guardar la fuente'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: cerrarFormulario } }, 'Cancelar')));
      vistaFormulario();
    }
    function leerFormulario() {
      const c = { type: st.editando.csl.type };
      for (const [k, leerCampo] of Object.entries(lectores)) if (k !== '_extra') { const v = leerCampo(); if (v && (!Array.isArray(v) || v.length)) c[k] = v; }
      return c;
    }
    let turnoForm = 0;
    function vistaFormulario() {
      clearTimeout(vistaFormulario.t);
      vistaFormulario.t = setTimeout(async () => {
        if (!st.editando || !vistaForm) return;
        const yo = ++turnoForm; const csl = normalizarCSL(leerFormulario(), 'vista');
        if (!csl.title && !csl.author) { vistaForm.replaceChildren(h('span.suave', {}, 'Escribe al menos el título o un autor.')); return; }
        try { const { entradas } = await motor.bibliografia(st.estilo, [csl]); if (yo === turnoForm) vistaForm.replaceChildren(...pintarHtml(entradas[0]?.html || '')); } catch (e) { vistaForm.textContent = e.message; }
      }, 250);
    }
    async function guardar() {
      const ed = st.editando; const csl = leerFormulario();
      const n = normalizarCSL(csl, ed.id || 'nueva');
      if (!n.title && !n.author) { avisar('La fuente necesita al menos el título o un autor.'); form.querySelector('#f-title')?.focus(); return; }
      const ks = clavesDuplicado(n); const otra = st.fuentes.find((f) => f.id !== ed.id && clavesDuplicado(f.csl).some((k) => ks.includes(k)));
      if (otra && !(await confirmar('¿Guardar otra vez?', `Ya tienes esta fuente: ${resumenCorto(otra.csl)}. ¿Quieres guardar una copia?`, { aceptar: 'Guardar la copia' }))) return;
      try {
        const f = await guardarFuente({ id: ed.id, csl, ...lectores._extra(), creado: ed.creado });
        diag('citas:guardar', { modulo: 'citas', exito: true, nueva: !ed.id, buscada: !!ed.origen });
        cerrarFormulario(); await recargar();
        avisar(`Guardada: ${resumenCorto(f.csl)}.`);
      } catch (e) { avisar(e.code === 'LIMITE' ? e.message : `No se pudo guardar: ${e.message}`); diag('citas:guardar', { modulo: 'citas', exito: false, codigo: codigoDeError(e) }); }
    }

    // ---------- Importar ----------
    async function importarArchivo() {
      const [archivo] = await elegirArchivos({ accept: '.bib,.bibtex,.ris,.json,.txt,application/json,text/plain' });
      if (!archivo) return;
      if (archivo.size > MAX_IMPORTAR) { avisar('El archivo pesa más de 5 MB; divídelo en partes.'); return; }
      try {
        const { formato, items } = importar(archivo.name, await archivo.text());
        const r = await importarFuentes(items.map((csl) => ({ csl, proyectoId: st.proyecto || null })));
        diag('citas:importar', { modulo: 'citas', exito: true, nuevas: r.nuevas, repetidas: r.repetidas, invalidas: r.invalidas });
        await recargar();
        avisar(`${formato}: ${r.nuevas === 1 ? '1 fuente nueva' : `${r.nuevas} fuentes nuevas`}${r.repetidas ? `, ${r.repetidas} ya estaban` : ''}${r.invalidas ? `, ${r.invalidas} sin título ni autor (no se importaron)` : ''}.`);
      } catch (e) { avisar(e.code === 'FORMATO' ? e.message : `No se pudo leer el archivo: ${e.message}`); diag('citas:importar', { modulo: 'citas', exito: false, codigo: codigoDeError(e) }); }
    }

    // ---------- Biblioteca ----------
    const lista = h('ul.lista.lista-fuentes', { id: 'lista-fuentes' });
    const conteo = h('p.suave.pequeno', { id: 'conteo-fuentes' });
    const citaCaja = h('div.cita-caja', { id: 'cita', hidden: true });
    const visibles = () => {
      const q = sinTildes(st.busca).split(/\s+/).filter(Boolean);
      return st.fuentes.filter((f) => (!st.proyecto || f.proyectoId === st.proyecto) && (!q.length || q.every((p) => (f._busca ||= textoBusqueda(f)).includes(p))));
    };
    async function citar(f, fila) {
      const pag = h('input', { id: 'cita-pagina', type: 'text', inputmode: 'numeric', maxlength: '20', autocomplete: 'off', placeholder: 'p. ej., 45 o 45-47' });
      const salida = h('div.pila', { id: 'cita-salida' });
      const items = visibles().filter((x) => !st.fuera.has(x.id)).map((x) => x.csl);
      if (!items.some((x) => x.id === f.id)) items.push(f.csl);
      async function calcular() {
        try {
          const [r] = await motor.citas(st.estilo, items, [{ id: f.id, localizador: pag.value.trim() || undefined }]);
          const fila2 = (nombre, html) => h('div.cita-fila', {}, h('span.suave.pequeno', {}, nombre), h('p.referencia', {}, ...pintarHtml(html)),
            h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => avisar((await copiar(htmlLimpio(html), aTexto(html))) ? 'Cita copiada.' : 'No se pudo copiar; selecciona el texto y cópialo a mano.') } }, 'Copiar'));
          salida.replaceChildren(fila2('Entre paréntesis', r.parentetica), r.narrativa !== r.parentetica ? fila2('Narrativa (el autor dentro de la frase)', r.narrativa) : '');
        } catch (e) { salida.textContent = e.message; }
      }
      pag.addEventListener('input', () => { clearTimeout(citar.t); citar.t = setTimeout(calcular, 200); });
      citaCaja.replaceChildren(h('h3.titulo-seccion', {}, `Citar: ${resumenCorto(f.csl)}`),
        h('label.campo', { for: 'cita-pagina' }, h('span', {}, 'Página (opcional, para citas textuales)'), pag), salida,
        h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { citaCaja.hidden = true; } } }, 'Cerrar'));
      fila.after(citaCaja); citaCaja.hidden = false; await calcular(); pag.focus();
    }
    async function borrar(f) {
      if (!(await confirmar('¿Borrar la fuente?', `Se borra «${resumenCorto(f.csl)}» de la biblioteca de este teléfono.`, { aceptar: 'Borrar', peligro: true }))) return;
      await borrarFuente(f.id); st.fuera.delete(f.id); recordar(); await recargar(); avisar('Fuente borrada.');
    }

    // ---------- Bibliografía ----------
    const bibTitulo = h('h2.titulo-seccion', { id: 't-bib' });
    const bibLista = h('div.bibliografia', { id: 'bibliografia', 'aria-labelledby': 't-bib' });
    const resultado = h('div', { id: 'resultado-citas', hidden: true });
    let ultimaBib = [];
    const elegidas = () => visibles().filter((f) => !st.fuera.has(f.id));
    async function exportar(tipo) {
      const est = estiloDe(st.estilo); const fs = elegidas();
      if (!fs.length) { avisar('No hay fuentes marcadas para la bibliografía.'); return; }
      const base = `${est.titulo} (${est.nombre.replace(/[()]/g, '').replace(/\s+/g, ' ')})`;
      const f = ajustes()?.formato || {};
      const formato = { fuente: f.fuente, tamanoPt: f.tamanoPt, papel: f.papel, margenCm: f.margenCm };
      let avisoPdf = '';
      const salidas = {
        pdf: async () => {
          const r = await crearBibliografiaPdf({ titulo: est.titulo, entradas: ultimaBib.map((b) => b.html), estilo: est, formato });
          if (r.sustituidos) avisoPdf = ` ${r.sustituidos} ${r.sustituidos === 1 ? 'letra no se puede' : 'letras no se pueden'} mostrar en el PDF y salen como «?»; en Word sí salen.`;
          return [new Blob([r.bytes], { type: 'application/pdf' }), 'application/pdf', 'pdf', `Bibliografía lista (PDF, ${r.paginas} ${r.paginas === 1 ? 'página' : 'páginas'})`];
        },
        docx: () => [docxDeBibliografia({ titulo: est.titulo, entradas: ultimaBib.map((b) => b.html), estilo: est, formato }), DOCX, 'docx', 'Bibliografía lista (Word)'],
        md: () => [new Blob([`## ${est.titulo}\n\n${ultimaBib.map((b) => aMarkdown(b.html)).join('\n\n')}\n`], { type: 'text/markdown' }), 'text/markdown', 'md', 'Bibliografía lista (Markdown)'],
        txt: () => [new Blob([`${est.titulo}\r\n\r\n${ultimaBib.map((b) => aTexto(b.html)).join('\r\n\r\n')}\r\n`], { type: 'text/plain' }), 'text/plain', 'txt', 'Bibliografía lista (texto)'],
        bib: () => [new Blob([aBibtex(fs.map((x) => x.csl))], { type: 'application/x-bibtex' }), 'application/x-bibtex', 'bib', 'Fuentes en BibTeX'],
        ris: () => [new Blob([aRis(fs.map((x) => x.csl))], { type: 'application/x-research-info-systems' }), 'application/x-research-info-systems', 'ris', 'Fuentes en RIS'],
        json: () => [new Blob([aCslJson(fs.map((x) => x.csl))], { type: 'application/json' }), 'application/json', 'json', 'Fuentes en CSL JSON'],
      };
      let blob, mime, ext, titulo;
      try { [blob, mime, ext, titulo] = await salidas[tipo](); } catch (e) {
        diag('citas:exportar', { modulo: 'citas', exito: false, codigo: e.code || 'ERROR' }); avisar(`No se pudo crear el archivo: ${e.message}`); return;
      }
      const esFuentes = ['bib', 'ris', 'json'].includes(ext);
      ventanaResultado(resultado, { id: 'citas', blob, nombre: nombreArchivo(esFuentes ? 'Fuentes' : base, ext), origen: 'citas', avisar, titulo, tipo: mime,
        cifra: `${fs.length} ${fs.length === 1 ? 'fuente' : 'fuentes'}`,
        nota: esFuentes ? 'Se puede abrir en Zotero, Mendeley o en Mi Uni de otro teléfono.' : ext === 'docx' ? 'Con sangría francesa y las cursivas del estilo. Ábrelo en Word, Google Docs o Pages.' : ext === 'pdf' ? `Con el papel, la letra y los márgenes de Ajustes. Guárdalo en el proyecto para unirlo con la portada y tu trabajo en «Unir y ordenar».${avisoPdf}` : '' });
      diag('citas:exportar', { modulo: 'citas', exito: true, fuentes: fs.length, docx: ext === 'docx', pdf: ext === 'pdf' });
    }
    const bCopiar = h('button.pildora.pildora-prim', { type: 'button', id: 'b-copiar-bib', on: { click: async () => {
      if (!ultimaBib.length) { avisar('No hay fuentes marcadas para la bibliografía.'); return; }
      const est = estiloDe(st.estilo);
      const ok = await copiar(`<p><b>${escHtml(est.titulo)}</b></p>${ultimaBib.map((b) => `<p>${htmlLimpio(b.html)}</p>`).join('')}`, `${est.titulo}\n\n${ultimaBib.map((b) => aTexto(b.html)).join('\n\n')}`);
      avisar(ok ? 'Bibliografía copiada con sus cursivas: pégala en Word o Google Docs.' : 'No se pudo copiar; descárgala en Word o en texto.');
    } } }, 'Copiar la bibliografía');
    const botonesBib = h('div.acciones-fila', {}, bCopiar,
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-docx', on: { click: () => exportar('docx') } }, 'Word (.docx)'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-pdf', on: { click: () => exportar('pdf') } }, 'PDF'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: () => exportar('md') } }, 'Markdown'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: () => exportar('txt') } }, 'Texto'));
    const botonesFuentes = h('div.acciones-fila', {},
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-importar', on: { click: importarArchivo } }, 'Importar (BibTeX, RIS o CSL JSON)'),
      h('button.pildora.pildora-sec', { type: 'button', id: 'b-exp-bib', on: { click: () => exportar('bib') } }, 'Exportar BibTeX'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: () => exportar('ris') } }, 'Exportar RIS'),
      h('button.pildora.pildora-sec', { type: 'button', on: { click: () => exportar('json') } }, 'Exportar CSL JSON'));

    let turno = 0;
    async function pintar() {
      const yo = ++turno; const est = estiloDe(st.estilo);
      const vs = visibles(); const eleg = vs.filter((f) => !st.fuera.has(f.id));
      conteo.textContent = st.fuentes.length
        ? `${vs.length === st.fuentes.length ? `${vs.length}` : `${vs.length} de ${st.fuentes.length}`} ${st.fuentes.length === 1 ? 'fuente' : 'fuentes'} · ${eleg.length} en la bibliografía${vs.length > MAX_LISTA ? ` · se muestran ${MAX_LISTA}; busca para ver otras` : ''}`
        : '';
      bibTitulo.textContent = est.titulo;
      if (!st.fuentes.length) {
        lista.replaceChildren(); bibLista.replaceChildren(h('p.suave', {}, 'Todavía no tienes fuentes. Busca un DOI o un ISBN, escríbela a mano o importa un archivo de Zotero o Mendeley.'));
        ultimaBib = []; return;
      }
      try {
        const [todas, bib] = await Promise.all([
          motor.bibliografia(st.estilo, vs.slice(0, MAX_LISTA).map((f) => f.csl)),
          eleg.length ? motor.bibliografia(st.estilo, eleg.map((f) => f.csl)) : Promise.resolve({ entradas: [], ms: 0 }),
        ]);
        if (yo !== turno) return;
        const porId = new Map(todas.entradas.map((b) => [b.id, b.html]));
        lista.replaceChildren(...vs.slice(0, MAX_LISTA).map((f) => {
          const marca = h('input', { type: 'checkbox', 'aria-label': `Incluir ${resumenCorto(f.csl)} en la bibliografía` });
          marca.checked = !st.fuera.has(f.id);
          marca.addEventListener('change', () => { if (marca.checked) st.fuera.delete(f.id); else st.fuera.add(f.id); recordar(); pintar(); });
          const fila = h('li.fuente', { 'data-id': f.id },
            h('label.opcion-check.fuente-marca', {}, marca),
            h('div.fuente-texto', {},
              h('p.referencia', {}, ...pintarHtml(est.numerico ? (porId.get(f.id) || '').replace(/<div class="csl-left-margin">[^<]*<\/div>/, '') : porId.get(f.id) || '')),
              f.etiquetas.length || f.proyectoId ? h('p.suave.pequeno', {}, [st.proyectos.find((p) => p.id === f.proyectoId)?.nombre, ...f.etiquetas].filter(Boolean).join(' · ')) : '',
              h('div.acciones-fila', {},
                h('button.pildora.pildora-sec', { type: 'button', on: { click: () => citar(f, fila) } }, 'Citar'),
                h('button.pildora.pildora-sec', { type: 'button', on: { click: () => abrirFormulario({ id: f.id, csl: f.csl, etiquetas: f.etiquetas, notas: f.notas, proyectoId: f.proyectoId, creado: f.creado }) } }, 'Editar'),
                h('button.pildora.pildora-sec', { type: 'button', on: { click: () => borrar(f) } }, 'Borrar'))));
          return fila;
        }));
        ultimaBib = bib.entradas;
        bibLista.classList.toggle('con-sangria', !!est.sangria);
        bibLista.classList.toggle('doble', est.interlineado >= 2);
        bibLista.replaceChildren(...(ultimaBib.length ? ultimaBib.map((b) => h('p.referencia', {}, ...pintarHtml(b.html))) : [h('p.suave', {}, 'Marca al menos una fuente para armar la bibliografía.')]));
        bibLista.dataset.listo = String(yo);
        diag('citas:bibliografia', { modulo: 'citas', exito: true, fuentes: ultimaBib.length, duracionMs: bib.ms });
      } catch (e) {
        if (yo === turno) avisar(`No se pudo dar formato: ${e.message}`);
        diag('citas:bibliografia', { modulo: 'citas', exito: false, codigo: codigoDeError(e) });
      }
    }
    async function recargar() {
      st.fuentes = (await listarFuentes()).reverse(); // orden en que se añadieron (importa en IEEE y Vancouver)
      await pintar();
    }

    // ---------- Montaje ----------
    try { st.proyectos = (await listarProyectos()).filter((p) => !p.papelera); } catch { st.proyectos = []; }
    selProyecto.replaceChildren(h('option', { value: '' }, 'Todas las fuentes'), ...st.proyectos.map((p) => h('option', { value: p.id }, p.nombre)));
    if (!st.proyectos.some((p) => p.id === st.proyecto)) st.proyecto = '';
    selProyecto.value = st.proyecto; selEstilo.value = st.estilo;
    zona.append(
      h('h1.par', {}, 'Citas y bibliografía. ', h('span.suave', {}, 'Tus fuentes, en el estilo que pida tu profesor.')),
      h('div.pila', {},
        h('label.campo', { for: 'estilo' }, h('span', {}, 'Estilo'), selEstilo),
        h('label.campo', { for: 'filtro-proyecto' }, h('span', {}, 'Proyecto'), selProyecto)),
      h('h2.titulo-seccion', {}, 'Añadir una fuente'),
      h('div.pila', {},
        h('label.campo', { for: 'doi-isbn' }, h('span', {}, 'DOI o ISBN'), entradaId),
        consultasActivas()
          ? h('p.suave.pequeno', { id: 'aviso-red' }, 'Al pulsar «Buscar» se envía solo ese número a CrossRef (DOI) u Open Library y Google Books (ISBN), y se usa internet. Nada más sale del teléfono. Revisa siempre lo que llega.')
          : h('p.suave.pequeno', { id: 'aviso-red' }, 'Las búsquedas en internet están desactivadas en ', h('a.enlace', { href: '#/ajustes/red' }, 'Ajustes › Red'), '. Puedes escribir la fuente a mano o importar un archivo.'),
        h('div.acciones-fila', {}, bBuscar, h('button.pildora.pildora-sec', { type: 'button', id: 'b-mano', on: { click: () => abrirFormulario({}) } }, 'Escribirla a mano'))),
      form,
      h('h2.titulo-seccion', {}, 'Tus fuentes'),
      h('label.campo', { for: 'buscar-fuente' }, h('span', {}, 'Buscar en tus fuentes'), buscador),
      conteo, lista, botonesFuentes,
      bibTitulo,
      h('p.suave.pequeno', {}, 'Ordenada como pide el estilo. Solo entran las fuentes marcadas.'),
      bibLista, botonesBib,
      resultado,
      h('div.estado-fijo', {}, estado));
    await recargar();
  },
};
