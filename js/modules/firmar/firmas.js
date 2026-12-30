// Firmas guardadas en ESTE dispositivo (CONTEXT §9.3: «guardarla localmente»). IndexedDB, almacén `ajustes`, clave
// `firmas`: [{ id, png: Blob, ancho, alto, creada }]. No salen del teléfono y no entran en la copia completa
// (backup.js solo lleva perfil, ajustes y proyectos): una firma es un dato sensible y se vuelve a dibujar en segundos.
import { leer, escribir } from '../../core/db.js';

export const MAX_FIRMAS = 5;
const CLAVE = 'firmas';

export async function listarFirmas() {
  try { return (await leer('ajustes', CLAVE)) || []; } catch { return []; }
}

/** Guarda una firma (Blob PNG). Si ya hay MAX_FIRMAS, se borra la más antigua. Devuelve la lista nueva. */
export async function guardarFirma(png, { ancho, alto }) {
  const lista = await listarFirmas();
  const nueva = { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, png, ancho, alto, creada: new Date().toISOString() };
  const out = [nueva, ...lista].slice(0, MAX_FIRMAS);
  await escribir('ajustes', CLAVE, out);
  return out;
}

export async function borrarFirma(id) {
  const out = (await listarFirmas()).filter((f) => f.id !== id);
  await escribir('ajustes', CLAVE, out);
  return out;
}
