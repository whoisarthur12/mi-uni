# ADR-015 — Cursos, plantillas, papelera, archivos y copia completa (bloque 6)

- **Estado:** aceptada por el dueño (30-dic-2026), **incluido el punto 6**, que se aparta de CONTEXT §8.1: se cifra la
  copia completa que sale del teléfono, y el perfil en IndexedDB sigue sin cifrar por ahora.
- **Contexto:** INSTRUCTIONS Fase 1 pide, además de lo hecho en los bloques 1–5: perfil con **cursos**
  (módulo 0), plantillas de proyecto, `files.js` (abrir, guardar y compartir) y `backup.js` (exportar e importar
  todo). Proyectos se pedía con papelera (CONTEXT §8.6: «borrar es reversible hasta vaciar la papelera»).

## Decisión

### 1. Cursos dentro de los ajustes
- Se guardan en `ajustes.cursos` (máximo 60): `{ id, nombre, codigo, profesor, seccion, periodo, archivado }`.
  No son un almacén aparte: así la copia del perfil, la exportación y `perfil:actualizado` los cubren sin más
  código.
- Se editan en **Ajustes → Cursos**. Un curso se **archiva** al terminar el semestre; solo uno archivado se puede
  quitar del todo. Los proyectos que apuntan a un curso quitado siguen funcionando: el subtítulo omite el curso.
- `ctx.profile.curso(id)` devuelve el curso. Cada cambio publica `curso:cambiado { cursoId }`.

### 2. Plantillas de proyecto (`js/core/plantillas.js`)
- Hay 5: trabajo o tarea, investigación, presentación, datos y libre. Una plantilla **solo sugiere herramientas**:
  no crea archivos ni carpetas.
- La herramienta sugerida que aún no existe aparece como «Próximamente», nunca como enlace roto.
- Si una plantilla no existe, se usa «libre».

### 3. Papelera
- «Quitar» un archivo y «Mover a la papelera» un proyecto marcan `papelera: fecha`; **no se borra nada**. La
  papelera está en `#/proyectos/papelera`: se puede restaurar cada elemento o **vaciar** la papelera, con
  confirmación.
- Lo que está en la papelera no aparece en listas, en el buscador, en las sugerencias de Inicio ni en ZIPs o
  copias.
- Al vaciar la papelera, la app informa los MB liberados.
- Quitar un archivo ya no pide confirmación porque se puede deshacer; vaciar sí la pide.

### 4. `js/core/files.js`
- **Abrir:** `elegirArchivos()`, que abre el selector del sistema, o `zonaSoltar()`, para arrastrar y soltar en
  escritorio. En pantallas táctiles no se muestra la pista «suelta aquí».
- **Guardar:** usa `showSaveFilePicker` donde existe (Chromium de escritorio). Se cae a la descarga clásica si
  falla y respeta la cancelación del usuario. En Safari y Firefox siempre es la descarga clásica.
- **Compartir:** `navigator.share` con archivos, **solo** si `canShare` lo confirma. Es el usuario quien elige el
  destino: la app no envía nada.

### 5. Copia completa (`js/core/backup.js`)
- **Formato:** un ZIP con `respaldo.json` (formato `mi-uni-respaldo/1`, fecha, ajustes con cursos e índice) y
  `proyectos/NNN.zip`. Cada uno de esos ZIP es el mismo que da «Respaldar en ZIP», así que se puede sacar e
  importar suelto.
- **Restaurar:**
  - primero se lee y se resume la copia, sin escribir nada;
  - el usuario elige entre «solo proyectos» o «proyectos, perfil y ajustes»;
  - cada proyecto se verifica trozo a trozo, como en ADR-006, y uno que ya existe entra como copia;
  - si falla uno, el mensaje dice cuántos se restauraron y cuál falló.
- Un ZIP de un solo proyecto se rechaza con un mensaje que indica dónde importarlo.

### 6. Cifrado: en la copia, no en el navegador (se aparta de CONTEXT §8.1)
- **Qué dice CONTEXT §8.1:** «cifrado opcional con contraseña (WebCrypto, PBKDF2 + AES-GCM) para quien comparta
  dispositivo».
- **Qué se propone:**
  - el cifrado se aplica a la **copia completa** que sale del teléfono, con contraseña opcional;
  - el **perfil en IndexedDB sigue sin cifrar** por ahora.
- **Por qué:**
  1. La copia es lo que más se expone: se manda por correo, se sube a una nube o queda en una memoria USB. Ahí el
     cifrado protege de verdad.
  2. Cifrar el perfil guardado obligaría a pedir la contraseña cada vez que se abre la app, y cada herramienta
     (portadas, citas) esperaría a que se desbloquee. Además, en un dispositivo compartido la otra persona ya
     tiene la misma app abierta: puede ver los **proyectos**, que son lo valioso y pesan GB, y cifrarlos todos
     haría lentas la lectura y la escritura en teléfonos modestos.
  3. Lo que de verdad protege un dispositivo compartido es un perfil del navegador o del sistema propio, o la
     ventana privada. Ya se admite la ventana privada: la sesión es efímera y se avisa.
- **Formato (`js/core/cifrado.js`, «MIUNI-C1»):**
  - PBKDF2-SHA-256 con 600 000 iteraciones (OWASP 2023), sal de 16 B y AES-GCM de 256 bits por trozos de 4 MiB;
  - el iv es un prefijo al azar más el índice del trozo, y los datos adicionales llevan la cabecera, el índice y
    una marca de último trozo;
  - por eso no se puede alterar, reordenar ni cortar un trozo sin que se note: las pruebas lo verifican;
  - sin dependencias.
- **Medido** con 9,2 MB, en los 3 motores:
  - cifrar: 0,4–1,0 s;
  - abrir con contraseña: 0,2–0,9 s, con PBKDF2 incluido;
  - el contenido del ZIP no se ve en el archivo.
- **Límite:** una copia cifrada pasa por memoria trozo a trozo, pero el resultado se arma como Blob. En copias de
  varios GB puede fallar en teléfonos con poca RAM. Hoy solo se ha medido con 9,2 MB (pendiente con datos reales
  grandes); la copia sin cifrar no tiene ese costo.
- **Si el dueño prefiere cumplir CONTEXT al pie de la letra:** el cifrado del perfil en reposo se puede añadir
  después sin cambiar el formato de copia. Sería un bloqueo opcional con la misma derivación de clave, solo para
  el perfil y los cursos, no para los proyectos.

### 7. Ajustes: almacenamiento y red
- **Almacenamiento:**
  - la cuenta propia de proyectos y papelera, y lo descargado para usar sin conexión;
  - la estimación del navegador solo cuando es creíble, es decir, no menor que lo que la app sabe que guardó.
    WebKit dio 0,35 MB con 9,2 MB guardados, así que allí no se muestra;
  - aviso al 80 % y al 95 % de la cuota;
  - botón para pedir `persist()` si aún no está concedido.
- **Red:**
  - el net-guard lleva ahora un registro en memoria de la pestaña: las últimas 100 peticiones, solo la ruta, y las
    bloqueadas, con su host;
  - Ajustes muestra que la app solo se conecta a su propio sitio.

## Consecuencias
- **`SHELL_VERSION` sube a 6.** Archivos nuevos en el shell: `plantillas`, `files`, `backup`, `almacen`, `cifrado`
  y las vistas `cursos` y `papelera`.
- **Pruebas:**
  - Node: `cursos`, `files` (incluye `fmtTamano` y `nivelCuota`) y `cifrado`;
  - `tests/ui/bloque6.e2e.cjs`: 10 pasos en Chromium, Firefox y WebKit;
  - la auditoría suma 7 pantallas nuevas.
- **Sin dependencias nuevas.**
