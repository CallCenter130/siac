# API de supervisión SICAP (solo lectura, servidor a servidor)

Endpoint de **solo lectura** para que SICAP consulte datos de supervisión del Call Center
(formularios F-02/F-03): gestiones del día y, si existe, la hora de ingreso del agente; y
folios de monitoreo de calidad (sin texto libre ni listas de hallazgos).

No crea ningún deployment ni URL nueva: vive en el mismo Web App `/exec`
(`executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`; `appsscript.json` no cambia). Se
llama por `doPost`, con `Content-Type: text/plain` y un cuerpo JSON — igual que las demás
acciones POST de este proyecto.

Archivo: `gas/siac/SupervisionSicap.js`. El cableado con `doPost` está en `gas/siac/WebApi.js`.

## Autenticación

Token de servicio **propio**, independiente de `SIAC_API_TOKEN` / `SIAC_BUZONES_TOKEN` y de
`SIAC_AUTH_MODE`. No exige ID token de Firebase ni App Check.

| Script Property | Uso |
| --- | --- |
| `SICAP_SERVICE_TOKEN` | Token vigente (mín. 16 caracteres). |
| `SICAP_SERVICE_TOKEN_ANTERIOR` | Token previo; se acepta durante la rotación. |

El valor se **carga a mano** en el editor de Apps Script (Configuración del proyecto → Propiedades
del script). No hay una función `configurarXxxToken(...)` para este token: así nunca se
genera, imprime ni registra un valor desde código.

Comparación en tiempo constante, propia de este endpoint (`sicapTokensEqual_`): no regresa al
primer acierto ni cuando las longitudes difieren (eso filtraría la longitud del secreto o cuál
de los dos tokens coincidió). Siempre se comparan el token vigente y, si existe, el anterior.

Reutiliza también la Script Property existente `SICAP_ASISTENCIA_SS_ID` (mismo Sheet
`MARCAS_SIAC` que ya usa `gas/siac/MarcasSicap.js`) para calcular `horaIngreso`. No se agrega
ninguna property nueva más allá de las dos de arriba.

## Acciones

Las tres devuelven **siempre** JSON por `ContentService`, dentro de `try/catch`. No usan
`responderPostCaptura_`/`respuestaCapturaCorta_` (esas funciones truncan la respuesta a
`{success, ok, message, url, fileId, code, ts}` y no sirven para este contrato).

### `consultaSupervisionSicap` — un agente, un día

Request:

```json
{
  "action": "consultaSupervisionSicap",
  "token": "••••••••••••••••",
  "agenteEmail": "agente.ejemplo@mtps.gob.sv",
  "fecha": "2026-10-21",
  "telefono": "7012-3456",
  "correo": "ciudadano.ejemplo@correo.test"
}
```

- `agenteEmail` (obligatorio): debe terminar en `@mtps.gob.sv` y venir **en minúsculas**.
- `fecha` (obligatoria): `yyyy-MM-dd`, hora de El Salvador, y debe ser una fecha calendario
  real (se rechaza `2026-02-30`).
- `telefono` (opcional): se normaliza con la misma lógica de `normalizarTelefonoCc`
  (8 dígitos SV; dígitos internacionales sin el troncal de planta `50300`) y se compara contra
  `telefonoLlamada` de cada gestión (comparación por dígitos, variantes `[8 dígitos, dígitos
  crudos del filtro, 503+8 dígitos]`).
- `correo` (opcional): se compara con `trim().toLowerCase()` contra `datosExtra.correoUsuario`,
  `correoRemitenteNotify` y el `keyAtus` `MAIL-<correo>` de cada gestión.
- Si llegan ambos filtros, se aplican los dos (AND).

Response (datos **ficticios**):

```json
{
  "ok": true,
  "agenteEmail": "agente.ejemplo@mtps.gob.sv",
  "fecha": "2026-10-21",
  "horaIngreso": "2026-10-21T08:02:11-06:00",
  "gestiones": [
    {
      "gestionId": "gXYZ111",
      "fechaHoraSv": "2026-10-21T09:15:03-06:00",
      "canal": "LLAMADA",
      "subcanal": "ENTRANTE",
      "tipoServicio": "ORIENTACION_LABORAL",
      "estado": "CERRADA",
      "callId": "CALL-0001",
      "extension": "3801",
      "telefonoEnmascarado": "****3456",
      "correoEnmascarado": "c***@c***.test"
    }
  ]
}
```

- `horaIngreso` es `null` si no hay marca `PRIMER_ACCESO` para esa fecha+agente en `MARCAS_SIAC`
  (por ejemplo, el agente aún no ha iniciado sesión ese día, o el Sheet no está configurado).
- `extension` es `""` si la gestión no tiene una fila correspondiente en `ccLlamadasDia`
  (se busca por `gestionId`).
- **Nunca** se incluyen: DUI, texto libre (`comentarioUsuario`, `respuestaColaborador`),
  nombre del ciudadano, ni ningún ID de Sheet/Drive.

Filtro de gestiones en Firestore: colección `gestiones`, `origen == 'CALLCENTER'`,
`agenteEmail == <agenteEmail>` y `registradoEn` dentro del **día SV**, es decir
`[fecha T06:00:00.000Z, fecha+1 T06:00:00.000Z)` en UTC (SV = UTC-6 fijo, sin horario de
verano). Esto corrige, **solo para esta acción**, el desfase de día UTC que tiene el helper
existente `_siacFsQueryPorRangoIso_` (compara contra fronteras de día UTC, no de día SV); ese
helper compartido no se modifica.

### `consultaSupervisionRangoSicap` — un agente, un rango de días

Request (fecha-hora, hora SV):

```json
{
  "action": "consultaSupervisionRangoSicap",
  "token": "••••••••••••••••",
  "desdeSv": "2026-10-01T00:00",
  "hastaSv": "2026-10-21T23:59",
  "agenteEmail": "agente.ejemplo@mtps.gob.sv"
}
```

Request (solo fecha — incluye el día completo en `hastaSv`):

```json
{
  "action": "consultaSupervisionRangoSicap",
  "token": "••••••••••••••••",
  "desdeSv": "2026-10-01",
  "hastaSv": "2026-10-21",
  "agenteEmail": "agente.ejemplo@mtps.gob.sv"
}
```

- `desdeSv` / `hastaSv`: `yyyy-MM-dd` o `yyyy-MM-ddTHH:mm`, hora de El Salvador. Si `hastaSv`
  viene **solo con fecha**, incluye ese día completo (hasta la medianoche SV siguiente).
- `agenteEmail` (obligatorio en esta versión): mismas reglas que en la acción anterior.
- `unidad`: **no soportado.** Ver la sección "Por qué no hay filtro por `unidad`" más abajo.
- Tope de **31 días** entre `desdeSv` y `hastaSv`.
- Tope de **500 gestiones** por respuesta; si se excede, la respuesta trae `truncado: true`
  y solo las primeras 500 (ordenadas por fecha/hora ascendente).

Response (datos **ficticios**, truncado por ejemplo):

```json
{
  "ok": true,
  "agenteEmail": "agente.ejemplo@mtps.gob.sv",
  "desdeSv": "2026-10-01",
  "hastaSv": "2026-10-21",
  "truncado": false,
  "dias": [
    {
      "fecha": "2026-10-01",
      "horaIngreso": "2026-10-01T08:00:42-06:00",
      "gestiones": [
        {
          "gestionId": "gABC001",
          "fechaHoraSv": "2026-10-01T09:05:11-06:00",
          "canal": "LLAMADA",
          "subcanal": "ENTRANTE",
          "tipoServicio": "DENUNCIA",
          "estado": "CERRADA",
          "callId": "CALL-1001",
          "extension": "3802",
          "telefonoEnmascarado": "****9988",
          "correoEnmascarado": "m***@d***.test"
        }
      ]
    }
  ]
}
```

Agrupación por día SV y, dentro de cada día, el mismo objeto de gestión enmascarado que en
`consultaSupervisionSicap`. Cada día trae su propio `horaIngreso` (o `null`).

### `consultaFoliosMqSicap` — folios de monitoreo de calidad (ccMonitoreoCalidad), solo lectura

Mismo token de servicio, mismo límite de 60 solicitudes/minuto y misma bitácora mínima que las
dos acciones anteriores. **Solo lectura**: esta acción nunca escribe en `ccMonitoreoCalidad`.

Request:

```json
{
  "action": "consultaFoliosMqSicap",
  "token": "••••••••••••••••",
  "agenteEmail": "agente.ejemplo@mtps.gob.sv",
  "desdeEvento": "2026-10-01",
  "hastaEvento": "2026-10-21"
}
```

- `agenteEmail` (obligatorio): mismas reglas que las otras acciones (`@mtps.gob.sv`, en
  minúsculas).
- `desdeEvento` / `hastaEvento` (obligatorios): `yyyy-MM-dd`, fecha calendario real, **ambos
  extremos inclusive**. Filtran por el campo `fechaEvento` del documento (fecha del evento/
  gestión evaluada, no la fecha de registro de la evaluación).
- Tope de **31 días** entre `desdeEvento` y `hastaEvento` (inclusive).
- Tope de **500 registros** por respuesta; si se excede, la respuesta trae `truncado: true` y
  solo los primeros 500 (ordenados por `fechaEvento` ascendente).

Response (datos **ficticios**):

```json
{
  "ok": true,
  "agenteEmail": "agente.ejemplo@mtps.gob.sv",
  "desdeEvento": "2026-10-01",
  "hastaEvento": "2026-10-21",
  "truncado": false,
  "folios": [
    {
      "folio": "MQ-2026-10-05-0001",
      "fechaEvento": "2026-10-05",
      "fechaEvaluacion": "2026-10-06",
      "evaluadorEmail": "supervisor.ejemplo@mtps.gob.sv",
      "canal": "Voz",
      "referenciaEnmascarada": "****3456",
      "tipoInteraccion": "consulta_laboral",
      "resultadoInteraccion": "resuelto_primer_contacto",
      "puntaje": 92,
      "aprobado": true,
      "incumplimientoCritico": false
    }
  ]
}
```

- `fechaEvaluacion` es el campo `fecha` del documento (fecha en que se registró/realizó la
  evaluación), distinto de `fechaEvento` (fecha del evento evaluado).
- `referenciaEnmascarada`: si el documento tiene `telefono`, se normaliza (misma lógica que
  `telefonoFmtCc.ts`) y se enmascara como `****<últimos 4 dígitos>`; si no hay teléfono pero hay
  `correoContacto`, se enmascara el correo (`c***@d***.test`). Para documentos con
  `esquema: 'v1_legacy'` que no tienen `telefono`/`correoContacto` por separado, se usa el campo
  legado `llamadaRef`, distinguiendo correo de teléfono por la presencia de `'@'`. `null` si no
  hay ninguna referencia en el documento.
- `puntaje` es el campo `score` del documento (0–100). `aprobado` e `incumplimientoCritico` son
  los campos booleanos homónimos del documento.
- **Esquema `v1_legacy`**: los documentos de monitoreo de calidad creados antes de agregar un
  campo (por ejemplo, sin `folio`, `canal`, `tipoInteraccion`, `resultadoInteraccion`,
  `aprobado` o `incumplimientoCritico`) devuelven `null` en ese campo específico — nunca se
  inventa un valor por defecto.
- **Nunca** se incluyen, bajo ningún esquema: texto libre (`hechoObservado`, `evidencia`,
  `impacto`, `comentario`, `asuntoCorreo`), la lista de `items` por criterio, `banderasRojas`
  ni `erroresCriticos`. Esta acción es de **solo lectura**: en ningún momento escribe, actualiza
  ni borra documentos de `ccMonitoreoCalidad`.

Filtro en Firestore: colección `ccMonitoreoCalidad`, `agenteEmail == <agenteEmail>` AND
`fechaEvento` dentro de `[desdeEvento, hastaEvento]` (ambos extremos inclusive). A diferencia de
`registradoEn` en `gestiones` (timestamp ISO completo), `fechaEvento` se guarda como string
`'YYYY-MM-DD'` sin componente de hora, así que la comparación lexicográfica de Firestore ya es
cronológicamente correcta — **no** aplica el desfase de día UTC/SV que sí afecta a
`registradoEn`.

**Índice compuesto requerido**: esta consulta combina una igualdad (`agenteEmail`) con un rango
(`fechaEvento`), lo que exige un índice compuesto en Firestore. Se agregó a
`firestore.indexes.json` (`collectionGroup: ccMonitoreoCalidad`, campos `agenteEmail` ASC +
`fechaEvento` ASC). **Hay que desplegarlo** (`firebase deploy --only firestore:indexes`, o desde
la consola de Firebase) antes de usar esta acción en un entorno donde no exista ya ese índice;
si no, Firestore responde con un error pidiendo crear el índice (la llamada fallará con el
mensaje genérico `No autorizado` de este endpoint, sin detalle interno).

#### Por qué no hay filtro por `unidad`

Se revisó `users/{uid}` (`src/types/siac.ts`, `SiacUserProfile`) y no existe un campo escalar
de "unidad del agente": solo hay `unidadIds: string[]` (arreglo de unidades a las que el
usuario tiene acceso, no necesariamente "su" unidad orgánica). El campo `unidadId` que sí
existe en cada gestión (`gestiones.unidadId`) representa la **oficina/unidad destino** de esa
gestión, no la unidad del agente que la atendió. Al no haber un concepto único y claro de
"unidad del agente", esta versión solo acepta `agenteEmail`. Si SICAP necesita agrupar por
unidad orgánica, se debe definir primero ese campo en `users/{uid}` (fuera del alcance de este
cambio).

## Errores

Siempre JSON, siempre con `ok: false`. Desde este cambio, toda respuesta de error incluye
además un campo `codigo` **estable** (pensado para que SICAP ramifique sin parsear el texto de
`error`, que es para personas y puede cambiar de redacción). `codigo` es uno de tres valores
fijos:

| `codigo` | Cuándo |
| --- | --- |
| `NO_AUTORIZADO` | Token ausente/inválido, o cualquier error no previsto (Firestore, Sheet, etc.) — siempre colapsa a `error:"No autorizado"`. |
| `LIMITE` | Se superaron las 60 solicitudes/minuto con el mismo token. |
| `VALIDACION` | Cualquier entrada inválida (`agenteEmail`, fechas, rango, etc.). |

Es un cambio **aditivo**: el texto de `error` no cambia, y ninguna respuesta exitosa
(`ok: true`) lleva `codigo`.

| Caso | Respuesta |
| --- | --- |
| Token ausente, vacío o que no coincide con `SICAP_SERVICE_TOKEN`/`SICAP_SERVICE_TOKEN_ANTERIOR` | `{"ok":false,"codigo":"NO_AUTORIZADO","error":"No autorizado"}` |
| `action` no es ninguna de las tres acciones de este endpoint | Cae en el `doPost` genérico existente (no es parte de este contrato). |
| Cualquier error no previsto (Firestore, Sheet, etc.) | `{"ok":false,"codigo":"NO_AUTORIZADO","error":"No autorizado"}` (fail-closed: nunca se filtra el detalle interno). |
| `agenteEmail` inválido (no `@mtps.gob.sv` o no en minúsculas) | `{"ok":false,"codigo":"VALIDACION","error":"agenteEmail inválido; debe ser @mtps.gob.sv en minúsculas."}` |
| `fecha` inválida o ausente | `{"ok":false,"codigo":"VALIDACION","error":"fecha inválida; use yyyy-MM-dd."}` |
| `desdeSv`/`hastaSv` inválidos | `{"ok":false,"codigo":"VALIDACION","error":"desdeSv/hastaSv inválidos; use yyyy-MM-dd o yyyy-MM-dd'T'HH:mm."}` |
| `hastaSv` no posterior a `desdeSv` | `{"ok":false,"codigo":"VALIDACION","error":"hastaSv debe ser posterior a desdeSv."}` |
| Rango mayor a 31 días | `{"ok":false,"codigo":"VALIDACION","error":"rango máximo 31 días."}` |
| Rango sin `agenteEmail` (y con `unidad` en su lugar) | `{"ok":false,"codigo":"VALIDACION","error":"agenteEmail es requerido (unidad no soportado en esta versión; ver gas/docs/API-SUPERVISION-SICAP.md)."}` |
| `desdeEvento`/`hastaEvento` inválidos (`consultaFoliosMqSicap`) | `{"ok":false,"codigo":"VALIDACION","error":"desdeEvento/hastaEvento inválidos; use yyyy-MM-dd."}` |
| `hastaEvento` anterior a `desdeEvento` (`consultaFoliosMqSicap`) | `{"ok":false,"codigo":"VALIDACION","error":"hastaEvento debe ser igual o posterior a desdeEvento."}` |
| Más de 60 solicitudes por minuto con el mismo token | `{"ok":false,"codigo":"LIMITE","error":"Demasiadas solicitudes, intente de nuevo en un minuto."}` |

Los mensajes de validación/límite son deliberadamente específicos (ayudan a SICAP a corregir
su llamada); solo el fallo de autenticación y cualquier error no previsto colapsan al mensaje
genérico `No autorizado` (`codigo:"NO_AUTORIZADO"`), para no revelar detalles internos.

## Límites

- **60 solicitudes/minuto** por token canónico (`trim`; el mismo valor con el que se autentica).
  Contador en `CacheService`, ventana de 1 minuto, clave = hash SHA-256 del token — nunca el
  valor. El incremento va dentro de `LockService.getUserLock()` (el Web App corre como
  `USER_DEPLOYING`, así que las peticiones paralelas no leen el mismo contador y lo pisan).
  No usa `getScriptLock()`, que ya ocupan capturas, marcas y fin de día. Si el lock no se
  obtiene, la solicitud se rechaza. Aplica a las tres acciones de este endpoint. Variantes del
  mismo token con espacios o saltos de línea alrededor no abren un contador nuevo.
- **31 días** máximo de rango en `consultaSupervisionRangoSicap` y en `consultaFoliosMqSicap`
  (en esta última, `desdeEvento`/`hastaEvento` inclusive).
- **500 gestiones/registros** máximo por respuesta en `consultaSupervisionRangoSicap` y en
  `consultaFoliosMqSicap` (con `truncado: true` si se alcanza).
- Bitácora mínima (en `CacheService`, nunca en Sheets ni en Script Properties con el token):
  últimas 50 consultas con `{fecha, accion, agenteEmail, conteo}`. Se puede revisar desde el
  editor con `verBitacoraSicap()` (nunca expone el token).

## Rotación del token

Mismo criterio que el token de la Web API existente
(`gas/docs/AUTH-Y-ROTACION-TOKEN.md`), pero con las Script Properties propias de este
endpoint:

1. Generar un secreto de al menos 16 caracteres, fuera del repo.
2. En el editor de Apps Script del proyecto SIAC de ese entorno (DEV o PROD): si ya existe un
   valor en `SICAP_SERVICE_TOKEN`, copiarlo a mano a `SICAP_SERVICE_TOKEN_ANTERIOR` (Propiedades
   del script).
3. Escribir el valor nuevo en `SICAP_SERVICE_TOKEN`. Ambos tokens (vigente y anterior) se
   aceptan hasta que se complete la rotación.
4. Entregar el valor nuevo a SICAP por un canal fuera de banda (no por correo en texto plano ni
   por un ticket público).
5. Cuando SICAP confirme que ya usa el token nuevo, borrar `SICAP_SERVICE_TOKEN_ANTERIOR` en el
   editor (Propiedades del script).

## Despliegue (para el usuario)

Este endpoint entra en el **mismo** `/exec`. No crear un deployment nuevo.

0. **Desplegar el índice compuesto de Firestore** que exige `consultaFoliosMqSicap`
   (`ccMonitoreoCalidad`: `agenteEmail` ASC + `fechaEvento` ASC, ya agregado a
   `firestore.indexes.json`): `firebase deploy --only firestore:indexes` (o crearlo manualmente
   desde la consola de Firebase → Firestore → Índices). Sin este índice, esa acción específica
   falla (las otras dos acciones de este endpoint no lo necesitan).
1. **Configurar Script Properties** en el editor de Apps Script — primero en **SIAC DEV**,
   validar, y luego en **SIAC PROD**:
   - `SICAP_SERVICE_TOKEN` — token de servicio (≥16 caracteres). Pegarlo a mano.
   - (Si se está rotando) `SICAP_SERVICE_TOKEN_ANTERIOR`.
   - Confirmar que `SICAP_ASISTENCIA_SS_ID` ya existe (la usa `gas/siac/MarcasSicap.js`); si no,
     configurarla con `configurarSicapAsistenciaSsId('<id del Sheet>')`
     (archivo `gas/siac/MarcasSicap.js`).
2. **Revisar el estado sin exponer el token**: ejecutar `estadoServicioSicap()`
   (archivo `gas/siac/SupervisionSicap.js`) desde el desplegable de funciones del editor. Debe
   mostrar `tokenConfigurado: true`.
3. **Publicar el código**: `clasp push` desde `gas/`.
4. **Nueva versión del deployment existente** (no uno nuevo): Apps Script → Implementar →
   Administrar implementaciones → editar la implementación del Web App → **Nueva versión** →
   Implementar. La URL `/exec` no cambia.
5. Entregar a SICAP la URL `/exec` (si no la tiene ya) y el token por un canal seguro.

### Funciones de editor por archivo

| Función | Archivo | Argumentos | Qué hace |
| --- | --- | --- | --- |
| `estadoServicioSicap()` | `gas/siac/SupervisionSicap.js` | Ninguno | Indica si `SICAP_SERVICE_TOKEN`/`_ANTERIOR` están configurados y si `SICAP_ASISTENCIA_SS_ID` existe. Nunca muestra valores. |
| `verBitacoraSicap()` | `gas/siac/SupervisionSicap.js` | Ninguno | Lista las últimas consultas (fecha, acción, agenteEmail, conteo). Nunca expone el token. |
| `configurarSicapAsistenciaSsId(id)` | `gas/siac/MarcasSicap.js` | ID del Sheet | Solo si `SICAP_ASISTENCIA_SS_ID` no está configurada aún (ya la usa `marcarPrimerAcceso`). |

No existe una función para **cargar** `SICAP_SERVICE_TOKEN`/`_ANTERIOR` por código: se
escriben a mano en Propiedades del script, para que el token nunca pase por un log ni por el
historial de ejecuciones de Apps Script.

## Pruebas

`tests/supervisionSicap.test.mjs` carga `gas/siac/SupervisionSicap.js` real con `node:vm`
(mismo patrón que `tests/appCheckRs256.test.mjs`) y cubre: enmascarado de teléfono/correo,
normalización de teléfono (troncal `50300`, E.164 `+503`, variantes de comparación),
normalización de correo y `keyAtus` `MAIL-`, cálculo del rango de día SV y formato
`-06:00`, parseo de `desdeSv`/`hastaSv`, validación de `agenteEmail`/fecha, rechazo sin token o
con token incorrecto, rotación (token vigente + anterior), límite de 60/min, y que
`estadoServicioSicap()` nunca incluye el valor del token.

Además cubre `consultaFoliosMqSicap`: días inclusive entre fechas, `referenciaEnmascarada`
(teléfono, correo y el fallback `llamadaRef` del esquema `v1_legacy`), la salida completa del
folio (incluyendo que nunca aparecen `hechoObservado`/`evidencia`/`impacto`/`comentario`/
`asuntoCorreo`/`items`/`banderasRojas`/`erroresCriticos` aunque estén en el documento de
origen) y, con un stub ligero del cliente Firestore REST (`_siacFsFetch_`/`_siacFsFromFields_`,
sin red real), el handler completo de extremo a extremo: filtrado por agente/rango, truncado a
500, bitácora sin token, y rechazo por token/agenteEmail/fechas inválidas o rango > 31 días.

`tests/gasClaspSyntax.test.mjs` (global, sin cambios) ya cubre este archivo nuevo: rechaza
cualquier literal `BigInt` (sufijo `n`) en todo `gas/`.
