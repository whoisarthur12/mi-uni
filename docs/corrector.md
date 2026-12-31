# Corrector ortográfico (Fase 4, bloque 21)

INSTRUCTIONS 4.3 y CONTEXT §9.7: revisar la ortografía sin enviar el texto a ningún sitio. Usa nspell 2.1.5 con el
diccionario es_DO de RLA-ES 2.9 ([ADR-018](decisions/ADR-018-corrector-nspell-es-do.md), aceptada, opción A).
Versiones y sumas en `js/vendor/VERSIONS.md`; licencias en `LICENSES.md`.

## Qué hace
- **Entrada:** se pega o escribe el texto, o se abre un .txt, .md, .docx o .pdf (también soltándolo o eligiéndolo de un
  proyecto). Los PDF con contraseña la piden.
- **Revisa mientras escribes** (450 ms después de la última tecla). Las palabras dudosas se subrayan con una onda
  bajo el propio texto; la duda actual además se resalta.
- **Panel «Duda n de N»:** la palabra, su contexto, sugerencias (un toque cambia), «Ignorar en este texto», «Añadir al
  diccionario» y ‹ › para pasar de una a otra. En «Más opciones»: «Cambiar todas las veces que aparece» y escribir la
  palabra correcta a mano. Tocar una palabra subrayada en el texto la abre en el panel.
- **Cifras:** palabras revisadas, dudas y palabras distintas. **Lista de dudas** plegable, agrupada (`proseso ×3`).
- **Avisos de confusión** (desactivados de serie, se recuerda la elección): haber/a ver, hecho/echo, hay/ahí/ay,
  halla/haya/allá, vaya/valla/baya, sino/si no, porque/por qué/porqué/por que, tuvo/tubo, aun/aún, mas/más. Se
  marcan con un punteado y salen en una lista con una nota corta. Solo informan: las dos formas existen.
- **Salida:** copiar, descargar .txt o guardar en un proyecto (como `nota`, origen `corrector`).
- **Nota visible:** «Revisa la ortografía, no la gramática».

## Qué no se marca
- Siglas y números romanos (todo en mayúsculas: UASD, ONU, XIV).
- Direcciones web, correos, @menciones y #etiquetas.
- Letras sueltas. Las palabras con guion se revisan por partes («franco-dominicano»).

## Sugerencias
nspell propone; Mi Uni las reordena así:
1. las que solo cambian tildes o mayúsculas («tambien» → **también**, antes que «cambien»);
2. las que **suenan igual** en el español de aquí (seseo y yeísmo: c/s/z, b/v, ll/y, h muda, g/j ante e/i, qu/k):
   «proseso» → **proceso** antes que «poseso»;
3. el resto por distancia de edición. Máximo 6.

## Diccionario
- **Base:** es_DO 2.9 (862 KB sin comprimir, 232 KB por la red con gzip). Se carga una vez al abrir la herramienta en
  un Worker que vive mientras está abierta. La página lee los archivos con `fetchLocal` y se los pasa: el Worker no
  tiene red (`lockdown.js`).
- **Dominicanismos** que el es_DO no trae (comprobados uno a uno): guagua, motoconcho, yipeta, pasola, colmadón,
  tíguere, pariguayo, chichigua, zafacón, chinola, mangú, mofongo, locrio, quipe, chimi, yaroa, catibía, guandul,
  mabí, dembow, bachatero, jartura, vacano, bonche, fucú, ñapa, friquitín, chin, quisqueyano, cibaeño, capitaleño,
  Cibao, Quisqueya… con sus plurales (lista en `js/engines/text/ortografia.js`). Vaina, concho, colmado, chercha,
  pana, habichuela y similares ya venían.
- **Personal:** «Añadir al diccionario». Se guarda con los Ajustes (IndexedDB, hasta 5.000 palabras) y por eso entra
  en las copias de seguridad. Se ve en «Tu diccionario»: quitar palabras, exportar e importar un .txt (una palabra
  por línea; las líneas con `#` son comentarios).

## Medido (31-dic-2026)
- Carga del diccionario: 0,7–0,94 s en el escritorio (spike S4); en Node, menos de 3 s con margen.
- 5.404 palabras con 2 dudas: la cifra aparece en ~0,5 s desde que se pega el texto (Chromium 501 ms, Firefox
  522 ms, WebKit 489 ms; incluye la espera de 450 ms). La revisión en sí tarda pocos milisegundos.
- Memoria: unos 75 MB en Node para el es_DO 2.9. **Falta medirlo en el iPhone del dueño.**
- Sin conexión: tras «Descargar para usar sin conexión» carga y revisa sin red (3 motores).
- Ninguna petición fuera de la app (e2e en 3 motores).

## Pruebas
- `tests/core/corrector.test.mjs`: 7 pruebas (diccionario y dominicanismos, palabras que se saltan, revisar con
  ignoradas y personal, orden de sugerencias, 5.000 palabras en <1 s, avisos de confusión, diccionario en Ajustes).
- `tests/ui/bloque21.e2e.cjs`: subrayado alineado con el texto, sugerencias, cambiar una y todas, ignorar, añadir
  (persiste al recargar), tocar una palabra, avisos, .docx, importar y quitar del diccionario, 5.000 palabras,
  guardar en proyecto y uso sin conexión.
- Auditoría: pantallas `corrector-dudas` y `corrector-avisos`, claro y oscuro, 0 problemas.
