# Análisis ATUS legado ↔ Ventanilla SIAC

**Estado:** inventario de lo que ya funciona y matriz de brechas.  
**Pantalla:** `/ventanilla` (`siac-mtps.web.app/ventanilla`).  
**Fecha:** 2026-10-24.  
**Fuente legado:** proyecto Apps Script «Sistema de Bitácora de Visitas y Registro» (`Codigo.js`, `JS.html`, `atuSist.html`, `SyncEspejoAtus.js`). El ID de hoja está redactado; los IDs reales viven en Script Properties.

La Ventanilla que se ve hoy se conserva. Este documento no propone reescribir `VentanillaPage` ni `FormularioAtusSiac`. Lo que falte se cierra después, por puntos de extensión, cuando llegue la ruta por fases.

No hay despliegue a producción en este entregable.

---

## 1. Cómo está armada la pantalla

`VentanillaPage` (`src/modules/presencial/pages/VentanillaPage.tsx`) es el contenedor. La ruta la monta `src/app/App.tsx` con `RequireAuth module="VENTANILLA"`.

Tres columnas, las mismas de la captura:

| Columna | Qué hace | Componente |
|---------|----------|------------|
| Izquierda | Turno en mano, botonera de cola, PDFs | `VentanillaPage` |
| Centro | ATUS-SIAC solo si la cola es de registro / atención al usuario | `FormularioAtusSiac` (`src/modules/atus/components/FormularioAtusSiac.tsx`), montado ~línea 1112 |
| Derecha | Emitidos, atendidos por mí, fila en espera, reencole individual o en grupo | `VentanillaPage` |

El formulario ATUS no es una pantalla aparte del menú. También existe `/atus` (`AtusPage` → `FormularioAtusSiac` sin turno). El panel de administración del espejo (`AtusPanel`) no es la ventanilla operativa.

---

## 2. Inventario: lo que ya funciona

Leyenda de la columna **Regresión**:

- **Auto** — prueba unitaria en `npm run test:unit` (no abre Firebase).
- **Rules** — contrato de `firestore.rules` en `tests/firestore.rules.test.mjs` (`npm run test:rules`, emulador).
- **Manual** — no hay prueba automática del clic. El checklist de la sección 2.4 es la regresión de esa función. No se extrajo lógica del componente para poder testearla: eso sería reescribirlo.

### 2.1 Cola, puesto y alcance (`VentanillaPage`)

| Función | Archivo | Regresión |
|---------|---------|-----------|
| Entrar a `/ventanilla` solo con rol del módulo `VENTANILLA` (ROOT, ADMIN, ADMIN_SEDE, SUPERVISOR, VENTANILLA). AUDITOR no entra. | `src/app/App.tsx`, `src/core/auth/roles.ts` (`MODULE_ACCESS.VENTANILLA`) | Manual |
| Banner de mantenimiento | `MaintenanceGate` en `VentanillaPage` | Manual |
| Bloqueo si el agente está fuera del radio de la sede | `useVerificacionGeoSede`, `GeoSedeBloqueo`, `src/modules/presencial/lib/geoSede.ts` | Auto: `tests/geoSede.test.mjs` |
| Selectores Sede / Dirección / Cola, recordados por navegador | `useSeleccionRecordada`, `useSedesActivas`, `useDireccionesSede` | Manual |
| Filtro por alcance del perfil (integral, por dirección, por cola) | `src/core/auth/alcance.ts` (`filtrarSedesPorAlcance`, `filtrarDireccionesPorAlcance`, `filtrarColasDireccionPorAlcance`, `modoAlcanceAgente`) | Manual. El integral de sede no llama colas de personal directo (`modoAtencion === 'VENTANILLA'`). |
| Mixto de dirección (`COLA_MIXTO`) y mixto de sede (`DIR_SEDE`) | `VentanillaPage` constantes ~líneas 52–54; `llamarSiguienteEnColas` | Manual |
| Aviso cuando la dirección no tiene colas o el perfil no las alcanza | `avisoSinColas` en `VentanillaPage` | Manual |
| Puesto libre (texto + sugerencias) o bloqueado si Supervisión lo asignó | `useAgentAssignment`, `usePuestosCola` | Rules: `testAssignmentSoloSupervisor`. Manual el bloqueo en pantalla. |
| Pausa remota: no deja llamar siguiente | `useAgentAssignment` → `pausado` | Manual |
| Latido de presencia del agente | `usePresenceHeartbeat` | Rules: `testPresenceSoloPropioUid`, `testPresenceListSoloSupervision` |
| No cambiar sede, dirección, cola ni puesto con un turno en la mano | `turnoEnMano` deshabilita los selectores | Manual |
| Aviso de TV de anuncio (recepción o TV de la cola) | `colaTieneTvAnuncio`, `esTvRecepcion` | Auto: `tests/tvAnuncio.test.mjs` |
| Contadores «Emitidos hoy» y «Atendidos por mí», vacíos al cambiar el día | `subscribeMetricsDaily`, `fetchTurnosDelDia`, `fechaOperativa` (`src/modules/presencial/lib/codigoTurno.ts`, reexportada por `turnos.ts`) | Auto: `tests/ventanillaInventario.test.mjs` (corte de día en `America/El_Salvador`). Rules: `testMetricsDailyOperadorPuedeEscribir`. |
| Cronómetro de espera tras llamado y de atención | `tiemposEnVivo` + `formatDuracion` local | Auto: `tests/tiemposTurno.test.mjs` |
| **Llamar siguiente** (una cola o mixto; prioritarios primero) | `llamarSiguiente`, `llamarSiguienteEnColas` en `src/modules/presencial/api/turnos.ts` | Rules: `testTurnoUpdateRequiereStaff`, `testTodosLosRolesOperativosPuedenActualizar`. Manual el orden de la fila. |
| **Rellamar** (repite anuncio, no pierde el turno) | `rellamarTurno` | Manual |
| **Iniciar atención** | `iniciarAtencion` | Manual |
| **Finalizar atención** | `finalizarAtencion` | Rules: `testFinalizarVentanillaPermitidoEnTresColecciones`. Auditor no puede: `testAuditorNoPuedeOperarTurnos`. |
| **Reencolar** (mismo código; motivos corrección al frente, cola destino, otro trámite) | `reencolarTurno` | Rules: `testTurnoUpdateStaffReencolado`, `testReencolarSinDestinoPermitido` |
| **No se presentó** (solo en estado llamado) | `marcarNoPresentado` | Manual |
| **PDF ticket** | `pdfReimpresionTicket` en `src/modules/presencial/lib/pdfInformes.ts` | Manual (el PDF se arma en el navegador) |
| **PDF cierre diario** de la cola | `pdfCierreDiarioCola` | Manual |
| Historial de lectura del turno (quién lo tocó) | `HistorialLectura` junto al ticket | Rules de subcolección `historial` (patrón F0-SEG) |
| Fila «En espera» (tope visible 12). En cola de registro se ven todas las colas de la sede. | `useColaState` / `useColasState` | Manual |
| Reencolar uno o un lote sin llamar | `reencolarTurno`, `reencolarTurnosLote` | Rules del update de turno (mismas que reencolar). Manual el lote. |
| Código de turno `PREFIJO-001` y id de documento | `formatCodigoTurno`, `turnoDocId`, `colaStateDocId` en `src/modules/presencial/lib/codigoTurno.ts` | Auto: `tests/ventanillaInventario.test.mjs` |

Los botones se habilitan según el estado del turno (no se finaliza lo que no se inició; «No se presentó» no aplica si ya está en atención). Esa matriz vive en el JSX de `VentanillaPage` (~líneas 823–963). No hay prueba automática de los `disabled`.

### 2.2 Formulario ATUS-SIAC (panel central)

Montaje: solo si `esColaRegistro(cola)` o el turno en mano es de esa cola, y la cuenta puede entrar al módulo ATUS. Si no, el panel explica que falta el permiso. La sede se hereda de Ventanilla (`integradoEnVentanilla`).

| Función | Archivo | Regresión |
|---------|---------|-----------|
| Decidir si la cola es Registro / Atención al usuario (nombre, código, sufijo `-REG`/`-RU`, o `VITE_ATUS_COLA_REGISTRO`) | `src/modules/presencial/lib/colaRegistro.ts` | Auto: `tests/ventanillaInventario.test.mjs` |
| Tipo de documento DUI / Residencia / DCA / Pasaporte y `KEY_ATUS = tipo + número` | `src/modules/presencial/lib/documentoIdentidad.ts` | Auto: `tests/ventanillaInventario.test.mjs` |
| **Buscar** (Enter en el documento). Primero padrón `ciudadanos/{key}`; si no está, espejo `atusEspejo/{key}`. | `buscar()` en `FormularioAtusSiac`; `buscarCiudadano` en `src/modules/atus/api/ciudadanos.ts` | Rules: `testCiudadanosSoloOperadores`, `testAtusEspejoGetAllowed` (el get público es del kiosco; ver §6). Manual los dos orígenes en pantalla. |
| Al llamar un turno que trae documento, la búsqueda corre sola | `useEffect` sobre `turno.turnoId` en `FormularioAtusSiac` | Manual |
| **Limpiar** | `limpiarVisitante` | Manual |
| **Guardar / Actualizar datos del visitante** (alta o edición del mismo `KEY_ATUS`) | `upsertCiudadano`. Sexo y partido de nombre: `src/modules/atus/lib/fichaVisitante.ts` (reexportado por `ciudadanos.ts`) | Rules: `testCiudadanosSoloOperadores` (sexo solo `H`/`M`; AUDITOR lee y no escribe). Auto del mapeo de sexo: `tests/ventanillaInventario.test.mjs` (`MASCULINO` → `H`, no la primera letra). |
| Copia de la ficha en `ciudadanos/{key}/versiones` y proyección de 6 campos al espejo | `upsertCiudadano`, `upsertEspejoAtus` | Rules: create de `versiones` para quien opera; `atusEspejo` solo esas claves. |
| Campos mínimos antes de la botonera: documento, nombres, apellidos, sexo | `faltantesVisitante` en `src/modules/presencial/lib/camposVisitante.ts` | Auto: `tests/ventanillaInventario.test.mjs` (sexo sigue siendo obligatorio aunque el servicio lo omita) |
| Característica, teléfono y correo opcionales. Característica default `NINGUNA`. | Formulario + lista `CARACTERISTICA` | Manual |
| **Ticket colectivo** (aviso, tope 40) y **Gestión colectiva** (pool, primer documento = representante, empresa, un servicio, un grupo) | `AtencionColectivaPanel`, `emitirGrupoEmpresa` | Rules: `testTurnoGrupoColectivoPermitido`. Manual el pool. |
| Pestaña **Atención**: un toque en el servicio emite turno o reencola el mismo número; preferencial; comprobante grande + QR | `asignarServicio`, `crearTurno`, `reencolarTurno`, `BotoneraServicios`, `QrConsultaTurno` | Rules: `testTurnoEmisionAnonima` (el kiosco emite; el agente también escribe turno). Manual el comprobante. |
| Pestaña **Visitante**: trámite, oficina/dirección, proviene, contactos, comentario, audiencia o correspondencia según `valorExtra` | `guardarGestion` → `registrarGestion`. `comentarioObligatorio` en `src/modules/atus/lib/validacionGestion.ts` | Rules: `testGestionesAtadasAlAgente` (`agenteEmail` = correo de la sesión). Auto: `tests/ventanillaInventario.test.mjs`. |
| Listas del formulario: `LIST_TRAM`, `LIST_DIREC`, `LIST_AUDI`, `TIPO_CORR`, `SEXO`, `CARACTERISTICA` | `fetchListasMaestras` + `listasPorCategoria` | Auto: `tests/catalogoUnificado.test.mjs` (orden por nombre). Semilla: `infra/firestore-seed/atus-listas-org.json`, `npm run seed:atus-listas`. |
| Pestaña **Historial**: línea de tiempo (turnos + gestiones + casos) por `KEY_ATUS` | `TimelineCiudadano` → `fetchTimelineCiudadano` → `fetchGestionesByKey` | Manual. No abre el detalle ni permite editar (eso está en la matriz como falta). |
| **Siguiente visitante** limpia el formulario tras el comprobante | `siguienteVisitante` | Manual |

`AtusPanel` (`src/modules/atus/components/AtusPanel.tsx`) es otra superficie: buscar/guardar/borrar espejo y asegurar la cola de registro. No sustituye el formulario de Ventanilla.

### 2.3 Kiosco, espejo y tickets (contexto; no son la pantalla, sí la comparten)

| Pieza | Archivo | Regresión |
|-------|---------|-----------|
| Consulta DUI del kiosco contra el Web App legado (`?dui=`) o proxy | `src/modules/presencial/api/atusLookup.ts` | Manual. El hallazgo de seguridad está en §6. |
| Alta desde PDF417 si el lookup legado está encendido | `registrarEnAtus` en el mismo archivo | Manual |
| Espejo Sheet → `atusEspejo/{keyAtus}` | `gas/atus/SyncEspejoAtus.js` (property `ATUS_SHEET_ID`) | Rules: get anónimo sí, list no (`testAtusEspejoGetAllowed`, `testAtusEspejoListDenied`) |
| Índice telefónico | `gas/atus/SyncTelIndexAtus.js`, colección `atusTelIndex` | Rules: `testAtusTelIndexStaffGet` |
| Ticket público sin datos personales | `turnosPublicos` | Rules: `testTurnoPublicoGetAnonimo`, `testTurnoPublicoRechazaPii`, `testVentanillaNoPuedeFiltrarPiiEnTurnoPublico` |

### 2.4 Checklist manual (regresión de lo que no tiene prueba automática)

Correr en local (`npm run dev`) con un usuario de ventanilla y una sede de prueba. Documentos ficticios (`000000012`). No usar datos de personas reales.

1. Elegir sede, dirección y cola que no sea de registro. Llamar siguiente, rellamar, iniciar, finalizar. Los cuatro botones respetan el estado.
2. Con el turno en llamado, «No se presentó». Con el turno en atención, ese botón no aplica.
3. Reencolar a otra cola y comprobar que el código no cambia.
4. PDF ticket y PDF cierre diario abren un archivo con el código del turno, sin pedir datos de hoja.
5. Cambiar el día operativo (o esperar el corte) y ver contadores en cero. Cubierto en lógica por la prueba de `fechaOperativa`; la UI se confirma aquí.
6. Cola de registro: aparece ATUS-SIAC. Buscar un documento que no existe, guardar, volver a buscar y ver la ficha del padrón.
7. Buscar un documento que solo está en el espejo: aviso de verificar y guardar.
8. Emitir servicio (turno nuevo o reencole del mismo número) y ver el comprobante.
9. Pestaña Visitante: guardar una gestión de orientación y otra de correspondencia (remitente, destinatario, asunto, tipo).
10. Pestaña Historial: la gestión recién guardada aparece como ATUS. No hay botón de editar (brecha conocida).
11. Ticket colectivo: dos documentos ficticios, un servicio, un solo grupo.
12. Cuenta sin módulo ATUS en cola de registro: el panel explica el permiso y la botonera de cola sigue operable.
13. AUDITOR no abre `/ventanilla`.

---

## 3. Matriz de brechas (legado → Ventanilla)

Estados: **existe** (paridad de uso), **parcial** (hay camino pero no el contrato del legado), **falta**.

| Función legado | Dónde está en SIAC | Estado | Punto de extensión (no reescribir el componente) |
|----------------|--------------------|--------|--------------------------------------------------|
| `buscarUsuario(tipoId, id)` → `KEY_ATUS` | `buscarCiudadano` + `construirKeyAtus` | Existe | — |
| `agregarUsuario` | `upsertCiudadano` cuando no hay ficha | Existe | — |
| `modificarUsuario` + hoja `Log_DatoUsuario` (diff del antes) | `upsertCiudadano` pisa la ficha y agrega un snapshot en `versiones`. No escribe `auditLog` (el `actorEmail` no genera entrada). Cualquier rol que opera puede modificar; el legado solo deja a la columna `modifier` de Config. | Parcial | Nueva escritura de diff en `auditLog` dentro de `upsertCiudadano`, sin cambiar el formulario. El rol que modifica sigue siendo el de SIAC (`canOperar`), no una lista de correos. |
| `searchUserDataAndGestiones` (usuario + lista de gestiones en la misma respuesta) | Buscar llena la ficha. Las gestiones se cargan aparte en la pestaña Historial. | Parcial | El historial ya llama `fetchGestionesByKey`. No hace falta un endpoint combinado. |
| `getAllGestionListData` (servicio, tipo, dirección visitada, oficina, tipo de audiencia, tipo de documento) | `listasMaestras`: `LIST_TRAM` (servicio/trámite + `valorExtra` = tipo), `LIST_DIREC` (oficina), `LIST_AUDI`, `TIPO_CORR`. Tipo de documento de identidad está fijo en `TIPOS_DOCUMENTO_ATUS`, no en una lista. | Parcial | Si el tipo de documento debe administrarse en la app, nueva categoría de lista y el `<select>` actual lee esa categoría. No reemplazar el formulario. |
| Catálogos editables en la app, con auditoría, sin hojas | Mantenimiento → Listas. Rules: `listasMaestras` create/update solo `adminNacional()` y `docAuditadoCrear` / `docAuditadoActualizar` (`auditLog`). Baja = `activo: false`. | Existe | — |
| `registrarGestion` con `ROWID` `yyMMddHHmmssSSS` + aleatorio, comentario siempre obligatorio, institución obligatoria | `registrarGestion` crea `gestiones/{id}` (id de Firestore, no ROWID). Comentario obligatorio solo en `CORRESPONDENCIA`, `V_PERS`, `V_COLAB`, `PROVEEDORES`, `CFL`. Institución = campo libre «Proviene», opcional. Abre o vincula `casos`. | Parcial | Campo opcional `legacyRowId` en el alta, sin cambiar la firma que ya usa el formulario. Institución: el input «Proviene» ya está; hacerlo obligatorio es un ajuste de validación en `registrarGestion`, no un formulario nuevo. |
| `modificarGestion` + `Log_Gestiones` | No hay función de edición. `clavesGestionOk()` en `firestore.rules` solo deja cambiar estado, prioridad, citas y avisos de Call Center. Un update del comentario o la dirección de una gestión ATUS lo rechaza la regla. | Falta | Función nueva `modificarGestion` en `src/modules/atus/api/gestiones.ts` y un diálogo nuevo. La pestaña Historial solo lo monta. Hace falta ampliar la lista blanca de `gestiones` (o una subcolección de revisión) y dejarlo señalado en el PR de esa fase. El historial `gestiones/{id}/historial/{rev}` ya existe para el patrón de revisión; hoy no lo dispara el formulario ATUS. |
| `getGestionesPorKeyAtus` | `fetchGestionesByKey` + línea de tiempo | Existe como lista | — |
| `getGestionDetalle(rowId)` con conteo de modificaciones, último agente y última fecha | La línea de tiempo muestra título, fecha, canal y un detalle corto. No hay ficha ni auditoría. | Falta | Componente nuevo de detalle, abierto desde la fila del historial. |
| Permisos por hoja Config (`modifier` / `access` / `consult`) | Roles SIAC. Ver §5. | Existe (modelo distinto, el que pidió el negocio) | No portar listas de correos. |
| `apiSiacLookupDui` / `doGet?dui=` | El kiosco puede llamar esa URL. Además lee `atusEspejo` sin sesión. | Parcial y con hallazgo | §6. No se cierra en este inventario. |
| `apiSiacRegistrar` (alta anónima marcada `SIAC-KIOSCO`) | Alta de kiosco por PDF417 hacia el Web App, y alta de ventanilla con sesión. | Parcial | La ventanilla ya registra con sesión. El alta anónima del kiosco se decide en la fase de seguridad. |
| `SyncEspejoAtus` (Sheet usuarios → Firestore) | `gas/atus/SyncEspejoAtus.js`, idempotente por hash de fila | Existe para el padrón | No duplica `KEY_ATUS`: el id del documento es la llave. |
| Espejo o importación de **gestiones** | No hay sync de la hoja `Gestion` ni de `Log_Gestiones`. | Falta | Script nuevo, idempotente por `legacyRowId`, sin tocar el formulario. |
| País (Centroamérica / resto) obligatorio en el legado cuando el control está visible | `CiudadanoDoc.paisId` existe; el formulario de Ventanilla no lo pide. | Falta en la UI | Campo opcional en el mismo grid de datos del visitante, alimentado por lista, no por código escrito. |
| Tutorial de la UI GAS | No está en SIAC | Fuera de paridad operativa | No se porta. |
| Reporte Looker de consulta ATUS | No hay panel. El patrón de supervisión del Call Center sí está. | Falta | §7. Página o pestaña nueva; no se reescribe `ProductividadPanel`. |
| Plan de corte (legado vivo 3 días después de las pruebas) | El espejo de usuarios permite convivir. No hay documento de corte ni interruptor. | Falta el plan operativo | §8. |

### 3.1 Qué no se toca al cerrar brechas

Estas funciones quedan como están. Una fase posterior solo agrega al lado:

- Selectores Sede / Dirección / Cola, mixto, alcance y puesto.
- Llamar, rellamar, iniciar, finalizar, reencolar, no se presentó.
- PDF ticket y PDF cierre diario.
- Contadores, cronómetros, aviso de TV, fila en espera, reencole en grupo.
- Datos del visitante, buscar, limpiar, guardar, ticket colectivo, gestión colectiva.
- Pestañas Atención, Visitante e Historial, y la botonera de servicios.

---

## 4. Modelo de datos

### 4.1 Visitante

Legado, hoja `dba_DATOS_USUARIO` (índice 0):

`KEY_ATUS`, `TIPO_ID`, `ID_USUARIO`, `FECHA_REG`, `PAIS_ID`, `AGENTE_REG`, `NOMBRE`, `APELLIDO`, `SEXO`, `CARACTERISTICA`, `FECHA_MOD`, `AGENTE_MOD`.

`KEY_ATUS` = tipo + número, sin separador extra (`DUI-` + `000000012` → `DUI-000000012`). El id de documento en SIAC es esa misma cadena, en mayúsculas. Por eso un alta y un espejo no crean dos fichas.

SIAC, `ciudadanos/{keyAtus}`:

| Campo SIAC | Equivale a |
|------------|------------|
| `keyAtus`, `tipoDoc`, `docNorm` | KEY, tipo, número |
| `nombres`, `apellidos`, `nombreCompleto` | NOMBRE, APELLIDO |
| `sexo` `H`/`M` | SEXO (el legado también trae `MASCULINO`/`FEMENINO`; `mapSexoLegacy` lo traduce) |
| `caracteristica` | CARACTERISTICA |
| `paisId` | PAIS_ID (sin control en Ventanilla) |
| `telefono`, `correo` | No están en la fila del legado; sí en el formulario SIAC |
| `creadoEn` / `creadoPor`, `actualizadoEn` / `actualizadoPor` | FECHA_REG / AGENTE_REG, FECHA_MOD / AGENTE_MOD |
| `origen` `SIAC` o `ATUS_LEGACY` | Marca de procedencia |

Proyección pública `atusEspejo/{keyAtus}`: solo `keyAtus`, `tipoDoc`, `docNorm`, `nombre`, `actualizadoEn`, `fuente`. Sin sexo, característica, teléfono ni correo.

Bitácora de ficha: `ciudadanos/{key}/versiones` (append-only en rules). El legado guarda el JSON anterior en `Log_DatoUsuario`.

`ciudadanosLegacy/{key}` es snapshot inmutable (rules: nadie escribe desde el cliente).

### 4.2 Gestión

Legado, hoja `Gestion`:

`KEY_ATUS`, `FECHA_REG`, `AGENTE_REG`, `TIPO_TRAMITE`, `INSTITUCION`, `DIRECCION`, `TIPO_AUDIENCIA`, `FECHA_DOC`, `REF_DOC`, `REMITENTE`, `DESTINATARIO`, `ASUNTO`, `TIPO_DOC` (tipo de correspondencia), `COMENTARIO`, `ROWID`.

SIAC, `gestiones/{gestionId}` (el mismo colección sirve a Call Center con `origen: 'CALLCENTER'`):

| Campo SIAC | Equivale a |
|------------|------------|
| `keyAtus` | KEY_ATUS |
| `registradoEn`, `agenteEmail` | FECHA_REG, AGENTE_REG |
| `tramiteCod`, `tramiteNombre`, `valorExtra` | TIPO_TRAMITE + tipo de la hoja Listas |
| `proviene` | INSTITUCION (texto libre, no obligatorio) |
| `oficinaCod`, `oficinaNombre`, `unidadId` | DIRECCION |
| `tipoAudienciaCod/Nombre` | TIPO_AUDIENCIA |
| `fechaDocumento`, `referenciaDocumento`, `remitente`, `destinatario`, `asunto`, `tipoCorrespondencia*` | bloque de correspondencia |
| `comentario` | COMENTARIO |
| `turnoId`, `casoId`, `sedeId` | No existen en la hoja; amarran la gestión a la cola |
| id de Firestore | ROWID del legado (no es el mismo formato) |

Log legado `Log_Gestiones`: `ROWID`, fecha, agente, texto de cambios. En SIAC el equivalente de diseño es `gestiones/{id}/historial/{rev}` (`antes` / `despues`), hoy usado por el update permitido de Call Center, no por una edición ATUS.

### 4.3 Listas

Hoja `Listas` (columnas que lee `getAllGestionListData`): servicio, tipo, fila de dirección visitada, display y value de oficina, tipo de audiencia, tipo de documento.

En SIAC cada fila es un documento `listasMaestras` con `codCategoria` + `codLista`. Semilla en `infra/firestore-seed/atus-listas-org.json`. La dirección vinculada al trámite (`direccionVinculada`) preselecciona la oficina; si no viene, el agente elige.

### 4.4 Validación que ya aplica

| Regla | Dónde |
|-------|--------|
| DUI: 9 dígitos, sin guion. Residencia, DCA y pasaporte: 5 a 20 caracteres `A-Z0-9-`. | `numeroDocumentoValido` |
| Nombres y apellidos obligatorios, en mayúsculas. | `upsertCiudadano` |
| Sexo obligatorio `H` o `M`. `MASCULINO`/`HOMBRE` → `H`; `FEMENINO`/`MUJER` → `M`. No se usa la primera letra. | `assertSexo`, `mapSexoLegacy` en `src/modules/atus/lib/fichaVisitante.ts`. La rule rechaza cualquier otro valor. |
| Característica obligatoria en el legado; en Ventanilla es opcional y el default visible es `NINGUNA`. Se mantiene así para no cambiar la pantalla. | Formulario |
| Comentario obligatorio solo en trámites de bitácora pura. Audiencia exige tipo. Correspondencia exige remitente, destinatario, asunto y tipo. Oficina obligatoria. | `registrarGestion` |
| El legado exige comentario e institución en toda gestión. Eso es brecha de validación (§3), no un bug de la botonera. | — |
| `agenteEmail` de la gestión = correo de la sesión. | `firestore.rules` `gestiones` create |
| Kiosco anónimo no lee `ciudadanos`. | rule `isStaff()` |

---

## 5. Permisos

El legado autoriza con tres columnas de correos en la hoja `Config` (caché 5 minutos):

| Columna | Efecto |
|---------|--------|
| `access` | `hasGeneralAccess`: sin el correo, el HTML no opera |
| `modifier` | `modificarUsuario` y `modificarGestion` |
| `consult` | Declarada; la UI de consulta cuelga de la misma sesión Google |

SIAC no usa esas listas. El rol vive en `users/{uid}.roles`.

| Rol SIAC | Ventanilla | Padrón y gestión ATUS | Listas | `auditLog` |
|----------|------------|------------------------|--------|------------|
| VENTANILLA (AGENTE SIAC) | Opera su alcance de sede/cola | Lee y escribe | No administra | No lee el log de admin |
| SUPERVISOR | Opera y asigna puesto | Lee y escribe | No | Según rules de historial de gestión: sí lee `gestiones/historial` |
| ADMIN / ROOT | Nacional | Lee y escribe | Sí, con ticket de auditoría | Sí |
| ADMIN_SEDE | Su sede | Lee y escribe en su alcance | No el catálogo nacional | — |
| AUDITOR | No entra a `/ventanilla` | Lee padrón y gestiones; no escribe | Lee | Lee |
| Anónimo (kiosco) | No | No lee padrón. Get de un `atusEspejo/{key}` concreto. No puede listar. | Lee listas (públicas) | No |

`canOperar()` en rules = ROOT, ADMIN, ADMIN_SEDE, SUPERVISOR, VENTANILLA. Es el reemplazo de `access` + `modifier`. No hay rol «solo consulta» dentro de Ventanilla: quien entra, opera. La consulta amplia es AUDITOR, fuera de esta pantalla, y la reportería de la fase correspondiente.

---

## 6. Hallazgo: consulta por DUI sin sesión

`doGet` del legado, si viene `?dui=`, llama `apiSiacLookupDui` y responde `{ registrado, nombre? }` sin token y sin correo de agente. El despliegue previsto del propio script es «cualquiera». El nombre sale en claro.

En SIAC hay dos caminos, y los dos hay que tenerlos en cuenta al cerrar el hallazgo:

1. `src/modules/presencial/api/atusLookup.ts` sigue pudiendo pegarle a esa URL (`VITE_ATUS_LOOKUP_ENABLED=S`). Mientras apunte al Web App legado, el nombre sigue saliendo sin sesión.
2. `atusEspejo/{keyAtus}` permite `get` anónimo y el documento incluye `nombre`. Es a propósito para el kiosco (doc 28 / doc 29), con `list` denegado. También devuelve el nombre a quien conozca la llave.

Criterio para la fase de seguridad (no aplicado en este inventario): la consulta por documento en la app exige sesión con rol, o un token de dispositivo/kiosco. La respuesta pública, si sigue existiendo para emitir turno, no debe llevar más que `registrado` (y, si hace falta para el ticket, un nombre ya recortado). El padrón completo (`sexo`, característica, teléfono, correo, gestiones) no sale por ese canal. Hoy el padrón ya está detrás de `isStaff()`; el hueco es el nombre en el espejo y en el `doGet` legado.

No se cambia `firestore.rules` en este entregable: cerrar el `get` anónimo sin el token de kiosco dejaría el kiosco sin identificación.

---

## 7. Reportería (aún no implementada)

El tablero Looker citado (`…/9dc2c99f-66ca-465a-8432-1e9c9770a0f9/page/p_bu915i8gud`) no se abre desde aquí. Las métricas salen de las columnas de `Gestion` + la ficha:

- Gestiones por fecha (`FECHA_REG` / `registradoEn`)
- Tipo de trámite (`TIPO_TRAMITE` / `tramiteCod`)
- Institución (`INSTITUCION` / `proviene`)
- Dirección visitada (`DIRECCION` / `oficinaNombre`)
- Tipo de audiencia
- Tipo de documento de la gestión (correspondencia) y, en el cruce con el padrón, tipo de identidad (`tipoDoc`)
- Agente (`AGENTE_REG` / `agenteEmail`)
- Sede (`sedeId`; el legado no la tiene en la fila: en SIAC sí, porque la gestión nace en Ventanilla)
- Visitantes nuevos frente a recurrentes: primera `FECHA_REG` del usuario vs. gestiones de días posteriores. En SIAC: `creadoEn` de `ciudadanos` contra `registradoEn` de otras gestiones del mismo `keyAtus`.

Patrón ya usado por los informes de supervisión del Call Center, a copiar sin reescribirlo:

| Pieza | Archivo |
|-------|---------|
| Panel con filtros, botón Consultar, aviso de permiso y tope de días | `src/modules/supervision/components/ProductividadPanel.tsx` |
| Consulta a Firestore por rango | `consultarTurnosProductividad` en `src/modules/supervision/api/productividad.ts` |
| PDF y Excel del resultado | `pdfInformeProductividadConsulta`, `descargarExcelProductividad` |
| Dónde vive en la navegación | `SupervisionPage`: área Toma de turno, pestaña Productividad, monta `<ProductividadPanel />` |
| Rol | `hasAnyRole` / `canAccess` en esa página; no un iframe abierto a cualquiera |

La consulta ATUS sería un panel nuevo al lado de ese (pestaña o ruta propia), leyendo `gestiones` con `origen` distinto de `CALLCENTER`, con los filtros de la lista de arriba. El embed Looker, si más adelante se conserva, sigue el otro patrón ya existente: URL en `siacOperativo.tableroLookerUrl` (`SiacOperativoPanel`), no una URL pegada en el código. Para el lunes operativo de ventanilla, la consulta nativa es la que no depende de que el reporte de Studio esté compartido.

---

## 8. Convivencia y corte (diseño; el legado no se apaga aquí)

El sistema de hojas sigue atendiendo hasta tres días después de las pruebas funcionales de Ventanilla. Nada de este inventario lo bloquea.

Operación en paralelo:

1. **Lectura.** `sincronizarEspejoAtus` sigue copiando `dba_DATOS_USUARIO` → `atusEspejo/{keyAtus}`. Ventanilla, al buscar, lee padrón y si no está cae al espejo. Guardar promueve la ficha a `ciudadanos` con el mismo id. No se crea una segunda llave.
2. **Escritura doble, temporal.** Mientras tanto, el agente que aún use el Apps Script escribe en la hoja. El espejo lo trae a SIAC en la siguiente corrida. Quien ya use Ventanilla escribe en Firestore. No hay sync de vuelta Firestore → Sheet en el código actual: una ficha creada solo en SIAC no aparece en el legado hasta un export explícito. Hay que decirlo en el puesto durante los tres días (un solo sistema por visitante nuevo, o aceptar que el legado no ve el alta de SIAC).
3. **Gestiones.** No hay espejo de la hoja `Gestion`. Un import auditado, cuando se haga, debe ser idempotente: documento `gestiones` con `legacyRowId` = ROWID, `create` si no existe ese id, sin segundo documento. Corridas repetidas no duplican.
4. **Corte (cuando el propietario lo autorice, no en este cambio).** Dejar de desplegar el Web App como «cualquiera»; apagar `VITE_ATUS_LOOKUP_ENABLED` o apuntarlo a un lookup con token; pausar el trigger del espejo el día acordado; conservar las hojas en solo lectura una semana; no borrar `Log_DatoUsuario` ni `Log_Gestiones`.

Script Properties que el propietario ya administra (no van al git): `DBA1_ID`, `DBA_GESTION_ID`, `DBA_LOG_USUARIO`, `DBA_LOG_GESTIONES` en el proyecto legado; `ATUS_SHEET_ID` y `ATUS_SHEET_TAB` en el script de espejo SIAC.

---

## 9. Puntos de extensión reservados

Cuando llegue la ruta por fases, el orden de enganche es este. Ninguno reemplaza el JSX actual de la botonera ni el grid de datos del visitante.

| Hueco | Dónde se agrega |
|-------|-----------------|
| Diff de ficha en `auditLog` | Cierre de `upsertCiudadano` (`src/modules/atus/api/ciudadanos.ts`) |
| Editar gestión + detalle | Funciones nuevas en `src/modules/atus/api/gestiones.ts`. UI: componente nuevo montado en la pestaña Historial de `FormularioAtusSiac` (un botón por fila, no un formulario paralelo). |
| Rules de esa edición | `firestore.rules`, función `clavesGestionOk` o el `historial` ya definido. Hay que publicarlas aparte; fusionar a `main` no despliega rules por sí solo si el workflow de rules es manual, y este inventario no las toca. |
| Import de gestiones | Script nuevo bajo `scripts/`, id `legacyRowId`. |
| Consulta / reporte | Componente nuevo junto a `ProductividadPanel`, registrado en `SupervisionPage` como pestaña adicional. |
| Consulta DUI | Token o sesión en el lookup; recortar `nombre` del canal anónimo. Coordinado con kiosco. |
| País en la ficha | Un selector más en el grid existente, lista maestra, no un código escrito a mano. |

---

## 10. Verificación de este entregable

- Inventario contrastado con `VentanillaPage.tsx`, `FormularioAtusSiac.tsx`, `ciudadanos.ts`, `gestiones.ts`, `turnos.ts`, `firestore.rules` y `Codigo.js` del legado.
- Prueba nueva de regresión de las funciones puras que la pantalla ya usa: `tests/ventanillaInventario.test.mjs` (incluida en `npm run test:unit`).
- Las funciones puras que la pantalla ya llamaba se movieron a `lib/` y se reexportan desde el mismo sitio (`ciudadanos.ts`, `gestiones.ts`, `turnos.ts`). `VentanillaPage` y `FormularioAtusSiac` no se editaron.
- `esColaRegistro` lee `import.meta.env` con encadenamiento opcional: bajo Vite el valor es el de siempre; el test unitario puede llamarla sin el objeto `env` de Vite.
- No se desplegó Hosting ni rules.
