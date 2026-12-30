// Estampar sobre páginas (Caja PDF, CONTEXT §9.3): números de página y marca de agua. Se usa dentro del worker
// editor (editor-worker.js) sobre páginas ya copiadas a un PDF nuevo; el original no se toca.
// Coordenadas «visuales»: (u, v) desde la esquina inferior izquierda de la página tal como se ve, con el giro (/Rotate)
// y la CropBox aplicados. aPagina() las lleva al sistema de la página. Las partes puras se prueban en Node
// (tests/core/estampar.test.mjs).

export const FORMATOS = {
  n: { texto: (n) => `${n}`, etiqueta: '3' },
  'pagina-n': { texto: (n) => `Página ${n}`, etiqueta: 'Página 3' },
  'pagina-n-de-t': { texto: (n, t) => `Página ${n} de ${t}`, etiqueta: 'Página 3 de 10' },
  'n-de-t': { texto: (n, t) => `${n} / ${t}`, etiqueta: '3 / 10' },
  guiones: { texto: (n) => `– ${n} –`, etiqueta: '– 3 –' },
};
export const POSICIONES = ['abajo-centro', 'abajo-derecha', 'abajo-izquierda', 'arriba-centro', 'arriba-derecha', 'arriba-izquierda'];

/**
 * Qué número lleva cada página. La primera página cuenta como `inicio`; con `omitirPrimera` no se le pone número
 * (pero cuenta). total = último número. Devuelve [{ indice, n }] solo de las páginas que llevan número.
 */
export function planNumeros(paginas, { inicio = 1, omitirPrimera = false } = {}) {
  const out = [];
  for (let i = 0; i < paginas; i++) if (!(omitirPrimera && i === 0)) out.push({ indice: i, n: inicio + i });
  return { numeros: out, total: inicio + paginas - 1 };
}

/** Caja visible: CropBox (o MediaBox) y giro normalizado a 0/90/180/270. W×H es el tamaño tal como se ve. */
export function cajaVisual(box, giro) {
  const r = ((Math.round(giro / 90) * 90) % 360 + 360) % 360;
  return { ...box, r, W: r % 180 ? box.height : box.width, H: r % 180 ? box.width : box.height };
}

/** (u, v) visual → (x, y) de la página. */
export function aPagina(c, u, v) {
  const { x, y, width: w, height: h, r } = c;
  if (r === 90) return { x: x + w - v, y: y + u };
  if (r === 180) return { x: x + w - u, y: y + h - v };
  if (r === 270) return { x: x + v, y: y + h - u };
  return { x: x + u, y: y + v };
}

/** Origen (línea base, izquierda) en visual de un texto de ancho `tw` y alto `th` centrado en (cu, cv) y girado `a`°. */
export function origenCentrado(cu, cv, tw, th, a) {
  const t = (a * Math.PI) / 180; const cos = Math.cos(t); const sin = Math.sin(t);
  const dx = tw / 2; const dy = th / 2;
  return { u: cu - (dx * cos - dy * sin), v: cv - (dx * sin + dy * cos) };
}

/** Posición visual (origen del texto, sin giro) de un número de ancho tw y tamaño `tam` según `posicion`. */
export function sitioNumero(c, posicion, tw, tam, margen = 36) {
  const [vert, hor] = posicion.split('-');
  const u = hor === 'izquierda' ? margen : hor === 'derecha' ? c.W - margen - tw : (c.W - tw) / 2;
  const v = vert === 'arriba' ? c.H - margen * 0.8 - tam * 0.72 : margen * 0.8;
  return { u, v };
}

/**
 * Caracteres que la fuente estándar (WinAnsi) no puede escribir; [] si todo vale. @cantoo/pdf-lib no falla con ellos:
 * los cambia en silencio por «?» (medido), así que se comprueba antes con la codificación de la fuente.
 */
export function caracteresInvalidos(font, texto) {
  const enc = font.embedder?.encoding;
  const malos = new Set();
  for (const ch of String(texto)) {
    const cp = ch.codePointAt(0);
    if (enc?.canEncodeUnicodeCodePoint ? !enc.canEncodeUnicodeCodePoint(cp) : String(font.encodeText(ch)) === '<3F>' && ch !== '?') malos.add(ch);
  }
  return [...malos];
}

const gris = (L, g) => L.rgb(g, g, g);

/** Dibuja los números en las páginas `pags` (PDFPage del PDF nuevo) según el plan. */
export function dibujarNumeros(L, pags, font, opts) {
  const { formato = 'n', posicion = 'abajo-centro', tam = 11, margen = 36 } = opts;
  const f = FORMATOS[formato] || FORMATOS.n;
  const { numeros, total } = planNumeros(pags.length, opts);
  for (const { indice, n } of numeros) {
    const pg = pags[indice];
    const c = cajaVisual(pg.getCropBox(), pg.getRotation().angle);
    const texto = f.texto(n, total);
    const tw = font.widthOfTextAtSize(texto, tam);
    const s = sitioNumero(c, posicion, tw, tam, margen);
    const p = aPagina(c, s.u, s.v);
    pg.drawText(texto, { x: p.x, y: p.y, size: tam, font, color: gris(L, 0.2), rotate: L.degrees(c.r) });
  }
  return numeros.length;
}

/**
 * Marca de agua de texto o imagen en todas las páginas `pags`.
 * opts: { texto?, opacidad = 0.25, angulo = 45, mosaico = false, escala = 0.5 (imagen: fracción del ancho) }
 * imagen: PDFImage ya incrustada (o null).
 */
export function dibujarMarca(L, pags, font, opts, imagen = null) {
  const { texto = '', opacidad = 0.25, angulo = 45, mosaico = false, escala = 0.5 } = opts;
  for (const pg of pags) {
    const c = cajaVisual(pg.getCropBox(), pg.getRotation().angle);
    const rot = L.degrees(c.r + angulo);
    const centros = [];
    let tw, th, tam;
    if (imagen) {
      const base = (mosaico ? 0.22 : escala) * c.W;
      tw = base; th = (base * imagen.height) / imagen.width;
    } else {
      const w1 = font.widthOfTextAtSize(texto, 1);
      const largo = mosaico ? c.W * 0.32 : (angulo % 180 ? Math.hypot(c.W, c.H) : c.W) * 0.62;
      tam = Math.max(8, Math.min(mosaico ? 40 : 140, largo / w1));
      tw = w1 * tam; th = tam * 0.72;
    }
    if (mosaico) {
      const pasoU = tw * Math.abs(Math.cos((angulo * Math.PI) / 180)) + th + 60;
      const pasoV = Math.max(th * 4, tw * Math.abs(Math.sin((angulo * Math.PI) / 180)) + 40);
      for (let v = pasoV / 2, fila = 0; v < c.H + pasoV && centros.length < 400; v += pasoV, fila++) {
        for (let u = (fila % 2 ? pasoU / 2 : 0); u < c.W + pasoU && centros.length < 400; u += pasoU) centros.push([u, v]);
      }
    } else centros.push([c.W / 2, c.H / 2]);
    for (const [cu, cv] of centros) {
      const o = origenCentrado(cu, cv, tw, th, angulo);
      const p = aPagina(c, o.u, o.v);
      if (imagen) pg.drawImage(imagen, { x: p.x, y: p.y, width: tw, height: th, rotate: rot, opacity: opacidad });
      else pg.drawText(texto, { x: p.x, y: p.y, size: tam, font, color: gris(L, 0.45), opacity: opacidad, rotate: rot });
    }
  }
}

/**
 * Rectángulo visual de una firma colocada en fracciones de la página tal como se ve (origen arriba a la izquierda,
 * como en la pantalla): { x, y, w } con w = ancho / W; el alto sale de la proporción de la imagen (aspecto = alto/ancho).
 * Devuelve { u, v, ancho, alto } en puntos, con (u, v) la esquina inferior izquierda visual.
 */
export function rectFirma(c, { x, y, w }, aspecto) {
  const ancho = w * c.W; const alto = ancho * aspecto;
  return { u: x * c.W, v: c.H - y * c.H - alto, ancho, alto };
}

/** Dibuja la imagen de la firma (PDFImage) en la página según la colocación (fracciones, ver rectFirma). */
export function dibujarFirma(L, pg, imagen, col) {
  const c = cajaVisual(pg.getCropBox(), pg.getRotation().angle);
  const r = rectFirma(c, col, imagen.height / imagen.width);
  const p = aPagina(c, r.u, r.v);
  pg.drawImage(imagen, { x: p.x, y: p.y, width: r.ancho, height: r.alto, rotate: L.degrees(c.r) });
}
