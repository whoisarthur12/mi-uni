# Armador de horarios (Fase 5, bloque 22)

INSTRUCTIONS 5.1 y CONTEXT §9.10: combinar materias y secciones sin choques y obtener un horario listo para usar.
Sin dependencias nuevas: pdf-lib (ya vendorizado) para el PDF; el PNG es canvas y el .ics se escribe a mano.

## Qué hace
1. **Tus materias.**
   - Cada materia tiene nombre, código, color y secciones. Cada sección tiene número, profesor y horas (día, inicio,
     fin, aula).
   - «Traer mis materias de Ajustes» las crea desde las materias del perfil.
   - **Escribir las horas** como las publica la universidad: «Lu Mi 8:00-9:30 A-204», «LuMiVi 8-10», «Martes y
     jueves 2 pm a 4 pm, aula B2», «Sá 7:00-12:00».
   - «Duplicar» copia una sección para cambiar solo lo distinto.
   - Se guarda solo, en este navegador, y entra en las copias de seguridad (`respaldo.json` → `horarios`).
2. **Tus preferencias.** Días que prefieres libres, «sin clases antes de / ni después de», menos horas muertas,
   menos días en la universidad y profesores preferidos.
3. **Las opciones.**
   - «Generar horarios» busca en un Worker todas las combinaciones sin choques (una sección por materia) y guarda las
     200 mejores.
   - Opción n de N con ‹ ›, la semana dibujada (y «Ver como lista») y las cifras: días, huecos, primera y última clase.
   - Tabla para **comparar** las 8 mejores; tocar una la muestra.
   - Si una opción no cumple una preferencia, lo dice («1 clase en días que querías libres»).
   - Si no hay ninguna, explica qué par de materias **siempre** choca.
   - Si hay muchísimas combinaciones (tope de 3 millones de pasos), avisa y muestra las mejores encontradas.
4. **Tu horario.** «Fijar este horario» lo deja arriba de todo para exportarlo:
   - **Imagen PNG** de 2000 × 1360 px (fondo de pantalla, WhatsApp).
   - **PDF** apaisado en tu papel de Ajustes, vectorial, de unos 5 KB.
   - **Calendario .ics**: hacen falta las fechas del semestre.
   - **Guardar en un proyecto**: los datos (`horario`, publica `horario:fijado`), el PDF, el PNG y el .ics.
- **Compartir o reutilizar:** exportar e importar un .json con las materias y secciones (para un compañero o el
  semestre siguiente).

## Cómo ordena
Puntos de penalización; menos es mejor:
- 1000 por clase en un día que querías libre;
- 400 por clase fuera de tu franja;
- 1 por minuto de hueco (si marcas «menos horas muertas»);
- 90 por día con clases (si marcas «menos días»);
- −120 por sección con un profesor preferido.

Lo que pediste evitar pesa más que la comodidad. Si dos opciones empatan, se conserva el orden en que se encontraron.

## Calendario .ics (RFC 5545)
- Un `VEVENT` por cada hora semanal.
- `DTSTART;TZID=America/Santo_Domingo` cae en la primera fecha de ese día dentro del semestre.
- `RRULE:FREQ=WEEKLY;BYDAY=…;UNTIL=` el último día a las 23:59:59 locales, escrito en UTC (+4 h), como pide la
  norma cuando DTSTART lleva TZID.
- `VTIMEZONE` fijo en UTC-4 sin horario de verano.
- Texto escapado (`\ ; , \n`), líneas plegadas a 75 octetos sin partir caracteres, CRLF.
- **Falta comprobarlo a mano en Google Calendar y en Calendario del iPhone** (criterio de aceptación; no tengo
  acceso a esas cuentas desde aquí).

## Medido (31-dic-2026)
- 6 materias × 3 secciones (729 combinaciones, 360 válidas): en Node, la búsqueda tarda pocos ms.
  - En la app, del toque a la semana dibujada: 119 ms en Chromium, 124 ms en Firefox y 120 ms en WebKit,
    incluido el arranque del Worker. El criterio pide menos de 1 s.
- 10 materias × 8 secciones (10⁹ combinaciones): se corta en el tope y avisa, en menos de 3 s.
- PDF: unos 5 KB. PNG: 2000 × 1360.

## Arreglado en el camino
`guardarRecurso` publicaba siempre `tipo` y `bytes` en el evento del recurso. El catálogo de `horario:fijado` y de
`referencia:añadida` no los admite, así que el evento se rechazaba. Ahora solo se envían los campos que admite cada
evento.

## Pruebas
- `tests/core/horarios.test.mjs` (8): horas, lectura de horas escritas a mano, normalizar, aceptación 6×3,
  preferencias, sin solución y tope, .ics, maqueta y PDF.
- `tests/ui/bloque22.e2e.cjs` (3 motores):
  - todo desde la interfaz: materias, horas escritas y traer de Ajustes;
  - generar, recorrer, comparar y la preferencia de evitar el sábado;
  - fijar y exportar los 3 formatos; los datos persisten;
  - el caso sin solución;
  - guardar en un proyecto, exportar e importar los datos, y la copia completa;
  - uso sin conexión.
- Auditoría: `horarios-materias` y `horarios-opciones`, claro y oscuro, 0 problemas.
