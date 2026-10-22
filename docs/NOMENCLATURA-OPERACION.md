# Nomenclatura: «Operación» en vez de «Asistencia»

**Fecha:** 2026-10-22

## Qué cambió

SIAC no es un sistema de RRHH. La funcionalidad que marca cuándo un agente de Call
Center empieza (y termina) de operar NO debe usar vocabulario que suene a
«asistencia» de recursos humanos (control de entrada/salida, tardanza,
permisos, etc.). Se cambió el **texto visible** de esa funcionalidad:

| Dónde | Texto anterior | Texto nuevo |
| --- | --- | --- |
| Enlace de navegación del shell (`src/app/layout/AppLayout.tsx`) | `Asistencia` | `Operación` |
| Tooltip del mismo enlace | «Abre SICAP (asistencia) en pestaña nueva» | «Abre SICAP (operación) en pestaña nueva» |
| Campo en Mantenimiento → Config operativa (`SiacOperativoPanel.tsx`) | «URL Asistencia SICAP (/exec)» | «URL de Operación SICAP (/exec)» |
| Ítem de checklist de apertura/cierre de turno CC (`src/modules/callcenter/api/checklistTurnoCc.ts`, renderizado en `PanelPisoSupervisorCc.tsx`) | «Asistencia vs programación» | «Cobertura vs programación» |

Solo se tocó texto que ve la persona usuaria. No se renombró ningún
identificador, ruta, archivo, propiedad de Firestore, Script Property, acción
de la API ni hoja/pestaña de Sheets, para no romper nada que ya funciona.

## Identificadores internos que se mantienen tal cual (a propósito)

| Identificador | Dónde vive | Por qué se deja igual |
| --- | --- | --- |
| `sicapAsistenciaUrl` | Campo de `SiacOperativoConfig` (`src/modules/mantenimiento/api/siacOperativo.ts`), documento Firestore `configOperativo/current` | Renombrar la clave de Firestore exige migrar el documento ya guardado por Mantenimiento; el riesgo no lo justifica solo por una etiqueta. |
| `VITE_SICAP_ASISTENCIA_URL` | Variable de entorno opcional (`src/vite-env.d.ts`, `.env.example`) | Es el nombre de una variable de build; cambiarla rompería cualquier `.env` o secreto ya configurado con ese nombre. |
| `useSicapAsistenciaUrl` | Función interna de `AppLayout.tsx` | Nombre de función privada del componente, no es texto visible. |
| `id: 'asistencia'` del ítem de checklist | `ITEMS_APERTURA_CC` en `checklistTurnoCc.ts` | Es la clave que ya se guardó en `itemsApertura` de documentos `ccChecklistTurno` existentes; cambiarla rompería el historial ya persistido. |
| `src/core/asistencia/primerAccesoSicap.ts`, `src/core/asistencia/cierreSesionSicap.ts` | Rutas de archivo y carpeta `core/asistencia/` | Renombrar archivos cambia imports en varios módulos (`AuthProvider.tsx`) sin beneficio visible para la persona usuaria. |
| Acciones de la Web App `marcarPrimerAcceso`, `marcarCierreSesion` | `gas/siac/MarcasSicap.js`, llamadas desde el front | Son el contrato entre el front y el GAS ya desplegado; cambiarlas exige una nueva versión coordinada en ambos lados. |
| Script Property `SICAP_ASISTENCIA_SS_ID` y función `configurarSicapAsistenciaSsId` | `gas/siac/MarcasSicap.js` | Ya está configurada en el proyecto GAS de producción; renombrarla implicaría reconfigurar Script Properties a mano. |
| Nombre de la hoja de cálculo externa `SCIAMT_ASISTENCIA_DEV` y la hoja `MARCAS_SIAC` | Google Sheet de SICAP (fuera de este repo) | Es un recurso de otro sistema (SICAP); SIAC solo le escribe filas, no lo administra. |

Ninguno de estos nombres es texto que la persona usuaria vea en la pantalla.

## Regla para texto nuevo

A partir de esta fecha, cualquier copy nuevo de pantalla, menú, pestaña,
botón, toast o tarjeta de Chat relacionado con esta funcionalidad (o con
cualquier funcionalidad similar que solo registre inicio/cierre de operación)
debe usar vocabulario operativo neutro («Operación», «Inicio de operación»,
«Cierre de operación») y evitar por completo palabras con connotación de
RRHH: asistencia, ausencia, incapacidad, licencia, permiso, tardanza, llegada
tarde, justificación, marcaje, jornada laboral, horario laboral.

Un inventario de texto/funciones existentes con posible connotación de RRHH
(agrupado por funcionalidad, con ubicación en código y si envían datos a
SICAP) se reportó en la PR #9 — ver la descripción de esa pull request.
