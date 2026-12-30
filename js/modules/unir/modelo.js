// Operaciones sobre la lista de páginas de «Unir y ordenar PDF». Lógica pura: no tocan la lista original
// (devuelven otra) y se prueban en Node (tests/core/unir.test.mjs).
// Página: { k (clave única), doc, indice (0…), giro (0, 90, 180, 270: lo que se añade al giro original) }.
export const MAX_ARCHIVOS = 20;
const nueva = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Mueve las seleccionadas una posición (dir -1 antes, +1 después), como bloque: no saltan unas sobre otras. */
export function mover(paginas, sel, dir) {
  const r = paginas.slice();
  const orden = dir < 0 ? r.map((_, i) => i) : r.map((_, i) => r.length - 1 - i);
  for (const i of orden) {
    const j = i + dir;
    if (!sel.has(r[i].k) || j < 0 || j >= r.length || sel.has(r[j].k)) continue;
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Lleva las seleccionadas (en su orden) antes o después de la página con clave `k`. */
export function moverA(paginas, sel, k, lado = 'antes') {
  if (sel.has(k)) return paginas.slice();
  const movidas = paginas.filter((p) => sel.has(p.k));
  const resto = paginas.filter((p) => !sel.has(p.k));
  const i = resto.findIndex((p) => p.k === k);
  if (i < 0 || !movidas.length) return paginas.slice();
  resto.splice(lado === 'despues' ? i + 1 : i, 0, ...movidas);
  return resto;
}

/** Gira 90° a la derecha las seleccionadas. */
export const girar = (paginas, sel, grados = 90) => paginas.map((p) => (sel.has(p.k) ? { ...p, giro: (((p.giro + grados) % 360) + 360) % 360 } : p));

/** Pone una copia justo después de cada seleccionada. Devuelve { paginas, nuevas: Set de claves de las copias }. */
export function duplicar(paginas, sel) {
  const nuevas = new Set(); const r = [];
  for (const p of paginas) { r.push(p); if (sel.has(p.k)) { const c = { ...p, k: nueva() }; nuevas.add(c.k); r.push(c); } }
  return { paginas: r, nuevas };
}

export const quitar = (paginas, sel) => paginas.filter((p) => !sel.has(p.k));

/** «página 3 de tesis.pdf» (con varios PDF, también la letra: «A, página 3 de tesis.pdf»). */
export const etiquetaPagina = (p, archivo, conLetra) => `${conLetra ? `${archivo.letra}, ` : ''}página ${p.indice + 1} de ${archivo.nombre}`;

/** Nombre del PDF nuevo a partir de los originales que aporta páginas. */
export function nombreSalida(nombres, soloSeleccion = false) {
  const base = String(nombres[0] || 'documento').replace(/\.pdf$/i, '').slice(0, 80);
  if (soloSeleccion) return `${base} (páginas elegidas).pdf`;
  return nombres.length > 1 ? `${base} (unido).pdf` : `${base} (ordenado).pdf`;
}
