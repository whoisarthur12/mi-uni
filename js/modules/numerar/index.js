// Numerar páginas (Caja PDF, CONTEXT §9.3): posición, formato «Página X de Y», número inicial y omitir la portada.
import { h } from '../../core/dom.js';
import { FORMATOS, POSICIONES } from '../../engines/pdf/estampar.js';
import { herramientaEstampar } from '../estampar/comun.js';

const NOMBRE_POSICION = {
  'abajo-centro': 'Abajo, en el centro', 'abajo-derecha': 'Abajo, a la derecha', 'abajo-izquierda': 'Abajo, a la izquierda',
  'arriba-centro': 'Arriba, en el centro', 'arriba-derecha': 'Arriba, a la derecha', 'arriba-izquierda': 'Arriba, a la izquierda',
};
const TAMANOS = { 9: 'Pequeño', 11: 'Normal', 14: 'Grande' };

export default herramientaEstampar({
  id: 'numerar', titulo: 'Numerar páginas', sufijo: 'numerado', boton: 'Numerar páginas',
  opciones(alCambiar) {
    const sel = (id, opciones, valor) => h('select', { id, on: { change: alCambiar } }, ...Object.entries(opciones).map(([v, t]) => h('option', { value: v, selected: v === valor }, t)));
    const inFormato = sel('formato-num', Object.fromEntries(Object.entries(FORMATOS).map(([k, f]) => [k, f.etiqueta])), 'pagina-n-de-t');
    const inPos = sel('posicion-num', Object.fromEntries(POSICIONES.map((p) => [p, NOMBRE_POSICION[p]])), 'abajo-centro');
    const inTam = sel('tam-num', TAMANOS, '11');
    const inInicio = h('input', { id: 'inicio-num', type: 'number', inputmode: 'numeric', min: '0', max: '9999', value: '1', on: { input: alCambiar } });
    const inPortada = h('input', { id: 'portada-num', type: 'checkbox', on: { change: alCambiar } });
    const campo = (id, etiqueta, control, ayuda) => h('label.campo', { for: id }, h('span', {}, etiqueta), control, ayuda ? h('span.suave.pequeno', {}, ayuda) : '');
    return {
      nodo: h('div.pila', {},
        campo('formato-num', 'Cómo se escribe', inFormato),
        campo('posicion-num', 'Dónde va', inPos),
        campo('tam-num', 'Tamaño', inTam),
        campo('inicio-num', 'La primera página es la número', inInicio, 'Para que la página siguiente a la portada sea la 1, pon 0 y marca la casilla de abajo.'),
        h('label.opcion-check', { for: 'portada-num' }, inPortada, h('span', {}, 'Sin número en la primera página (portada)'))),
      leer(st) {
        const inicio = Number(inInicio.value);
        if (!Number.isInteger(inicio) || inicio < 0 || inicio > 9999) return { error: 'El primer número tiene que ser un número entero entre 0 y 9999.' };
        if (st.paginas === 1 && inPortada.checked) return { error: 'El PDF tiene una sola página: si no numeras la portada, no queda nada que numerar.' };
        return { numeros: { formato: inFormato.value, posicion: inPos.value, tam: Number(inTam.value), inicio, omitirPrimera: inPortada.checked } };
      },
      paginaPrevia: (st) => (st.paginas > 1 ? 1 : 0),
    };
  },
});
