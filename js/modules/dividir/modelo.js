// Lógica pura de «Dividir PDF» (CONTEXT §9.3): rangos «1-3, 5, 8-10», cada N páginas y nombres de las partes.
// Índices de página 0-based dentro; el usuario escribe y lee 1-based. Probado en Node (tests/core/dividir.test.mjs).
export const MAX_PARTES = 200;

/**
 * «1-3, 5, 8-10» → { partes: [[0,1,2],[4],[7,8,9]] } | { error }.
 * Acepta comas, punto y coma o espacios entre rangos; guiones -, – o —; «8-» = de la 8 al final; «-3» = de la 1 a la 3.
 */
export function leerRangos(texto, total) {
  const t = String(texto || '').trim().replace(/\s*([-–—])\s*/g, '$1'); // «3 - 4» = «3-4»
  if (!t) return { error: 'Escribe qué páginas van en cada parte, por ejemplo «1-3, 5, 8-10».' };
  const trozos = t.split(/[,;]+|\s+(?=\d)/).map((x) => x.replace(/\s+/g, '')).filter(Boolean);
  const partes = [];
  for (const tr of trozos) {
    const m = /^(\d*)[-–—](\d*)$/.exec(tr) || /^(\d+)()$/.exec(tr);
    if (!m) return { error: `No entiendo «${tr}». Usa números y guiones, por ejemplo «1-3, 5».` };
    const unico = !tr.match(/[-–—]/);
    const a = m[1] ? Number(m[1]) : 1;
    const b = unico ? a : (m[2] ? Number(m[2]) : total);
    if (a < 1 || b < 1) return { error: 'Las páginas empiezan en la 1.' };
    if (a > total || b > total) return { error: `La página ${Math.max(a, b)} no existe: el PDF tiene ${total}.` };
    if (a > b) return { error: `En «${tr}» el rango va al revés: escribe «${b}-${a}».` };
    partes.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
  }
  if (partes.length > MAX_PARTES) return { error: `Son demasiadas partes (máximo ${MAX_PARTES}).` };
  return { partes };
}

/** Cada N páginas: 10 páginas, N = 4 → [[0..3],[4..7],[8,9]]. */
export function cadaN(total, n) {
  const k = Math.floor(Number(n));
  if (!(k >= 1)) return { error: 'Escribe cuántas páginas lleva cada parte (1 o más).' };
  if (k >= total) return { error: `El PDF tiene ${total} ${total === 1 ? 'página' : 'páginas'}: con ${k} por parte saldría igual.` };
  const partes = [];
  for (let i = 0; i < total; i += k) partes.push(Array.from({ length: Math.min(k, total - i) }, (_, j) => i + j));
  if (partes.length > MAX_PARTES) return { error: `Saldrían ${partes.length} partes (máximo ${MAX_PARTES}). Pon más páginas por parte.` };
  return { partes };
}

/** [0,1,2] → «págs. 1-3»; [4] → «pág. 5»; [0,2] → «págs. 1, 3». */
export function describir(indices) {
  if (indices.length === 1) return `pág. ${indices[0] + 1}`;
  const seguidas = indices.every((x, i) => i === 0 || x === indices[i - 1] + 1);
  return seguidas ? `págs. ${indices[0] + 1}-${indices.at(-1) + 1}` : `págs. ${indices.map((x) => x + 1).join(', ')}`;
}

/** Nombres de las partes: «Tesis (parte 1 de 3, págs. 1-3).pdf». */
export function nombresPartes(nombre, partes) {
  const base = String(nombre || 'documento').replace(/\.pdf$/i, '').slice(0, 80);
  return partes.map((p, i) => `${base} (parte ${i + 1} de ${partes.length}, ${describir(p)}).pdf`);
}

/** MB escritos como en el Compresor («4,8» o «4.8») → bytes; null si no vale. Entre 0,05 y 2000 MB. */
export const leerMB = (t) => { const n = Number(String(t).replace(/\s|MB/gi, '').replace(',', '.')); return Number.isFinite(n) && n >= 0.05 && n <= 2000 ? Math.round(n * 1e6) : null; };
