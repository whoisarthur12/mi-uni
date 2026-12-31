// Abrir, guardar y compartir archivos (INSTRUCTIONS Fase 1, núcleo). Nada sale del dispositivo: «compartir»
// abre la hoja del sistema y es el usuario quien elige a dónde va el archivo.
//  - Abrir: selector del sistema o arrastrar y soltar (escritorio).
//  - Guardar: File System Access API si existe (Chromium de escritorio: elige carpeta y nombre); si no, la
//    descarga clásica (en iPhone abre «Guardar en Archivos»).
//  - Compartir: navigator.share con archivos, solo si el navegador dice que puede (iPhone y Android sí).
import { descargarBlob } from './dom.js';

/** Abre el selector de archivos. Devuelve un array de File (vacío si el usuario cancela, cuando se puede saber). */
export function elegirArchivos({ accept = '', multiple = false, capture = '' } = {}) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple, hidden: true });
    // capture «environment»: en el teléfono abre directo la cámara trasera; en el computador se ignora.
    if (capture) input.setAttribute('capture', capture);
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); }, { once: true });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); }, { once: true });
    document.body.append(input);
    input.click();
  });
}

/** ¿El archivo coincide con `accept` («application/pdf,.pdf»)? Vacío = cualquiera. */
export function aceptaArchivo(file, accept = '') {
  const reglas = accept.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!reglas.length) return true;
  const nombre = file.name.toLowerCase(), tipo = (file.type || '').toLowerCase();
  return reglas.some((r) => (r.startsWith('.') ? nombre.endsWith(r) : r.endsWith('/*') ? tipo.startsWith(r.slice(0, -1)) : tipo === r));
}

/**
 * Convierte `el` en zona para soltar archivos. alSoltar(files) recibe solo los que cumplen `accept`;
 * alRechazar(n) avisa cuántos no. Devuelve una función para quitar la zona.
 */
export function zonaSoltar(el, { accept = '', multiple = false, alSoltar, alRechazar } = {}) {
  let profundidad = 0;
  const conArchivos = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const on = {
    dragenter: (e) => { if (!conArchivos(e)) return; e.preventDefault(); if (profundidad++ === 0) el.classList.add('soltando'); },
    dragover: (e) => { if (!conArchivos(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; },
    dragleave: () => { if (profundidad > 0 && --profundidad === 0) el.classList.remove('soltando'); },
    drop: (e) => {
      if (!conArchivos(e)) return;
      e.preventDefault(); profundidad = 0; el.classList.remove('soltando');
      const todos = [...e.dataTransfer.files];
      const buenos = todos.filter((f) => aceptaArchivo(f, accept));
      if (buenos.length < todos.length) alRechazar?.(todos.length - buenos.length);
      if (buenos.length) alSoltar?.(multiple ? buenos : buenos.slice(0, 1));
    },
  };
  for (const [k, f] of Object.entries(on)) el.addEventListener(k, f);
  return () => { for (const [k, f] of Object.entries(on)) el.removeEventListener(k, f); el.classList.remove('soltando'); };
}

/** ¿Hay selector de «Guardar como» (File System Access API)? */
export const puedeElegirDondeGuardar = () => typeof self.showSaveFilePicker === 'function';

/**
 * Guarda un Blob. Devuelve 'guardado' (selector del sistema), 'descargado' (descarga clásica) o 'cancelado'.
 * Si el selector falla por otra razón (permiso, carpeta protegida), cae a la descarga clásica.
 */
export async function guardarArchivo(blob, nombre, { tipo = blob.type } = {}) {
  if (puedeElegirDondeGuardar()) {
    try {
      const ext = (/\.[a-z0-9]{1,8}$/i.exec(nombre) || [''])[0];
      const h = await self.showSaveFilePicker({ suggestedName: nombre, ...(tipo && ext ? { types: [{ description: ext.slice(1).toUpperCase(), accept: { [tipo]: [ext] } }] } : {}) });
      const w = await h.createWritable(); await w.write(blob); await w.close();
      return 'guardado';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado';
    }
  }
  descargarBlob(blob, nombre);
  return 'descargado';
}

/** ¿Se pueden compartir estos archivos con la hoja del sistema? */
export function puedeCompartir(archivos) {
  try { return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: archivos }); } catch { return false; }
}

/** Abre la hoja de compartir. Devuelve 'compartido', 'cancelado' o 'no-disponible'. */
export async function compartirArchivos(archivos, { titulo } = {}) {
  if (!puedeCompartir(archivos)) return 'no-disponible';
  try { await navigator.share({ files: archivos, ...(titulo ? { title: titulo } : {}) }); return 'compartido'; }
  catch (e) { return e?.name === 'AbortError' ? 'cancelado' : 'no-disponible'; }
}

/** Blob → File con nombre y tipo (para compartir). */
export const comoArchivo = (blob, nombre, tipo = blob.type) => new File([blob], nombre, { type: tipo || 'application/octet-stream' });
