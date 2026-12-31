// SVG (texto) → PNG a `escala`×, dibujándolo como imagen en un canvas (img-src blob: lo permite la CSP).
// Lo usan Gráficos y Diagramas: lo que se ve en la vista previa es lo que se exporta.
export async function svgAPng(svg, ancho, alto, escala = 2) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement('canvas'); cv.width = Math.round(ancho * escala); cv.height = Math.round(alto * escala);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('El navegador no pudo crear el PNG.'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

/** Copia un PNG al portapapeles. Safari exige crear el ClipboardItem dentro del toque, con la imagen como promesa. */
export function copiarPng(promesaBlob) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return Promise.reject(Object.assign(new Error('sin portapapeles'), { code: 'SIN_PORTAPAPELES' }));
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': promesaBlob })]);
}
