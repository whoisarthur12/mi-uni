// Diálogos accesibles con <dialog> (foco atrapado y Esc nativos): confirmar, pedir texto o contraseña.
// Cerrar con Esc o fuera de los botones cuenta como «Cancelar» (nunca como aceptar).
import { h } from './dom.js';

function abrir({ titulo, texto, campo, aceptar = 'Aceptar', cancelar = 'Cancelar', peligro = false }) {
  return new Promise((resolve) => {
    const entrada = campo ? h('input', { type: campo.tipo || 'text', value: campo.valor || '', autocomplete: campo.autocomplete || 'off', 'aria-label': campo.etiqueta || titulo, maxlength: campo.max || '120', required: !!campo.requerido }) : null;
    const error = h('p.dialogo-error', { role: 'alert', hidden: true });
    const bOk = h('button.pildora.pildora-prim', { type: 'submit', value: 'ok' }, aceptar);
    const bNo = h('button.pildora.pildora-sec', { type: 'button', on: { click: () => d.close('no') } }, cancelar);
    if (peligro) bOk.classList.add('pildora-peligro');
    const form = h('form.dialogo-cuerpo', { method: 'dialog', novalidate: true },
      h('h2.dialogo-titulo', { id: 'dlg-t' }, titulo),
      texto ? h('p.suave', { id: 'dlg-d' }, texto) : '',
      entrada ? h('label.campo', {}, h('span', {}, campo.etiqueta || ''), entrada) : '',
      error,
      h('div.acciones', {}, bOk, bNo),
    );
    const d = h('dialog.dialogo', { 'aria-labelledby': 'dlg-t', 'aria-describedby': texto ? 'dlg-d' : null }, form);
    form.addEventListener('submit', (e) => {
      if (entrada && campo.requerido && !entrada.value.trim()) { e.preventDefault(); error.textContent = campo.mensajeVacio || 'Este campo no puede quedar vacío.'; error.hidden = false; entrada.focus(); }
    });
    d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; d.remove(); resolve(entrada ? (ok ? entrada.value : null) : ok); });
    document.body.append(d);
    d.showModal();
    (entrada || bOk).focus();
  });
}

/** true solo si el usuario pulsa el botón de aceptar. */
export const confirmar = (titulo, texto, opciones = {}) => abrir({ titulo, texto, ...opciones });
/** Texto escrito, o null si cancela. */
export const pedirTexto = (titulo, campo, opciones = {}) => abrir({ titulo, campo: { requerido: true, ...campo }, ...opciones });

/**
 * Formulario de varios campos en un diálogo. campos: [{ clave, etiqueta, tipo: 'text'|'select', opciones?: [[valor, texto]],
 * valor?, requerido?, mensajeVacio?, max? }]. Devuelve { clave: valor } o null si cancela.
 */
export function formulario(titulo, campos, { aceptar = 'Guardar', cancelar = 'Cancelar', texto } = {}) {
  return new Promise((resolve) => {
    const error = h('p.dialogo-error', { role: 'alert', hidden: true });
    const entradas = campos.map((c, i) => {
      const id = `dlg-c${i}`;
      const el = c.tipo === 'select'
        ? h('select', { id }, ...c.opciones.map(([v, t]) => h('option', { value: v, selected: String(c.valor ?? '') === v }, t)))
        : h('input', { id, type: 'text', value: c.valor || '', autocomplete: 'off', maxlength: c.max || '120' });
      return { c, el, campo: h('label.campo', { for: id }, h('span', {}, c.etiqueta), el) };
    });
    const form = h('form.dialogo-cuerpo', { method: 'dialog', novalidate: true },
      h('h2.dialogo-titulo', { id: 'dlg-t' }, titulo),
      texto ? h('p.suave', { id: 'dlg-d' }, texto) : '',
      ...entradas.map((e) => e.campo),
      error,
      h('div.acciones', {}, h('button.pildora.pildora-prim', { type: 'submit', value: 'ok' }, aceptar),
        h('button.pildora.pildora-sec', { type: 'button', on: { click: () => d.close('no') } }, cancelar)),
    );
    const d = h('dialog.dialogo', { 'aria-labelledby': 'dlg-t', 'aria-describedby': texto ? 'dlg-d' : null }, form);
    form.addEventListener('submit', (e) => {
      const vacio = entradas.find(({ c, el }) => c.requerido && !el.value.trim());
      if (vacio) { e.preventDefault(); error.textContent = vacio.c.mensajeVacio || 'Este campo no puede quedar vacío.'; error.hidden = false; vacio.el.focus(); }
    });
    d.addEventListener('close', () => {
      const ok = d.returnValue === 'ok'; d.remove();
      resolve(ok ? Object.fromEntries(entradas.map(({ c, el }) => [c.clave, el.value])) : null);
    });
    document.body.append(d);
    d.showModal();
    entradas[0]?.el.focus();
  });
}
