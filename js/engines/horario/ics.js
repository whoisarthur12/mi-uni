// Calendario .ics del horario fijado (CONTEXT §9.10, RFC 5545). Un evento semanal por bloque, desde la primera
// fecha de ese día de la semana en el semestre hasta su último día, en America/Santo_Domingo (UTC-4 todo el año,
// sin horario de verano). Puro: se prueba en Node.
import { dia } from './modelo.js';

export const ZONA = 'America/Santo_Domingo';
const OFFSET_H = 4; // UTC-4 fijo: la hora local + 4 es UTC

const dos = (n) => String(n).padStart(2, '0');
/** 'AAAA-MM-DD' + minutos → 'AAAAMMDDTHHMMSS' (hora local, sin Z). */
const local = (fecha, min) => `${fecha.replace(/-/g, '')}T${dos(Math.floor(min / 60))}${dos(min % 60)}00`;
/** Date → 'AAAAMMDDTHHMMSSZ'. */
const utc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** Día ISO (1 = lunes … 7 = domingo) de una fecha 'AAAA-MM-DD'. */
const diaDe = (f) => ((new Date(`${f}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const sumarDias = (f, n) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Primera fecha ≥ inicio que cae en ese día de la semana. */
export function primeraFecha(inicio, d) { return sumarDias(inicio, (d - diaDe(inicio) + 7) % 7); }

/** Texto de una propiedad (RFC 5545 §3.3.11): se escapan \ ; , y los saltos de línea. */
export const escapar = (t) => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Pliega una línea a 75 octetos (§3.1) sin partir un carácter UTF-8: la continuación empieza con un espacio. */
export function plegar(linea) {
  const enc = new TextEncoder(); if (enc.encode(linea).length <= 75) return linea;
  const partes = []; let actual = '', bytes = 0, limite = 75;
  for (const ch of linea) {
    const n = enc.encode(ch).length;
    if (bytes + n > limite) { partes.push(actual); actual = ''; bytes = 0; limite = 74; } // las siguientes llevan el espacio
    actual += ch; bytes += n;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

/**
 * @param bloques [{ dia, ini, fin, aula, materia, codigo, seccion, profesor }] (bloquesDe)
 * @param semestre { inicio: 'AAAA-MM-DD', fin: 'AAAA-MM-DD' }
 * @param opciones { ahora: Date, nombre: título del calendario, uid: semilla estable }
 * @returns texto .ics con CRLF
 */
export function crearIcs(bloques, semestre, { ahora = new Date(), nombre = 'Horario', uid = 'mi-uni' } = {}) {
  if (!semestre?.inicio || !semestre?.fin) throw Object.assign(new Error('Pon las fechas de inicio y fin del semestre.'), { code: 'SIN_FECHAS' });
  if (semestre.fin < semestre.inicio) throw Object.assign(new Error('El fin del semestre es antes del inicio.'), { code: 'FECHAS' });
  // UNTIL va en UTC (§3.3.10, con DTSTART en hora local con TZID): el último día a las 23:59:59 locales.
  const until = utc(new Date(Date.parse(`${semestre.fin}T23:59:59Z`) + OFFSET_H * 3600000));
  const sello = utc(ahora);
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi Uni//Armador de horarios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapar(nombre)}`, `X-WR-TIMEZONE:${ZONA}`,
    'BEGIN:VTIMEZONE', `TZID:${ZONA}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0400', 'TZOFFSETTO:-0400', 'TZNAME:AST', 'END:STANDARD', 'END:VTIMEZONE'];
  let n = 0;
  for (const b of bloques) {
    const f = primeraFecha(semestre.inicio, b.dia);
    if (f > semestre.fin) continue; // ese día de la semana no llega a caer en el semestre
    n++;
    const titulo = b.codigo ? `${b.materia} (${b.codigo})` : b.materia;
    const desc = [b.seccion && `Sección ${b.seccion}`, b.profesor && `Profesor: ${b.profesor}`].filter(Boolean).join('\n');
    L.push('BEGIN:VEVENT', `UID:${uid}-${b.materiaId || 'm'}-${b.seccionId || 's'}-${b.dia}-${b.ini}@mi-uni`, `DTSTAMP:${sello}`,
      `DTSTART;TZID=${ZONA}:${local(f, b.ini)}`, `DTEND;TZID=${ZONA}:${local(f, b.fin)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${dia(b.dia).ics};UNTIL=${until}`, `SUMMARY:${escapar(titulo)}`);
    if (b.aula) L.push(`LOCATION:${escapar(b.aula)}`);
    if (desc) L.push(`DESCRIPTION:${escapar(desc)}`);
    L.push('TRANSP:OPAQUE', 'END:VEVENT');
  }
  if (!n) throw Object.assign(new Error('Ninguna clase cae dentro de las fechas del semestre.'), { code: 'SIN_EVENTOS' });
  L.push('END:VCALENDAR');
  return L.map(plegar).join('\r\n') + '\r\n';
}
