// Armador de horarios (INSTRUCTIONS 5.1, CONTEXT §9.10). Materias → secciones → horas; genera en un worker las
// combinaciones sin choques, las ordena según tus preferencias y deja fijar una. El horario fijado sale en PNG, PDF
// y .ics (America/Santo_Domingo). Los datos se guardan solos en este navegador y viajan en las copias de seguridad.
import { h } from '../../core/dom.js';
import { confirmar } from '../../core/dialogo.js';
import { diag, codigoDeError } from '../../core/diag.js';
import { leer, escribir } from '../../core/db.js';
import { publicarHorarioFijado } from '../../core/horario-fijado.js';
import { ajustes } from '../../core/ajustes.js';
import { runOnce } from '../../core/workers.js';
import { elegirArchivos } from '../../core/files.js';
import { ventanaResultado } from '../../core/resultado.js';
import { guardarEnProyectoUI } from '../../core/elegir-proyecto.js';
import { DIAS, COLORES, color, aHora, aMinutos, horaCorta, normalizar, nuevoId, revisarDatos, leerBloques, MAX_MATERIAS, MAX_SECCIONES, MAX_BLOQUES, TINTA_BLOQUE } from '../../engines/horario/modelo.js';
import { bloquesDe } from '../../engines/horario/generar.js';
import { maqueta, figuras, dibujarCanvas } from '../../engines/horario/maqueta.js';
import { crearIcs } from '../../engines/horario/ics.js';
import { crearHorarioPdf } from '../../engines/pdf/horario.js';

const WORKER = new URL('../../engines/horario/generar-worker.js', import.meta.url).href;
export const CLAVE = 'horarios';
const NUM = new Intl.NumberFormat('es', { useGrouping: 'always' });
const n = (x) => NUM.format(x);
const duracion = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
let limpiar = [];

/** Cifras de una opción en una línea: «4 días · sin huecos · de 8:00 a 14:00». */
function textoCifras(c) {
  return [`${c.dias} ${c.dias === 1 ? 'día' : 'días'}`, c.huecos ? `${duracion(c.huecos)} de huecos` : 'sin huecos', c.temprano != null ? `de ${horaCorta(c.temprano)} a ${horaCorta(c.tarde)}` : ''].filter(Boolean).join(' · ');
}
function textoAvisos(c) {
  return [c.enDiasEvitados && `${c.enDiasEvitados} ${c.enDiasEvitados === 1 ? 'clase' : 'clases'} en días que querías libres`, c.fueraDeHora && `${c.fueraDeHora} fuera de tu franja`].filter(Boolean).join(' · ');
}

/** Vista semanal en HTML (la imagen y el PDF usan las mismas posiciones). Debajo, la lista por días (accesible). */
export function vistaSemana(bloques, { id = 'semana' } = {}) {
  const m = maqueta(bloques); const horas = (m.hasta - m.desde) / 60;
  const rejilla = h('div.semana', { 'aria-hidden': 'true' });
  rejilla.style.setProperty('--dias', m.dias.length); rejilla.style.setProperty('--horas', horas);
  rejilla.append(h('div.semana-esquina'), ...m.dias.map((d) => h('div.semana-dia', {}, DIAS[d - 1].corto)));
  const colHoras = h('div.semana-horas');
  for (let k = 0; k <= horas; k++) { const e = h('span', {}, horaCorta(m.desde + k * 60)); e.style.top = `${(k / horas) * 100}%`; colHoras.append(e); }
  rejilla.append(colHoras);
  for (const d of m.dias) {
    const col = h('div.semana-col');
    for (const b of m.bloques.filter((x) => x.dia === d)) {
      const c = color(b.color);
      const el = h('div.semana-bloque', {}, h('b', {}, b.materia), h('span', {}, `${horaCorta(b.ini)}–${horaCorta(b.fin)}`), b.aula ? h('span', {}, b.aula) : '');
      el.style.top = `${((b.ini - m.desde) / (m.hasta - m.desde)) * 100}%`; el.style.height = `${((b.fin - b.ini) / (m.hasta - m.desde)) * 100}%`;
      el.style.background = c.fondo; el.style.borderColor = c.borde; el.style.color = TINTA_BLOQUE;
      col.append(el);
    }
    rejilla.append(col);
  }
  const lista = h('ul.lista-semana', { id: `${id}-lista` }, ...m.dias.filter((d) => m.bloques.some((b) => b.dia === d)).map((d) => h('li', {}, h('b', {}, `${DIAS[d - 1].largo}: `),
    m.bloques.filter((b) => b.dia === d).map((b) => `${horaCorta(b.ini)}–${horaCorta(b.fin)} ${b.materia}${b.seccion ? ` (secc. ${b.seccion})` : ''}${b.aula ? `, ${b.aula}` : ''}`).join('; '))));
  return h('div.vista-semana', { id }, rejilla, h('details.plegable', {}, h('summary', {}, 'Ver como lista'), lista));
}

/** PNG del horario a 2× (nítido en el teléfono y al imprimir). */
async function crearPng(bloques, { titulo, pie }) {
  await document.fonts?.load?.('600 18px Inter').catch(() => {});
  const W = 1000, H = 680, E = 2; const cv = document.createElement('canvas'); cv.width = W * E; cv.height = H * E;
  const ctx = cv.getContext('2d'); ctx.scale(E, E);
  const fam = 'Inter, Helvetica, Arial, sans-serif'; const M = 24;
  const medir = (t, tam, neg) => { ctx.font = `${neg ? 600 : 400} ${tam}px ${fam}`; return ctx.measureText(t).width; };
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.translate(M, M);
  dibujarCanvas(ctx, figuras(maqueta(bloques), { ancho: W - 2 * M, alto: H - 2 * M, medir, titulo, pie }), { familia: fam, fondo: null });
  return new Promise((ok, mal) => cv.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo crear la imagen.'))), 'image/png'));
}

export default {
  desmontar() { for (const f of limpiar) { try { f(); } catch { /* nada */ } } limpiar = []; },

  async montar(zona) {
    let st = normalizar(await leer('ajustes', CLAVE).catch(() => null));
    // Horarios fijados antes del contrato (SHELL ≤ 30): se publican al entrar.
    if (st.fijada) publicarHorarioFijado(bloquesDe(st.materias, st.fijada)).catch(() => {});
    const estado = h('p.suave', { role: 'status' });
    const avisar = (t) => { estado.textContent = t; };
    let temporizador = 0, res = null, idx = 0, abiertas = new Set(), tarea = null;
    // Además del estado propio, publica el horario fijado en el contrato compartido (core/horario-fijado.js).
    const guardarYa = () => Promise.all([escribir('ajustes', CLAVE, st), publicarHorarioFijado(st.fijada ? bloquesDe(st.materias, st.fijada) : null)])
      .catch((e) => avisar(`No se pudo guardar: ${e.message}`));
    const guardar = () => { clearTimeout(temporizador); temporizador = setTimeout(guardarYa, 300); };
    // Al cerrar la pestaña o recargar dentro de los 300 ms, también se guarda.
    const alSalir = () => { if (temporizador) { clearTimeout(temporizador); temporizador = 0; guardarYa(); } };
    addEventListener('pagehide', alSalir);
    limpiar.push(() => { alSalir(); removeEventListener('pagehide', alSalir); tarea?.abort(); });
    // Cualquier cambio en las materias deja viejas las opciones generadas.
    const cambio = () => { guardar(); if (res) { res = null; pintarOpciones(); avisoViejas.hidden = false; } };

    // ---------- 1. Materias ----------
    const listaMaterias = h('div.pila', { id: 'lista-materias' });
    const sinMaterias = h('p.suave', {}, 'Añade cada materia y sus secciones con sus horas, tal como salen en la oferta de la universidad.');
    const cursos = () => (ajustes()?.cursos || []).filter((c) => !c.archivado);
    const bTraer = h('button.pildora.pildora-sec', { type: 'button', id: 'b-traer-cursos', on: { click: () => {
      const ya = new Set(st.materias.map((m) => m.nombre.toLowerCase()));
      const nuevas = cursos().filter((c) => !ya.has(c.nombre.toLowerCase())).slice(0, MAX_MATERIAS - st.materias.length);
      for (const c of nuevas) st.materias.push({ id: nuevoId('m'), nombre: c.nombre, codigo: c.codigo || '', color: COLORES[st.materias.length % COLORES.length].id, secciones: [nuevaSeccion(0, c.profesor)] });
      avisar(nuevas.length ? `${n(nuevas.length)} ${nuevas.length === 1 ? 'materia añadida' : 'materias añadidas'} desde Ajustes. Completa sus horas.` : 'Tus materias de Ajustes ya están aquí.');
      cambio(); pintarMaterias();
    } } }, 'Traer mis materias de Ajustes');
    const nuevaSeccion = (k, profesor = '') => ({ id: nuevoId('s'), nombre: String(k + 1).padStart(2, '0'), profesor, bloques: [] });
    const bAnadirMateria = h('button.pildora.pildora-prim', { type: 'button', id: 'b-anadir-materia', on: { click: () => {
      if (st.materias.length >= MAX_MATERIAS) { avisar(`Como mucho ${MAX_MATERIAS} materias.`); return; }
      const m = { id: nuevoId('m'), nombre: `Materia ${st.materias.length + 1}`, codigo: '', color: COLORES[st.materias.length % COLORES.length].id, secciones: [nuevaSeccion(0)] };
      st.materias.push(m); abiertas.add(m.id); cambio(); pintarMaterias();
      document.getElementById(`nom-${m.id}`)?.select();
    } } }, 'Añadir materia');

    const campo = (etiqueta, input) => h('label.campo-mini', {}, h('span', {}, etiqueta), input);
    function filaBloque(m, s, b, k) {
      const dia = h('select', { 'aria-label': 'Día', on: { change: () => { b.dia = Number(dia.value); cambio(); } } }, ...DIAS.map((d) => h('option', { value: d.n, selected: d.n === b.dia }, d.corto)));
      const ini = h('input', { type: 'time', value: aHora(b.ini), 'aria-label': 'Empieza', step: 300 });
      const fin = h('input', { type: 'time', value: aHora(b.fin), 'aria-label': 'Termina', step: 300 });
      const aula = h('input', { type: 'text', value: b.aula, placeholder: 'Aula', 'aria-label': 'Aula', maxlength: 40, on: { input: () => { b.aula = aula.value.trim(); cambio(); } } });
      const horas = () => {
        const a = aMinutos(ini.value), z = aMinutos(fin.value);
        const ok = a != null && z != null && z > a; fila.classList.toggle('invalida', !ok);
        if (ok) { b.ini = a; b.fin = z; cambio(); }
      };
      ini.addEventListener('change', horas); fin.addEventListener('change', horas);
      const fila = h('div.fila-bloque', {}, dia, ini, h('span.suave', { 'aria-hidden': 'true' }, '–'), fin, aula,
        h('button.pildora.pildora-sec.icono-solo', { type: 'button', 'aria-label': `Quitar la hora ${k + 1}`, on: { click: () => { s.bloques.splice(k, 1); cambio(); pintarMaterias(); } } }, '✕'));
      return fila;
    }
    function tarjetaSeccion(m, s, k) {
      const nom = h('input', { type: 'text', value: s.nombre, maxlength: 20, autocomplete: 'off', on: { input: () => { s.nombre = nom.value.trim() || String(k + 1).padStart(2, '0'); cambio(); } } });
      const prof = h('input', { type: 'text', value: s.profesor, maxlength: 80, autocomplete: 'off', placeholder: 'Opcional', on: { input: () => { s.profesor = prof.value.trim(); cambio(); } } });
      const pegar = h('textarea', { rows: 2, placeholder: 'Lu Mi 8:00-9:30 A-204', 'aria-label': `Horas de la sección ${s.nombre} escritas a mano` });
      const errPegar = h('p.estado-error.pequeno', { hidden: true });
      return h('div.seccion', { 'data-seccion': s.id },
        h('div.fila-seccion', {}, campo('Sección', nom), campo('Profesor', prof)),
        h('div.pila.bloques', {}, ...(s.bloques.length ? s.bloques.map((b, j) => filaBloque(m, s, b, j)) : [h('p.suave.pequeno', {}, 'Sin horas todavía.')])),
        h('div.acciones-fila', {},
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => {
            if (s.bloques.length >= MAX_BLOQUES) { avisar(`Como mucho ${MAX_BLOQUES} horas por sección.`); return; }
            const ult = s.bloques.at(-1); s.bloques.push(ult ? { ...ult, dia: Math.min(7, ult.dia + 2) } : { dia: 1, ini: 480, fin: 600, aula: '' }); cambio(); pintarMaterias();
          } } }, 'Añadir hora'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => {
            if (m.secciones.length >= MAX_SECCIONES) { avisar(`Como mucho ${MAX_SECCIONES} secciones por materia.`); return; }
            m.secciones.splice(k + 1, 0, { ...structuredClone(s), id: nuevoId('s'), nombre: String(m.secciones.length + 1).padStart(2, '0') }); cambio(); pintarMaterias();
          } } }, 'Duplicar'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { m.secciones.splice(k, 1); cambio(); pintarMaterias(); } } }, 'Quitar sección')),
        h('details.plegable.pegar-horas', {}, h('summary', {}, 'Escribir las horas'),
          h('div.pila', {}, h('p.suave.pequeno', {}, 'Una línea por grupo de días: «Lu Mi 8:00-9:30 A-204», «Martes y jueves 2 pm a 4 pm, aula B2».'), pegar, errPegar,
            h('button.pildora.pildora-sec', { type: 'button', on: { click: () => {
              const r = leerBloques(pegar.value);
              errPegar.hidden = !r.errores.length; errPegar.textContent = r.errores.join(' ');
              if (!r.bloques.length) return;
              s.bloques.push(...r.bloques.slice(0, MAX_BLOQUES - s.bloques.length)); cambio(); pintarMaterias();
              avisar(`${n(r.bloques.length)} ${r.bloques.length === 1 ? 'hora añadida' : 'horas añadidas'} a la sección ${s.nombre}.`);
            } } }, 'Añadir estas horas'))));
    }
    function tarjetaMateria(m) {
      const c = color(m.color);
      const punto = h('span.punto-color', { 'aria-hidden': 'true' }); punto.style.background = c.fondo; punto.style.borderColor = c.borde;
      const resumen = h('span', {}, m.nombre);
      const cuenta = h('span.suave.pequeno', {}, ` · ${m.secciones.length} ${m.secciones.length === 1 ? 'sección' : 'secciones'}`);
      const nom = h('input', { id: `nom-${m.id}`, type: 'text', value: m.nombre, maxlength: 80, autocomplete: 'off', list: 'cursos-horario', on: { input: () => { m.nombre = nom.value.trim() || m.nombre; resumen.textContent = m.nombre; cambio(); } } });
      const cod = h('input', { type: 'text', value: m.codigo, maxlength: 20, autocomplete: 'off', placeholder: 'Opcional', on: { input: () => { m.codigo = cod.value.trim(); cambio(); } } });
      const colores = h('div.colores', { role: 'radiogroup', 'aria-label': 'Color' }, ...COLORES.map((x) => {
        const b = h('button.color-op', { type: 'button', role: 'radio', 'aria-checked': String(x.id === m.color), 'aria-label': `Color ${x.id}`, on: { click: () => { m.color = x.id; cambio(); pintarMaterias(); } } });
        b.style.background = x.fondo; b.style.borderColor = x.borde; return b;
      }));
      const det = h('details.materia', { open: abiertas.has(m.id), on: { toggle: () => (det.open ? abiertas.add(m.id) : abiertas.delete(m.id)) } },
        h('summary', {}, punto, resumen, cuenta),
        h('div.pila', {},
          h('div.fila-seccion', {}, campo('Materia', nom), campo('Código', cod)),
          colores,
          ...m.secciones.map((s, k) => tarjetaSeccion(m, s, k)),
          h('div.acciones-fila', {},
            h('button.pildora.pildora-sec', { type: 'button', on: { click: () => {
              if (m.secciones.length >= MAX_SECCIONES) { avisar(`Como mucho ${MAX_SECCIONES} secciones por materia.`); return; }
              m.secciones.push(nuevaSeccion(m.secciones.length)); cambio(); pintarMaterias();
            } } }, 'Añadir sección'),
            h('button.pildora.pildora-peligro', { type: 'button', on: { click: async () => {
              if (!(await confirmar('Quitar la materia', `Se quitará «${m.nombre}» con sus secciones.`, { aceptar: 'Quitar', peligro: true }))) return;
              st.materias = st.materias.filter((x) => x !== m); if (st.fijada) delete st.fijada[m.id]; cambio(); pintarMaterias(); pintarFijado();
            } } }, 'Quitar materia'))));
      return det;
    }
    const datalist = h('datalist', { id: 'cursos-horario' });
    function pintarMaterias() {
      datalist.replaceChildren(...cursos().map((c) => h('option', { value: c.nombre })));
      listaMaterias.replaceChildren(...st.materias.map(tarjetaMateria));
      sinMaterias.hidden = st.materias.length > 0;
      const faltan = cursos().filter((c) => !st.materias.some((m) => m.nombre.toLowerCase() === c.nombre.toLowerCase()));
      bTraer.hidden = !faltan.length;
      pintarProfesores();
    }

    // ---------- 2. Preferencias ----------
    const P = () => st.prefs;
    const dias = h('div.dias-libres', { role: 'group', 'aria-label': 'Días que prefieres libres' }, ...DIAS.slice(0, 6).map((d) => {
      const i = h('input', { type: 'checkbox', id: `evitar-${d.n}`, checked: P().evitarDias.includes(d.n), on: { change: () => { P().evitarDias = DIAS.filter((x) => document.getElementById(`evitar-${x.n}`)?.checked).map((x) => x.n); cambio(); } } });
      return h('label.chip.opcion-check', { for: `evitar-${d.n}` }, i, h('span', {}, d.corto));
    }));
    const desde = h('input', { type: 'time', id: 'pref-desde', value: P().desde != null ? aHora(P().desde) : '', on: { change: () => { P().desde = aMinutos(desde.value); cambio(); } } });
    const hasta = h('input', { type: 'time', id: 'pref-hasta', value: P().hasta != null ? aHora(P().hasta) : '', on: { change: () => { P().hasta = aMinutos(hasta.value); cambio(); } } });
    const chk = (id, texto, ayuda, clave) => { const i = h('input', { type: 'checkbox', id, checked: P()[clave], on: { change: () => { P()[clave] = i.checked; cambio(); } } }); return h('label.opcion-check', { for: id }, i, h('span', {}, texto, h('span.suave.pequeno.bloque', {}, ayuda))); };
    const listaProfes = h('div.pila', { id: 'pref-profesores' });
    function pintarProfesores() {
      const todos = [...new Set(st.materias.flatMap((m) => m.secciones.map((s) => s.profesor)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
      P().profesores = P().profesores.filter((p) => todos.includes(p));
      listaProfes.replaceChildren(...(todos.length ? todos.map((p, k) => { const i = h('input', { type: 'checkbox', id: `prof-${k}`, checked: P().profesores.includes(p), on: { change: () => { P().profesores = i.checked ? [...P().profesores, p] : P().profesores.filter((x) => x !== p); cambio(); } } }); return h('label.opcion-check', { for: `prof-${k}` }, i, h('span', {}, p)); })
        : [h('p.suave.pequeno', {}, 'Cuando pongas profesores en las secciones, podrás marcar tus preferidos.')]));
    }
    const prefs = h('div.grupo.pila-prefs', {},
      h('p.etiqueta', {}, 'Días que prefieres libres'), dias,
      h('div.fila-rango', {}, h('label.campo-mini', { for: 'pref-desde' }, h('span', {}, 'Sin clases antes de'), desde), h('label.campo-mini', { for: 'pref-hasta' }, h('span', {}, 'ni después de'), hasta)),
      chk('pref-huecos', 'Menos horas muertas', 'Prefiere clases seguidas, sin huecos largos entre ellas.', 'huecos'),
      chk('pref-compactar', 'Menos días en la universidad', 'Prefiere juntar las clases en menos días.', 'compactar'),
      h('details.plegable', {}, h('summary', {}, 'Profesores preferidos'), listaProfes));

    // ---------- 3. Opciones ----------
    const avisoViejas = h('p.suave.pequeno', { hidden: true }, 'Cambiaste los datos: vuelve a generar.');
    const avisosDatos = h('ul.avisos-datos', { id: 'avisos-datos' });
    const bGenerar = h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-generar', on: { click: generarYa } }, 'Generar horarios');
    const resumenOp = h('p.cifra', { id: 'resumen-opciones', 'aria-live': 'polite' });
    const zonaOpcion = h('div.pila', { id: 'zona-opcion' });
    const tablaComp = h('div.tabla-desliza', { id: 'comparar-opciones' });
    async function generarYa() {
      const av = revisarDatos(st.materias); avisosDatos.replaceChildren(...av.map((t) => h('li', {}, t)));
      const validas = st.materias.filter((m) => m.secciones.some((s) => s.bloques.length));
      if (!validas.length) { avisar('Añade al menos una materia con una sección y sus horas.'); return; }
      tarea?.abort(); tarea = new AbortController(); bGenerar.disabled = true; avisar('Buscando combinaciones…');
      const t0 = performance.now();
      try {
        res = await runOnce(WORKER, { materias: validas, prefs: st.prefs }, { signal: tarea.signal, name: 'horarios' });
        idx = 0; avisoViejas.hidden = true; avisar('');
        diag('horarios:generar', { modulo: 'horarios', exito: true, duracionMs: performance.now() - t0, materias: validas.length, total: res.total, truncado: res.truncado });
      } catch (e) {
        if (e.name !== 'AbortError') { avisar(`No se pudo generar: ${e.message}`); diag('horarios:generar', { modulo: 'horarios', exito: false, codigo: codigoDeError(e) }); }
        res = null;
      } finally { bGenerar.disabled = false; }
      pintarOpciones(validas);
    }
    function porQueNada(materias) {
      // Pares de materias en los que toda sección de una choca con toda sección de la otra.
      const pares = [];
      for (let i = 0; i < materias.length; i++) for (let j = i + 1; j < materias.length; j++) {
        const a = materias[i].secciones.filter((s) => s.bloques.length), b = materias[j].secciones.filter((s) => s.bloques.length);
        if (a.every((s) => b.every((t) => s.bloques.some((x) => t.bloques.some((y) => x.dia === y.dia && x.ini < y.fin && y.ini < x.fin))))) pares.push(`«${materias[i].nombre}» y «${materias[j].nombre}»`);
      }
      return pares.length ? `Siempre chocan: ${pares.join('; ')}. Añade otra sección a una de ellas o quita una.` : 'Las secciones se pisan entre varias materias a la vez. Prueba quitando una materia o añadiendo secciones.';
    }
    function pintarOpciones(validas = st.materias) {
      if (!res) { resumenOp.textContent = ''; zonaOpcion.replaceChildren(); tablaComp.replaceChildren(); return; }
      if (!res.total) {
        resumenOp.textContent = 'Ninguna combinación sin choques.';
        zonaOpcion.replaceChildren(h('p.estado-error', { id: 'sin-opciones' }, porQueNada(validas))); tablaComp.replaceChildren(); return;
      }
      resumenOp.textContent = `${n(res.total)} ${res.total === 1 ? 'horario' : 'horarios'} sin choques${res.total > res.opciones.length ? ` (aquí están los ${n(res.opciones.length)} mejores)` : ''}.`;
      const op = res.opciones[idx];
      const bloques = bloquesDe(st.materias, op.secciones);
      const av = textoAvisos(op.cifras);
      zonaOpcion.replaceChildren(
        res.truncado ? h('p.suave.pequeno', {}, `Hay muchísimas combinaciones: se revisaron ${n(res.revisadas)} y se muestran las mejores encontradas. Quita secciones que no te sirvan para revisar todas.`) : '',
        h('div.navegar-cambios', {},
          h('button.pildora.pildora-sec.icono-solo', { type: 'button', id: 'b-op-ant', 'aria-label': 'Opción anterior', disabled: idx === 0, on: { click: () => { idx--; pintarOpciones(validas); } } }, '‹'),
          h('span', { id: 'pos-opcion' }, `Opción ${idx + 1} de ${n(res.opciones.length)}`),
          h('button.pildora.pildora-sec.icono-solo', { type: 'button', id: 'b-op-sig', 'aria-label': 'Opción siguiente', disabled: idx === res.opciones.length - 1, on: { click: () => { idx++; pintarOpciones(validas); } } }, '›')),
        h('p', { id: 'cifras-opcion' }, textoCifras(op.cifras)), av ? h('p.aviso-corrector.pequeno', {}, av) : '',
        vistaSemana(bloques, { id: 'semana-opcion' }),
        h('button.pildora.pildora-prim.ancho', { type: 'button', id: 'b-fijar', on: { click: () => {
          st.fijada = { ...op.secciones }; guardarYa(); pintarFijado();
          avisar('Horario fijado. Abajo lo puedes exportar.'); document.getElementById('t-fijado')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } } }, 'Fijar este horario'));
      // Comparar: las primeras opciones lado a lado en cifras; tocar una la muestra.
      const filas = res.opciones.slice(0, 8);
      tablaComp.replaceChildren(h('table.comparar-opciones', {},
        h('caption.suave.pequeno', {}, 'Compara las mejores opciones. Toca una para verla.'),
        h('thead', {}, h('tr', {}, ...['Opción', 'Días', 'Huecos', 'Horario', 'Avisos'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ...filas.map((o, k) => h('tr', { 'aria-current': k === idx ? 'true' : null },
          h('td', {}, h('button.enlace.enlace-boton', { type: 'button', on: { click: () => { idx = k; pintarOpciones(validas); document.getElementById('zona-opcion')?.scrollIntoView({ block: 'start' }); } } }, String(k + 1))),
          h('td', {}, String(o.cifras.dias)), h('td', {}, o.cifras.huecos ? duracion(o.cifras.huecos) : '—'),
          h('td', {}, `${horaCorta(o.cifras.temprano)}–${horaCorta(o.cifras.tarde)}`),
          h('td', {}, o.cifras.enDiasEvitados + o.cifras.fueraDeHora ? String(o.cifras.enDiasEvitados + o.cifras.fueraDeHora) : '—'))))));
    }

    // ---------- 4. Horario fijado y exportar ----------
    const zonaFijado = h('div.pila', { id: 'zona-fijado' });
    const resultado = h('div', { id: 'resultado-horario', hidden: true });
    const tituloHorario = () => `Horario${st.semestre.inicio ? ` — ${st.semestre.inicio.slice(0, 4)}` : ''}`;
    const pie = () => { const p = ajustes()?.perfil || {}; return [p.nombre, p.universidad, p.carrera].filter(Boolean).join(' · ') || 'Hecho con Mi Uni'; };
    const base = () => `Horario${st.semestre.inicio ? ` ${st.semestre.inicio}` : ''}`;
    async function exportar(tipo) {
      const bloques = bloquesDe(st.materias, st.fijada);
      if (!bloques.length) return;
      const t0 = performance.now();
      try {
        let blob, nombre, titulo, cifra, nota, mime;
        if (tipo === 'png') { blob = await crearPng(bloques, { titulo: tituloHorario(), pie: pie() }); nombre = `${base()}.png`; titulo = 'Imagen lista'; cifra = '2000 × 1360 px'; mime = 'image/png'; nota = 'Para el fondo de pantalla o para mandarla por WhatsApp.'; }
        else if (tipo === 'pdf') { blob = new Blob([await crearHorarioPdf(bloques, { papel: ajustes()?.formato?.papel || 'carta', titulo: tituloHorario(), pie: pie() })], { type: 'application/pdf' }); nombre = `${base()}.pdf`; titulo = 'PDF listo'; cifra = '1 página'; mime = 'application/pdf'; nota = 'Apaisado, en tu papel de Ajustes, vectorial (nítido al imprimir).'; }
        else {
          blob = new Blob([crearIcs(bloques, st.semestre, { nombre: tituloHorario() })], { type: 'text/calendar' }); nombre = `${base()}.ics`; titulo = 'Calendario listo'; mime = 'text/calendar';
          const ev = new Set(bloques.map((b) => `${b.materiaId}-${b.dia}-${b.ini}`)).size; cifra = `${ev} ${ev === 1 ? 'clase semanal' : 'clases semanales'}`;
          nota = `Se repiten cada semana del ${st.semestre.inicio} al ${st.semestre.fin}, hora de Santo Domingo. Ábrelo con Calendario (iPhone) o impórtalo en Google Calendar.`;
        }
        ventanaResultado(resultado, { id: `horario-${tipo}`, blob, nombre, cifra, titulo, tipo: mime, nota, origen: 'horarios', avisar });
        diag('horarios:exportar', { modulo: 'horarios', exito: true, formato: tipo, bytes: blob.size, duracionMs: performance.now() - t0 });
      } catch (e) {
        avisar(e.message); diag('horarios:exportar', { modulo: 'horarios', exito: false, formato: tipo, codigo: codigoDeError(e) });
        if (e.code === 'SIN_FECHAS') document.getElementById('sem-inicio')?.focus();
      }
    }
    function pintarFijado() {
      const bloques = st.fijada ? bloquesDe(st.materias, st.fijada) : [];
      if (!bloques.length) { zonaFijado.replaceChildren(h('p.suave', {}, 'Cuando fijes una opción, aparecerá aquí para exportarla.')); resultado.hidden = true; return; }
      const ini = h('input', { type: 'date', id: 'sem-inicio', value: st.semestre.inicio, on: { change: () => { st.semestre.inicio = ini.value; guardarYa(); } } });
      const fin = h('input', { type: 'date', id: 'sem-fin', value: st.semestre.fin, on: { change: () => { st.semestre.fin = fin.value; guardarYa(); } } });
      zonaFijado.replaceChildren(
        vistaSemana(bloques, { id: 'semana-fijada' }),
        h('div.grupo', {}, h('p.etiqueta', {}, 'Fechas del semestre (para el calendario)'),
          h('div.fila-rango', {}, h('label.campo-mini', { for: 'sem-inicio' }, h('span', {}, 'Empieza'), ini), h('label.campo-mini', { for: 'sem-fin' }, h('span', {}, 'Termina'), fin))),
        h('div.acciones-fila', {},
          h('button.pildora.pildora-prim', { type: 'button', id: 'b-png', on: { click: () => exportar('png') } }, 'Imagen (PNG)'),
          h('button.pildora.pildora-sec', { type: 'button', id: 'b-pdf', on: { click: () => exportar('pdf') } }, 'PDF'),
          h('button.pildora.pildora-sec', { type: 'button', id: 'b-ics', on: { click: () => exportar('ics') } }, 'Calendario (.ics)')),
        h('div.acciones-fila', {},
          h('button.pildora.pildora-sec', { type: 'button', id: 'b-guardar-horario', on: { click: guardarTodo } }, 'Guardar en un proyecto'),
          h('button.pildora.pildora-sec', { type: 'button', on: { click: () => { st.fijada = null; guardarYa(); pintarFijado(); avisar('Se soltó el horario fijado.'); } } }, 'Soltar')));
    }
    async function guardarTodo() {
      const bloques = bloquesDe(st.materias, st.fijada);
      try {
        const datos = new Blob([JSON.stringify({ formato: 'mi-uni-horario-1', ...st }, null, 1)], { type: 'application/json' });
        const pdf = new Blob([await crearHorarioPdf(bloques, { papel: ajustes()?.formato?.papel || 'carta', titulo: tituloHorario(), pie: pie() })], { type: 'application/pdf' });
        const png = await crearPng(bloques, { titulo: tituloHorario(), pie: pie() });
        const blobs = [datos, pdf, png], nombres = [`${base()} (datos).json`, `${base()}.pdf`, `${base()}.png`], tipos = ['horario', 'documento', 'imagen'];
        if (st.semestre.inicio && st.semestre.fin) { blobs.push(new Blob([crearIcs(bloques, st.semestre, { nombre: tituloHorario() })], { type: 'text/calendar' })); nombres.push(`${base()}.ics`); tipos.push('documento'); }
        const m = await guardarEnProyectoUI(blobs, nombres, { origen: 'horarios', tipo: tipos }); if (m) avisar(m);
      } catch (e) { avisar(`No se pudo guardar: ${e.message}`); }
    }

    // ---------- Datos: compartir con compañeros / otro semestre ----------
    const bExportarDatos = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => {
      const b = new Blob([JSON.stringify({ formato: 'mi-uni-horario-1', ...st }, null, 1)], { type: 'application/json' });
      ventanaResultado(resultado, { id: 'horario-json', blob: b, nombre: 'Materias y secciones.json', cifra: `${n(st.materias.length)} ${st.materias.length === 1 ? 'materia' : 'materias'}`, titulo: 'Datos listos', tipo: 'application/json', nota: 'Pásaselo a un compañero: lo abre en su Mi Uni con «Importar datos».', origen: 'horarios', avisar });
    } } }, 'Exportar datos');
    const bImportarDatos = h('button.pildora.pildora-sec', { type: 'button', id: 'b-importar-horario', on: { click: async () => {
      const [f] = await elegirArchivos({ accept: '.json,application/json' }); if (!f) return;
      let nuevo; try { nuevo = normalizar(JSON.parse(await f.text())); } catch { avisar('Ese archivo no son datos de horario de Mi Uni.'); return; }
      if (!nuevo.materias.length) { avisar('Ese archivo no trae materias.'); return; }
      if (st.materias.length && !(await confirmar('Importar datos', `Se reemplazarán tus ${st.materias.length} materias por las ${nuevo.materias.length} del archivo.`, { aceptar: 'Reemplazar' }))) return;
      st = nuevo; res = null; await guardarYa(); pintarMaterias(); pintarOpciones(); pintarFijado();
      avisar(`${n(st.materias.length)} ${st.materias.length === 1 ? 'materia importada' : 'materias importadas'}.`);
    } } }, 'Importar datos');

    zona.append(
      h('h1.par', {}, 'Horarios. ', h('span.suave', {}, 'Arma tu semestre sin choques.')),
      h('h2.titulo-seccion', {}, '1. Tus materias'), sinMaterias, listaMaterias, datalist,
      h('div.acciones-fila', {}, bAnadirMateria, bTraer),
      h('h2.titulo-seccion', {}, '2. Tus preferencias'), prefs,
      h('h2.titulo-seccion', {}, '3. Las opciones'), avisosDatos, bGenerar, avisoViejas, resumenOp, zonaOpcion, tablaComp,
      h('h2.titulo-seccion', { id: 't-fijado' }, '4. Tu horario'), zonaFijado, resultado,
      h('details.plegable', {}, h('summary', {}, 'Compartir o reutilizar los datos'),
        h('div.pila', {}, h('p.suave.pequeno', {}, 'Las materias se guardan solas en este navegador y entran en tus copias de seguridad. Para pasárselas a un compañero o empezar otro semestre, exporta o importa un archivo.'),
          h('div.acciones-fila', {}, bExportarDatos, bImportarDatos))),
      h('div.estado-fijo', {}, estado));
    pintarMaterias(); pintarFijado();
  },
};
