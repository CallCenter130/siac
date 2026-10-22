# Nomenclatura: de «Asistencia» a «Operación» y luego a «Operatividad»

**Fecha:** 2026-10-22 (dos cambios el mismo día, ver historial abajo)

## Qué cambió

SIAC no es un sistema de RRHH. La funcionalidad que marca cuándo un agente de Call
Center empieza (y termina) de operar NO debe usar vocabulario que suene a
«asistencia» de recursos humanos (control de entrada/salida, tardanza,
permisos, etc.). Se cambió el **texto visible** de esa funcionalidad dos veces
el mismo día: primero a «Operación» (PR #9, commit `f28709e`), después a
«Operatividad» (este PR, para evitar cualquier ambigüedad residual con el
vocabulario de RRHH):

| Dónde | Texto original | Paso 1 (`f28709e`) | Paso 2 (actual) |
| --- | --- | --- | --- |
| Enlace de navegación del shell (`src/app/layout/AppLayout.tsx`) | `Asistencia` | `Operación` | `Operatividad` |
| Tooltip del mismo enlace | «Abre SICAP (asistencia) en pestaña nueva» | «Abre SICAP (operación) en pestaña nueva» | «Abre SICAP (operatividad) en pestaña nueva» |
| Campo en Mantenimiento → Config operativa (`SiacOperativoPanel.tsx`) | «URL Asistencia SICAP (/exec)» | «URL de Operación SICAP (/exec)» | «URL de Operatividad SICAP (/exec)» |
| Ítem de checklist de apertura/cierre de turno CC (`src/modules/callcenter/api/checklistTurnoCc.ts`, renderizado en `PanelPisoSupervisorCc.tsx`) | «Asistencia vs programación» | «Asistencia vs programación» (sin cambio en este paso; no formaba parte del PR #9) | «Cobertura vs programación» (`d829092`, PR #12) |

Solo se tocó texto que ve la persona usuaria. No se renombró ningún
identificador, ruta, archivo, propiedad de Firestore, Script Property, acción
de la API ni hoja/pestaña de Sheets, para no romper nada que ya funciona.

## Tabla de equivalencias — label visible ↔ identificador interno

| Label visible actual | Identificador interno (sin cambios) | Dónde vive el identificador |
| --- | --- | --- |
| `Operatividad` (enlace del shell) | `sicapAsistenciaUrl` | Campo de `SiacOperativoConfig`, documento Firestore `configOperativo/current` |
| `Operatividad` (enlace del shell) | `useSicapAsistenciaUrl` | Función interna de `src/app/layout/AppLayout.tsx` |
| `Operatividad` (enlace del shell) | `VITE_SICAP_ASISTENCIA_URL` | Variable de entorno opcional (`src/vite-env.d.ts`, `.env.example`) |
| «URL de Operatividad SICAP (/exec)» (campo de Mantenimiento) | `sicapAsistenciaUrl` | Igual al de arriba — mismo campo, dos lugares donde se muestra |
| (sin label visible propio; dispara en segundo plano) | `marcarPrimerAcceso`, `marcarCierreSesion` | Acciones de la Web App, `gas/siac/MarcasSicap.js` |
| (sin label visible propio; solo lo ve quien ejecuta la función en el editor GAS) | `SICAP_ASISTENCIA_SS_ID`, `configurarSicapAsistenciaSsId` | Script Property y función de editor, `gas/siac/MarcasSicap.js` |
| (recurso externo, no tiene label en SIAC) | Sheet `SCIAMT_ASISTENCIA_DEV`, pestaña `MARCAS_SIAC` | Fuera de este repo — lo administra SICAP |
| Módulo de archivos (sin label visible, son rutas) | `src/core/asistencia/primerAccesoSicap.ts`, `src/core/asistencia/cierreSesionSicap.ts` | Rutas de archivo, carpeta `core/asistencia/` |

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
botón, toast o tarjeta de Chat relacionado con esta funcionalidad (la marca de
inicio/cierre de operación de un agente, o cualquier funcionalidad similar)
debe usar vocabulario operativo neutro («Operatividad», «Inicio de
operación», «Cierre de operación») y evitar por completo palabras con
connotación de RRHH: **asistencia, ausencia, incapacidad, licencia, permiso,
tardanza, llegada tarde, justificación, marcaje, jornada, turno, labores,
horario laboral**.

Aclaración sobre «turno»: esta regla aplica al copy de la marca de
inicio/cierre de operación. No aplica al turno de atención ciudadana (ticket
130, `TurnoCc`, pantallas de ventanilla/TV/kiosco) ni al turno de trabajo del
checklist de Supervisión (`matutino`/`vespertino`/`nocturno`), que son
conceptos operativos distintos y ya existentes en el resto de SIAC — no se
renombran por esta regla.

Un inventario de texto/funciones existentes con posible connotación de RRHH
(agrupado por funcionalidad, con ubicación en código y si envían datos a
SICAP) se reportó en la PR #9 — ver la descripción de esa pull request.
