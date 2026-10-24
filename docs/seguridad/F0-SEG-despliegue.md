# Despliegue F0-SEG

Ticket: SIAC-2026-10-0001. Este documento no ejecuta nada. Cada etapa la corre el responsable indicado, con verificación y rollback.

`firestore.rules` de esta rama es la etapa E4 (exige historial, auditoría y cierra roles al cliente). `firestore.rules.e2` es la instantánea anterior: sirve de rollback y de reglas que todavía aceptan el formato nuevo porque no tenían `hasOnly` en esas escrituras.

## Etapas

| Etapa | Qué | Responsable | Verificación | Rollback |
| --- | --- | --- | --- | --- |
| E0 | Workflow de inventario, solo lectura. Corregir a mano los ADMIN_SEDE sin `sedeIds`. | Usuario | Conteos sin PII | No escribe |
| E1 | Front compatible por Hosting (`firebase-deploy.yml`). Las reglas vigentes aceptan las escrituras nuevas. | Usuario | Prueba de sede, invitación y un turno | Redesplegar el front anterior |
| E2 | Workflow `firebase-deploy-firestore.yml`, input `reglas-e2`: el runner copia `firestore.rules.e2` sobre `firestore.rules` y publica `--only firestore:rules`. Observar `permission-denied` 24–48 h. | Usuario | Emulador contra `firestore.rules.e2` | Volver al archivo previo |
| E3 | GAS: `:commit` auditado, historial y caché `siacFsTok`. `scripts/deploy-gas.ps1 --deploymentId`. Nunca un deployment nuevo. `VITE_SIAC_ACCESO_GAS` sigue apagado. | Usuario | Cierre de cita no presentada deja historial | Redesplegar el GAS anterior al mismo deployment |
| E3-ROLES | Push de roles a SICAP. El interruptor nace apagado. Ver el detalle de esta etapa más abajo. No se ejecuta desde el repositorio. Después de E3, y antes de E4, se puede poner `VITE_SIAC_ACCESO_GAS=true` y volver a publicar Hosting. | Usuario | OK, DUPLICADO, FIRMA_INVALIDA, cuadre `hash_ok` y acceso DOMAIN | Cualquier valor distinto de `true` en el interruptor de roles. La bandera de acceso solo vuelve a vacío si E4 no está publicada, o después de `reglas-e2` |
| E4 | Workflow input `reglas-e4`: publica `firestore.rules` con `--only firestore:rules`. Exige `VITE_SIAC_ACCESO_GAS=true` ya publicada en Hosting y verificada (el input `bandera_acceso` del workflow). No apagar la bandera mientras E4 esté en vigor. | Usuario | `npm run test:rules` y una escritura de acceso por GAS | Input `reglas-e2` primero. Solo después se puede apagar la bandera |
| Índices | Workflow input `indices`: `--only firestore:indexes`. | Usuario | La consola muestra el índice compuesto | No borrar índices en uso |
| E5 | Rol por acción ya está en el GAS. Pasar a strict solo si `estadoAuthSiac()` lleva N días hábiles sin ausentes y `FIREBASE_PROJECT_NUMBER` está configurado: `fijarAuthModeSiac('strict')`. | Usuario | `estadoAuthSiac()` | `fijarAuthModeSiac('dual')` |

`firebase-deploy.yml` publica Hosting al fusionar en `main`. `VITE_SIAC_ACCESO_GAS` nace apagado y así es compatible con las reglas anteriores a E4. Con la bandera encendida, si la ficha tiene que fijar sede, llama primero a GAS y escribe `fichaCompletadaAt` solo cuando la respuesta es `ok: true`.

## Bandera y reglas E4

E4 no admite la bandera apagada. Con las reglas E4, la ficha que todavía no tiene sede, `upsertUser`, las invitaciones y los borrados de usuario o invitación se deniegan si el cliente escribe directo en Firestore. Por eso `reglas-e4` solo se publica cuando `VITE_SIAC_ACCESO_GAS=true` ya está en el Hosting publicado y se comprobó en una sesión real.

No se apaga la bandera mientras E4 esté en vigor. El rollback es publicar `reglas-e2` primero (`firebase-deploy-firestore.yml`, objetivo `reglas-e2`) y, solo después, volver a publicar Hosting con la bandera vacía.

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

- `EDITOR_DG` sigue pudiendo crear `orgUnidades` y `servicios` sin el patrón `_rev`, para no romper F8.
- El historial del turno es un mapa, no un arreglo: el SDK rechaza `serverTimestamp()` dentro de arreglos. La hora sigue siendo `request.time`.
- En modo `legacy` no hay `idToken`. La comprobación de rol deja pasar, igual que el modo dual sin token, hasta la etapa E5. Strict sí rechaza.
- La opción 2 de reclamar la invitación en GAS está en `RECLAMAR_INVITACION_EN_GAS` y queda apagada.
- No hay consulta de roles en tiempo real para SICAP. Los roles llegan por el push de la parte R.

## Paso a strict

1. Ejecutar `estadoAuthSiac()` desde el editor.
2. Si `ausentes` está vacío durante los días hábiles acordados y `FIREBASE_PROJECT_NUMBER` está configurado, ejecutar `fijarAuthModeSiac('strict')`.
3. Rollback: `fijarAuthModeSiac('dual')`.

No ejecutar esos pasos como parte de este cambio.
