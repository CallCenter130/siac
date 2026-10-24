# Despliegue F0-SEG

Ticket: SIAC-2026-10-0001. Este documento no ejecuta nada. Cada etapa la corre el responsable indicado, con verificación y rollback.

`firestore.rules` de esta rama es la etapa E4 (exige historial, auditoría y cierra roles al cliente). `firestore.rules.e2` es la instantánea anterior: sirve de rollback y de reglas que todavía aceptan el formato nuevo porque no tenían `hasOnly` en esas escrituras.

Desde Ventanilla + ATUS, `firestore.rules.e2` lleva además los bloques de `ciudadanos` (ficha auditada para todos los roles), `atusEspejo` (nombre corto) e `importRuns`, idénticos a los de E4 (lo comprueba `tests/ventanilla.reglasE2.test.mjs`). Lo propio de E4 (alcance de ADMIN_SEDE por sede, auditLog estricto, historial) sigue sin portarse. `npm run test:rules` corre contra los dos archivos.

## Etapas

| Etapa | Qué | Responsable | Verificación | Rollback |
| --- | --- | --- | --- | --- |
| E0 | Workflow `e0-admin-sede-sin-sede.yml`. Quita `ADMIN_SEDE` si no hay sede. No asigna sede. Orden: dryRun en DEV, dryRun en PROD, aplicar con ticket. | Usuario | Conteo. Hashes HMAC de `users` solo si existe el secreto `SIAC_E0_HASH_KEY`. Sin correo ni nombre | Otro cambio auditado, con sede, por `gestionarAccesoUsuario` cuando E3 y la bandera estén activos |
| E1 | Front compatible por Hosting (`firebase-deploy.yml`). Las reglas vigentes aceptan las escrituras nuevas. | Usuario | Prueba de sede, invitación y un turno | Redesplegar el front anterior |
| E2 | Workflow `firebase-deploy-firestore.yml`, input `reglas-e2`: el runner copia `firestore.rules.e2` sobre `firestore.rules` y publica `--only firestore:rules`. Observar `permission-denied` 24–48 h. | Usuario | Emulador contra `firestore.rules.e2` | Volver al archivo previo |
| E3 | GAS: `:commit` auditado, historial y caché `siacFsTok`. `scripts/deploy-gas.ps1 --deploymentId`. Nunca un deployment nuevo. `VITE_SIAC_ACCESO_GAS` sigue apagado. | Usuario | Cierre de cita no presentada deja historial | Redesplegar el GAS anterior al mismo deployment |
| E3-ROLES | Push de roles a SICAP. El interruptor nace apagado. Ver el detalle de esta etapa más abajo. No se ejecuta desde el repositorio. Después de E3, y antes de E4, se puede poner `VITE_SIAC_ACCESO_GAS=true` y volver a publicar Hosting. | Usuario | OK, DUPLICADO, FIRMA_INVALIDA, cuadre `hash_ok` y acceso DOMAIN | Cualquier valor distinto de `true` en el interruptor de roles. La bandera de acceso solo vuelve a vacío si E4 no está publicada, o después de `reglas-e2` |
| E4 | Workflow input `reglas-e4`: publica `firestore.rules` con `--only firestore:rules`. Exige `VITE_SIAC_ACCESO_GAS=true` ya publicada en Hosting y verificada (el input `bandera_acceso` del workflow). No apagar la bandera mientras E4 esté en vigor. | Usuario | `npm run test:rules` y una escritura de acceso por GAS | Input `reglas-e2` primero. Solo después se puede apagar la bandera |
| Índices | Workflow input `indices`: `--only firestore:indexes`. | Usuario | La consola muestra el índice compuesto | No borrar índices en uso |
| E5 | Rol por acción ya está en el GAS. Pasar a strict solo si `estadoAuthSiac()` lleva N días hábiles sin ausentes y `FIREBASE_PROJECT_NUMBER` está configurado: `fijarAuthModeSiac('strict')`. | Usuario | `estadoAuthSiac()` | `fijarAuthModeSiac('dual')` |

`firebase-deploy.yml` publica Hosting al fusionar en `main`. `sync-identity-json.yml` también compila el front y publica Hosting. `ci.yml` y `guard-cost.yml` compilan el front sin publicarlo. Los cuatro leen la variable de repositorio `VITE_SIAC_ACCESO_GAS`. Si no existe, el build usa `false`. Con `false` el front sigue compatible con las reglas anteriores a E4. Con la bandera encendida, si la ficha tiene que fijar sede, llama primero a GAS y escribe `fichaCompletadaAt` solo cuando la respuesta es `ok: true`.

## Bandera en el build de Hosting

La bandera no va en el código. Vive en la variable de repositorio de GitHub `VITE_SIAC_ACCESO_GAS`.

1. GitHub → Settings → Secrets and variables → Actions → Variables. Crear o editar `VITE_SIAC_ACCESO_GAS`. El valor es `true` o `false`. Si la variable no existe, el workflow usa `false`.
2. Relanzar el deploy de Hosting: Actions → Deploy SIAC — Firebase Hosting → Run workflow, o un push a `main` que dispare `firebase-deploy.yml`. `sync-identity-json.yml` usa la misma variable: si se corre con `false`, el sitio queda con la bandera apagada.
3. En el log, el paso «Bandera de acceso efectiva» imprime `bandera_acceso_efectiva=true` o `bandera_acceso_efectiva=false`. Ese es el valor que recibió `npm run build`. El paso siguiente falla si `dist` no contiene exactamente `bandera-acceso=` seguido de ese valor.
4. En el sitio publicado, abrir los JS de `/assets/` que referencia `index.html` y buscar `bandera-acceso=`. Tiene que coincidir con el log del build que se desplegó. En la sesión, `globalThis.__SIAC_BANDERA_ACCESO` repite la misma marca.

Orden obligatorio:

- La bandera tiene que estar encendida y verificada en el Hosting publicado antes de `reglas-e4`.
- Mientras E4 esté vigente, la variable sigue en `true` y no se vuelve a publicar Hosting con `false`.
- Rollback: publicar `reglas-e2` primero (`firebase-deploy-firestore.yml`, objetivo `reglas-e2`) y, solo después, poner la variable en `false` y volver a publicar Hosting.

## Bandera y reglas E4

E4 no admite la bandera apagada. Con las reglas E4, la ficha que todavía no tiene sede, `upsertUser`, las invitaciones y los borrados de usuario o invitación se deniegan si el cliente escribe directo en Firestore. Por eso `reglas-e4` solo se publica cuando `VITE_SIAC_ACCESO_GAS=true` ya está en el Hosting publicado y se comprobó en el log (`bandera_acceso_efectiva=true`) y en el JS publicado (`bandera-acceso=true`).

Mientras E4 esté vigente la bandera sigue encendida. El rollback es publicar `reglas-e2` primero (`firebase-deploy-firestore.yml`, objetivo `reglas-e2`) y, solo después, volver a publicar Hosting con la variable en `false`.

Si la bandera está apagada y esa escritura recibe `permission-denied`, la pantalla muestra que hay que encenderla, publicarla y verificarla, y que el rollback de E4 es `reglas-e2`.

`upsertKbFichaIdentidad` (`src/modules/conocimiento/api/kbFichas.ts`) y, con la bandera apagada, `upsertUser`, `upsertUserInvite`, `deleteUserProfile` y `deleteUserInvite` (`src/modules/mantenimiento/api/usersDevices.ts`) no dejan auditoría. La auditoría de esas rutas llega con E4 y la bandera encendida (el acceso de usuarios pasa por GAS; la ficha de conocimiento no lleva `_rev` en las reglas y no puede usar `escrituraAuditada` sin ampliar `kbIdentidadKeysOk`). Los dispositivos sí usan `escrituraAuditada`.

## Pantallas

| Etapa | Pantallas |
| --- | --- |
| E1 | Mantenimiento (sedes, usuarios, dispositivos), ventanilla, captura CC, ficha personal |
| E3 | Sin pantalla nueva; el cierre de citas es un trigger |
| E3-ROLES | Usuarios, invitación, primer login, ficha personal |
| E4 | Las mismas, más historial en gestión, caso y turno |
| E5 | Toda acción de la Web App con usuario |

## Coste estimado frente a la cuota Spark

La cuota gratuita de Firestore ronda 50 000 lecturas y 20 000 escrituras al día. Cada operación de abajo es un caso típico, no un pico.

| Operación | Lecturas | Escrituras |
| --- | --- | --- |
| Alta auditada de un catálogo | 1 (el antes) + 1 en reglas | 2 (documento y `auditLog`) |
| Update de gestión o caso | 1 | 2 (documento e `historial`) |
| Update de turno | 1 dentro de la transacción | 1 (el historial va en el mismo documento) |
| `gestionarAccesoUsuario` | 2 (actor y destino) | 2, o 3 si encola `sicapOutbox` |
| Push de la cola | 1 por evento | 1 de estado |
| Cuadre diario | 1 por página de 300 usuarios | 1 de auditoría + 1 por discrepancia |

## Etapa E0

Nadie edita perfiles en la consola ni en hojas. La corrección sale del workflow, con el environment de GitHub, un ticket y una entrada en `auditLog`.

El runbook no define una sede que asignar. La acción de `aplicar` es `quitar-admin-sede`: borra el rol `ADMIN_SEDE` y deja `sedeIds` como está. En `firestore.rules`, `isAdmin()` trata `ADMIN_SEDE` como administración aunque `sedeIds` esté vacío; `enMiSede()` exige una lista con al menos una sede. Quitar el rol deja el perfil sin privilegio efectivo de `ADMIN_SEDE`. Los demás roles y `activo` no se tocan. No hay un campo de «sede pendiente» que las reglas lean, así que no se inventa uno ni se inventa una sede.

También se revisan `userInvites`. Al reclamar, `claimValido` copia `roles` y `sedeIds`. Una invitación con `ADMIN_SEDE` y sin sede volvería a abrir el mismo hueco. El id de `userInvites` es el correo: el log imprime solo el conteo de esa colección, nunca un hash.

`dryRun` no escribe. El log trae conteos (`candidatos`, `candidatosUsers`, `candidatosInvites`). El hash corto de un uid de `users` es HMAC-SHA256 con el secreto `SIAC_E0_HASH_KEY` (se documenta el nombre; el valor no entra al repositorio ni al log). Si ese secreto falta, no se imprimen hashes, solo conteos. El log de Actions no imprime correos ni nombres. Si el script falla, imprime el código o el tipo del error, no el mensaje: el mensaje de Firestore puede traer una ruta con correo.

`aplicar` escribe en transacción, una por documento. Cada documento modificado de `users` y de `userInvites` sube `rolesVersion` en 1 (si el campo faltaba, queda en 1) para que el push de roles a SICAP y las cachés vean el cambio. `auditLog/{coleccion}__{id}__{rev}` se crea con `tx.create()`: una segunda pasada no puede pisar la auditoría. El registro lleva el ticket, el antes y el después, `ts` de servidor y `origen: workflow-e0`. `actorUid` queda `github:` más el actor. `actorEmail` y `updatedBy` guardan el usuario de GitHub de la corrida (`github.actor`), no un buzón institucional: el nombre del campo `actorEmail` es el del modelo de auditoría. La segunda pasada ya no encuentra el rol y no escribe.

La cuenta de servicio, si trae `project_id`, tiene que coincidir con el proyecto ya validado del entorno. Si no coincide, el script aborta. `initializeApp` usa ese proyecto validado (`projectId: proyecto`), no el de la cuenta.

Antes del primer uso en PROD, el dueño configura el environment:

1. GitHub → Settings → Environments → New environment → `production-e0`.
2. Required reviewers: al menos el dueño. Deployment branches: solo `main`.
3. Environment `siac-dev` para DEV.
4. Variable de repositorio `SIAC_GCLOUD_PROJECT_DEV`: id del proyecto DEV. No puede ser `mtpssv`. El script lo rechaza.
5. Secreto `FIREBASE_SERVICE_ACCOUNT_SIAC_DEV`: cuenta de servicio de ese proyecto. El nombre se documenta aquí; el valor no entra al repositorio. PROD usa el proyecto de `VITE_FIREBASE_PROJECT_ID` (`mtpssv`).
6. Secreto `SIAC_E0_HASH_KEY`: clave HMAC-SHA256 del hash corto de los uid de `users`. Solo se documenta el nombre. Si falta, el log imprime conteos y no hashes.
7. El secreto de repositorio `FIREBASE_SERVICE_ACCOUNT_SIAC` debería pasar a ser secreto del environment `production-e0`. Así la aprobación de ese environment es la barrera que suelta la credencial de PROD. Hoy el workflow todavía lo lee como secreto de repositorio. Este paso lo hace el dueño; este cambio no mueve el secreto.

Si `production-e0` no tiene revisores, GitHub lo crea en el primer despacho sin pedir aprobación. Hay que dejar los revisores puestos antes de ese despacho.

Orden:

1. DEV, modo `dryRun`, ticket `SIAC-AAAA-MM-NNNN`, corrección `quitar-admin-sede`. Revisar el conteo. Los hashes de `users` aparecen solo si `SIAC_E0_HASH_KEY` está definido.
2. PROD, modo `dryRun`. El environment `production-e0` pide aprobación. Revisar el conteo.
3. PROD, modo `aplicar`, con el mismo ticket.

El workflow admite un solo despacho a la vez (`siac-e0-admin-sede`) y no cancela uno que ya esté escribiendo.

Cuando E3 y `VITE_SIAC_ACCESO_GAS` estén activos, la sede se asigna con `gestionarAccesoUsuario` (motivo `cambio de sede` o `cambio de rol`). Hasta entonces esta herramienta es la corrección.

## Etapa E3-ROLES

No se ejecuta aquí. El contrato está en `gas/docs/API-ROLES-PUSH-SICAP.md`.

1. En DEV, el usuario carga las Script Properties `SICAP_ROLES_PUSH_URL`, `SIAC_ROLES_PUSH_TOKEN`, `SIAC_ROLES_CUENTA_ESPERADA` y `SIAC_ROLES_ALERTA_EMAIL`. `SIAC_ROLES_PUSH_ACTIVO` sigue ausente.
2. `clasp push` en DEV. El editor GAS, con la cuenta `asesorialaboral@mtps.gob.sv`, tiene que volver a autorizar el proyecto: el manifiesto suma el alcance de solo lectura de Drive para el Bearer hacia el web app DOMAIN. Los triggers que ya existían siguen después de esa reautorización.
3. Prueba con SICAP DEV: un evento de prueba responde OK; el mismo evento, DUPLICADO; la firma alterada, FIRMA_INVALIDA; un cuadre de un bloque, `hash_ok: true`; el acceso DOMAIN con el Bearer (PV-1).
4. Carga inicial en `dryRun` y revisión de los conteos. La carga real lleva ticket, `SIAC_ROLES_PUSH_ACTIVO` en `true` y los triggers instalados con `asesorialaboral@mtps.gob.sv` (`instalarTriggerSicapOutbox` e `instalarTriggerCuadreRolesSicap`).
5. Lo mismo en PROD, con su propio ticket.

Rollback: poner `SIAC_ROLES_PUSH_ACTIVO` en cualquier valor distinto de `true`. Los eventos siguen en la cola.

SICAP revoca sola a quien no aparezca en el cuadre o aparezca con `activo: false`. El cuadre no otorga roles.

## Pendiente de decisión

- En `orgUnidades`, EDITOR_DG puede crear y actualizar un área con auditoría (`_rev`, `_auditId` y `auditLog`) o sin esos campos. La rama sin auditoría rechaza el documento si trae `_rev` o `_auditId`. En `servicios`, EDITOR_DG solo escribe el stub de su Dirección y esa rama también rechaza `_rev` y `_auditId`. El alta nacional de `servicios` exige auditoría. Sigue pendiente cerrar la rama sin auditoría de F8.
- El historial del turno es un mapa, no un arreglo: el SDK rechaza `serverTimestamp()` dentro de arreglos. La hora sigue siendo `request.time`.
- En `alertasSiac`, `requireAck` es bool donde las reglas lo leen. Un string ya no cumple `!= true`: la escritura se niega. Si el campo falta, `data.get('requireAck', false)` lo trata como `false`. Quien publica puede guardar `true` o `false`. La rama general solo pasa si el valor falta o es `false`.
- En modo `legacy`, `exigirIdentidadSiac_` termina antes de comprobar el rol y la acción sigue con el token estático. `exigirRolSiac_` rechaza `legacy` y también rechaza dual o strict si falta el `idToken`. Hasta E5 el modo de la Web App sigue en dual, y sin `idToken` esa comprobación ya no deja pasar.
- La opción 2 de reclamar la invitación en GAS está en `RECLAMAR_INVITACION_EN_GAS` y queda apagada.
- No hay consulta de roles en tiempo real para SICAP. Los roles llegan por el push de la parte R.

## Paso a strict

1. Ejecutar `estadoAuthSiac()` desde el editor.
2. Si `ausentes` está vacío durante los días hábiles acordados y `FIREBASE_PROJECT_NUMBER` está configurado, ejecutar `fijarAuthModeSiac('strict')`.
3. Rollback: `fijarAuthModeSiac('dual')`.

No ejecutar esos pasos como parte de este cambio.
