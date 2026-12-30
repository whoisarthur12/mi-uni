// Marca de agua (Caja PDF, CONTEXT §9.3): texto o imagen, opacidad, giro y mosaico.
import { h } from '../../core/dom.js';
import { elegirArchivos } from '../../core/files.js';
import { herramientaEstampar } from '../estampar/comun.js';

const MAX_IMAGEN = 15e6;

export default herramientaEstampar({
  id: 'marca', titulo: 'Marca de agua', sufijo: 'con marca de agua', boton: 'Poner la marca de agua',
  opciones(alCambiar) {
    let imagen = null;
    const radio = (valor, texto, marcado) => h('label.opcion', {}, h('input', { type: 'radio', name: 'tipo-marca', value: valor, checked: marcado, on: { change: alCambiar } }), h('span', {}, h('span.opcion-titulo', {}, texto)));
    const inTexto = h('input', { id: 'texto-marca', type: 'text', value: 'BORRADOR', maxlength: '60', autocomplete: 'off', on: { input: alCambiar } });
    const nombreImagen = h('span.suave.pequeno', { id: 'imagen-marca' }, 'Ninguna imagen elegida.');
    const bImagen = h('button.pildora.pildora-sec', { type: 'button', on: { click: async () => {
      const [f] = await elegirArchivos({ accept: 'image/png,image/jpeg,.png,.jpg,.jpeg' });
      if (!f) return;
      if (f.size > MAX_IMAGEN) { nombreImagen.textContent = 'La imagen pesa más de 15 MB; usa una más pequeña.'; imagen = null; alCambiar(); return; }
      imagen = f; nombreImagen.textContent = f.name; alCambiar();
    } } }, 'Elegir imagen (PNG o JPG)');
    const campoTexto = h('label.campo', { for: 'texto-marca' }, h('span', {}, 'Texto'), inTexto);
    const campoImagen = h('div.pila', { hidden: true }, bImagen, nombreImagen);
    const inOpac = h('input', { id: 'opacidad-marca', type: 'range', min: '5', max: '100', step: '5', value: '25', on: { input: () => { valOpac.textContent = `${inOpac.value} %`; alCambiar(); } } });
    const valOpac = h('span.suave.pequeno', {}, '25 %');
    const inAngulo = h('select', { id: 'angulo-marca', on: { change: alCambiar } }, h('option', { value: '45', selected: true }, 'En diagonal'), h('option', { value: '0' }, 'Horizontal'), h('option', { value: '90' }, 'Vertical'));
    const inMosaico = h('input', { id: 'mosaico-marca', type: 'checkbox', on: { change: alCambiar } });
    const grupo = h('div.opciones', { role: 'radiogroup', 'aria-labelledby': 't-tipo-marca' }, radio('texto', 'Texto', true), radio('imagen', 'Imagen (un logo, un sello)', false));
    const tipo = () => grupo.querySelector('input:checked')?.value || 'texto';
    return {
      nodo: h('div.pila', {},
        h('h2.titulo-seccion', { id: 't-tipo-marca' }, '¿Qué quieres poner?'), grupo, campoTexto, campoImagen,
        h('label.campo', { for: 'opacidad-marca' }, h('span', {}, 'Opacidad'), inOpac, valOpac),
        h('label.campo', { for: 'angulo-marca' }, h('span', {}, 'Dirección'), inAngulo),
        h('label.opcion-check', { for: 'mosaico-marca' }, inMosaico, h('span', {}, 'Repetir por toda la página (mosaico)'))),
      leer() {
        const esImagen = tipo() === 'imagen';
        campoTexto.hidden = esImagen; campoImagen.hidden = !esImagen;
        const base = { opacidad: Number(inOpac.value) / 100, angulo: Number(inAngulo.value), mosaico: inMosaico.checked };
        if (esImagen) return imagen ? { marca: base, imagen } : { error: 'Elige una imagen PNG o JPG.' };
        const texto = inTexto.value.trim();
        if (!texto) return { error: 'Escribe el texto de la marca de agua.' };
        return { marca: { ...base, texto } };
      },
    };
  },
});
