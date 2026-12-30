// Punto de entrada de Mi Uni.
import { iniciarShell } from './shell/shell.js';
import { cargarAjustes, alCambiarAjustes, perfilCtx } from './core/ajustes.js';
import { limpiarIncompletos, guardarRecurso, listarProyectos } from './core/proyectos.js';
import { diag, fijarDiag } from './core/diag.js';
import { SHELL_VERSION } from './core/version.js';
import { revisarCierreAnterior } from './core/memoria.js';

fijarDiag({ version: SHELL_VERSION });
revisarCierreAnterior(); // ADR-003: ¿se cerró la pestaña a mitad de un trabajo pesado?
// En paralelo: las vistas que lo necesitan esperan. El diagnóstico (opt-in) guarda o descarta lo que esperaba.
cargarAjustes().then((a) => fijarDiag({ activo: a.datos.diagnostico })).catch(() => fijarDiag({ activo: false }));
alCambiarAjustes((a) => fijarDiag({ activo: a.datos.diagnostico }));
// Importaciones cortadas o trozos huérfanos de una pestaña cerrada a mitad (ADR-006).
limpiarIncompletos().then((r) => { if (r.proyectos || r.trozosHuerfanos) diag('proyectos:limpieza', { modulo: 'nucleo', ...r }); }).catch(() => {});
iniciarShell({ version: SHELL_VERSION, extras: { perfil: perfilCtx, proyectos: { listar: listarProyectos, guardar: guardarRecurso } } });
