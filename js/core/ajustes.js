// Perfil y ajustes guardados en IndexedDB, con API para los módulos (ctx.perfil).
// Si el navegador no deja guardar (p. ej., ciertas ventanas privadas), funciona en memoria y lo avisa.
import { leer, escribir } from './db.js';
import { normalizar, aplicarCambio, POR_DEFECTO } from './ajustes-modelo.js';
import { publicar } from './events.js';
import { diag, codigoDeError } from './diag.js';
import { permitirConsultas } from './net-guard.js';

let actual = normalizar(POR_DEFECTO);
let persistente = true;
const oyentes = new Set();
let cargado = null;

export function cargarAjustes() {
  if (!cargado) {
    cargado = leer('ajustes', 'principal')
      .then((v) => { actual = normalizar(v || POR_DEFECTO); permitirConsultas(actual.datos.consultasExternas); })
      .catch((e) => { persistente = false; diag('ajustes:sin-almacenamiento', { modulo: 'nucleo', exito: false, codigo: codigoDeError(e) }); });
  }
  return cargado.then(() => actual);
}

export const ajustes = () => actual;
export const sePuedeGuardar = () => persistente;

// Las escrituras van EN FILA y cada una parte del estado que dejó la anterior. Antes, dos cambios seguidos
// (margen y, enseguida, zona horaria) partían ambos del estado viejo y el segundo pisaba al primero:
// visto en tests/ui/ajustes.e2e.cjs, 1 de cada 3 corridas en Chromium (30-dic-2026).
let fila = Promise.resolve();
function enFila(calcular) {
  const t = fila.then(async () => {
    await cargarAjustes();
    const nuevo = calcular(actual);
    if (persistente) await escribir('ajustes', 'principal', nuevo);
    actual = nuevo;
    permitirConsultas(actual.datos.consultasExternas);
    for (const f of oyentes) { try { f(actual); } catch (e) { console.error(e); } }
    publicar('perfil:actualizado', {});
    return actual;
  });
  fila = t.catch(() => {});
  return t;
}

export const guardarAjustes = (cambio) => enFila((a) => aplicarCambio(a, cambio));
export const reemplazarAjustes = (todo) => enFila(() => normalizar(todo));

export function alCambiarAjustes(f) { oyentes.add(f); return () => oyentes.delete(f); }

/** API de solo lectura para los módulos (CONTEXT §9.0.a). */
export const perfilCtx = { get: () => structuredClone(actual), curso: (id) => structuredClone(actual.cursos.find((c) => c.id === id) || null), suscribir: alCambiarAjustes };
