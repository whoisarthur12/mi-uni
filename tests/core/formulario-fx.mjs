// Formulario AcroForm de prueba (2 páginas, 8 campos de todos los tipos), compartido por formulario.test.mjs y
// bloque11.e2e.cjs. L = @cantoo/pdf-lib ya importado.
export async function formularioDePrueba(L) {
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  const p1 = d.addPage([612, 792]); const p2 = d.addPage([612, 792]);
  p1.drawText('Solicitud de beca', { x: 50, y: 740, size: 18, font: f });
  const form = d.getForm();
  const t = form.createTextField('datos.nombre_completo'); t.addToPage(p1, { x: 50, y: 680, width: 300, height: 24 });
  const m = form.createTextField('motivo'); m.enableMultiline(); m.addToPage(p1, { x: 50, y: 560, width: 400, height: 90 });
  const mat = form.createTextField('matricula'); mat.setMaxLength(8); mat.addToPage(p1, { x: 50, y: 520, width: 120, height: 24 });
  const c = form.createCheckBox('acepto_bases'); c.addToPage(p2, { x: 50, y: 700, width: 18, height: 18 });
  const r = form.createRadioGroup('turno'); for (const [o, x] of [['Mañana', 50], ['Tarde', 150], ['Noche', 250]]) r.addOptionToPage(o, p2, { x, y: 640, width: 16, height: 16 });
  const dd = form.createDropdown('carrera'); dd.addOptions(['Derecho', 'Medicina', 'Ingeniería']); dd.addToPage(p2, { x: 50, y: 580, width: 200, height: 24 });
  const ol = form.createOptionList('idiomas'); ol.addOptions(['Español', 'Inglés', 'Francés']); ol.enableMultiselect(); ol.addToPage(p2, { x: 50, y: 480, width: 200, height: 70 });
  const ro = form.createTextField('codigo_interno'); ro.setText('X-1'); ro.enableReadOnly(); ro.addToPage(p2, { x: 50, y: 440, width: 120, height: 24 });
  return d.save();
}

/** PDF con /AcroForm que solo trae XFA (sin campos AcroForm), como los de Adobe LiveCycle. */
export async function formularioXfa(L) {
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  d.addPage([612, 792]).drawText('Formulario XFA de prueba', { x: 50, y: 740, size: 16, font: f });
  const xfa = d.context.stream('<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/"><template/></xdp:xdp>');
  d.catalog.set(L.PDFName.of('AcroForm'), d.context.obj({ Fields: [], XFA: d.context.register(xfa) }));
  return d.save();
}

/** PDF sin formulario. */
export async function sinFormulario(L) {
  const d = await L.PDFDocument.create(); const f = await d.embedFont(L.StandardFonts.Helvetica);
  d.addPage([612, 792]).drawText('Carta sin campos', { x: 50, y: 740, size: 16, font: f });
  return d.save();
}
