// Apertura de un PDF para editar con las preguntas al usuario de ADR-010 (Caja PDF): permiso si tiene restricciones
// del propietario y contraseña si la pide. Nunca se salta ni se adivina. Devuelve la respuesta del worker
// ({ estado: 'ok', paginas, … }) con `password`, o null si no se pudo abrir (ya avisado).
import { confirmar, pedirTexto } from '../../core/dialogo.js';

export async function abrirParaEditar(editor, doc, file, { avisar }) {
  let password, permiso, r;
  for (;;) {
    r = await editor.abrir(doc, file, { password, permiso });
    if (r.necesita === 'permiso') {
      const ok = await confirmar('PDF con restricciones', `«${file.name}» tiene restricciones de su autor (por ejemplo, no permite modificarlo). ¿Es tuyo o tienes permiso para modificarlo? Si sigues, el PDF nuevo no conservará esas restricciones. El original no se modifica.`, { aceptar: 'Sí, tengo permiso', cancelar: 'No' });
      if (!ok) { avisar(`«${file.name}» no se añadió. Puedes verlo y leerlo, o pedir a quien lo creó una copia sin restricciones.`); return null; }
      permiso = true; continue;
    }
    if (r.necesita === 'contrasena') {
      const pw = await pedirTexto(r.incorrecta ? 'Contraseña incorrecta' : 'Este PDF tiene contraseña', { tipo: 'password', etiqueta: `Contraseña de «${file.name}»`, autocomplete: 'off', mensajeVacio: 'Escribe la contraseña.' }, { aceptar: 'Abrir' });
      if (pw == null) { avisar(`Sin la contraseña no se puede abrir «${file.name}».`); return null; }
      password = pw; continue;
    }
    break;
  }
  if (r.estado !== 'ok') { avisar(r.motivo || r.mensaje || `No se pudo abrir «${file.name}».`); return null; }
  return { ...r, password };
}
