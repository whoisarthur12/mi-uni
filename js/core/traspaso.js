// Flujos conectados (CONTEXT §10): un módulo deja archivos en el núcleo y abre otro, que los recoge al montarse.
// Los módulos no se conocen entre sí: solo comparten este buzón de una plaza, en memoria (nada se guarda ni sale
// del dispositivo) y con caducidad, para que un archivo viejo no aparezca por sorpresa.
const CADUCA_MS = 5 * 60 * 1000;
let buzon = null;

/** Deja `archivos` (File o Blob con nombre) para `destino` (id del módulo) y navega a él. */
export function enviarA(destino, archivos, { origen = '' } = {}) {
  buzon = { destino, origen, archivos: [...archivos], t: Date.now() };
  location.hash = `#/m/${destino}`;
}

/** Lo que dejaron para `destino`, o null. Se vacía al recogerlo. */
export function recoger(destino) {
  const b = buzon;
  if (!b || b.destino !== destino) return null;
  buzon = null;
  return Date.now() - b.t > CADUCA_MS ? null : { archivos: b.archivos, origen: b.origen };
}

/** Destinos que se ofrecen tras crear un PDF (sin el propio módulo de origen). */
export const SEGUIR_PDF = [
  { destino: 'compresor', etiqueta: 'Comprimir' },
  { destino: 'unir', etiqueta: 'Unir con otro PDF' },
];
