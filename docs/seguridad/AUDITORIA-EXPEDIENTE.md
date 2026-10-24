# Expediente de auditoría de seguridad SIAC

Barrido del repositorio contra los cinco requisitos del dueño. Rama `cursor/auditoria-seguridad-expediente-ec4b`, base `main`. Fecha de cierre: 2026-10-24.

Este expediente no despliega, no lanza workflows y no toca datos ni consolas. No se editaron `firestore.rules`, `.github/workflows/firebase-deploy.yml` ni `docs/seguridad/F0-SEG-despliegue.md`, y no se creó un workflow E0. Los hallazgos de esos archivos quedan solo aquí.

Estados: **cumple**, **corregido en este PR**, **pendiente con dueño y riesgo**.

Ejemplos de este documento: DUI `00000000-0`, dominio `example.com`. No hay direcciones de planta, identificadores de script ni de espacios de chat.

## 1. Permisos por rol

| Control | Dónde está implementado | Prueba | Estado |
| --- | --- | --- | --- |
| Rutas de personal con sesión y módulo | `src/app/App.tsx` envuelve manuales, mantenimiento, conocimiento, alertas, ventanilla, atus, supervisión y call center en `StaffAuthGate` y `RequireAuth` (`src/core/auth/RequireAuth.tsx`). Normativa, calculadora y buscador usan `NormativaStandalonePage` (`src/modules/normativa/pages/NormativaStandalonePage.tsx`): login, ficha y módulo `NORMATIVA`. | Revisión de `src/app/App.tsx` y de las tres páginas que montan la pantalla dedicada. | cumple |
| Pantallas públicas de kiosco, TV, consulta y seguimiento | `src/app/App.tsx`: `/kiosco`, `/kiosko`, `/tv` (dispositivo), `/consulta`, `/seguimiento`. Leen proyecciones o catálogo de fila, no la ficha de acceso. | Misma revisión de rutas. | cumple |
| Web App: `doGet` / `doPost` en `gas/siac/WebApi.js` | `ping` exige `assertSiacApiToken_` (`gas/siac/SiacApiAuth.js`). `marcarPrimerAcceso` y `marcarCierreSesion` llaman `exigirIdentidadSiac_` (`gas/siac/SiacAuthMode.js`) y cierran si esa función no está en el proyecto. Captura de pantalla y `gestionarAccesoUsuario` cierran igual. El resto de acciones con token (`lookupPhone`, `notifyGestion`, `notifyAcceso`, `productividadHist`, buzones) exigen el token y, si el archivo de identidad está cargado, el modo `legacy` / `dual` / `strict`. | Lectura de `doGet` y `doPost`. `tests/appCheckTransporte.test.mjs` cubre el transporte del ID token. | corregido en este PR |
| Asignación de acceso por matriz de roles | `gas/siac/UsuariosRolesSiac.js`: `gestionarAccesoUsuarioSiac_` rechaza modo `legacy`, exige ID token, compara el correo del documento `users` y aplica `SIAC_MATRIZ_ASIGNACION_JSON_`. La escritura pasa por `siacFsCommitAuditado_` en `gas/siac/Firestore.js`. | Lectura de `siacGestionarAcceso_`. | cumple |
| Buzones: el correo del parámetro no sustituye un rol de Firestore | `assertSiacBuzonesApi_` en `gas/siac/BuzonesSiac.js` exige token y un correo con dominio institucional. El rol de la sesión llega con `exigirIdentidadSiac_` cuando `SIAC_AUTH_MODE` es `strict`. | Lectura del router `handleSiacBuzonesApi_`. | pendiente con dueño y riesgo |
| Consultas SICAP de solo lectura | `doPost` deriva a `gas/siac/SupervisionSicap.js` con `SICAP_SERVICE_TOKEN`, aparte del token SIAC. | Comentario de contrato en `gas/siac/WebApi.js` y `tests/supervisionSicap.test.mjs`. | cumple |
| Lectura anónima de catálogo de fila (kiosco y TV) | `firestore.rules`: `sedes` (184), `servicios` (278), `colas` (333), `puestos` (340), `identity` (348), `uiCopy` (365), `ticket` (374), `config` (898), `colaState` (1400); `get` sin list en `citaSeguimiento` (551) y `turnosPublicos` (1346). | Lectura de reglas. Este PR no las modifica. | cumple |
| Lectura anónima más amplia que el kiosco | `firestore.rules`: `orgUnidades` (252, incluye teléfonos y nombres de enlace), `sedeUnidades` (319), `sedeServicios` (326), `documento` (383), `listasMaestras` (394), `listasMeta` (402), `geografia` (411), `geografiaMeta` (419), `catalogMeta` (428). `atusEspejo` (1508) permite `get` anónimo de nombre y documento si se conoce la clave; `list` está cerrado. | Lectura de reglas. Riesgo medio: quien tenga la URL lee esos documentos. | pendiente con dueño y riesgo |
| Alta de jefatura y área de dirección sin bitácora, por diseño de reglas | `firestore.rules` `orgUnidades` líneas 258-274: la rama de jefatura usa `keys().hasOnly` sin `_rev`; la rama de `EDITOR_DG` admite escrituras que no tocan `_rev`. | Lectura de reglas y de `crearJefaturaFicha` en `src/modules/mantenimiento/api/catalog.ts`. | pendiente con dueño y riesgo |

El modo `strict` (ID token y App Check) lo fija el dueño con `fijarAuthModeSiac` en `gas/siac/SiacAuthMode.js`. Hasta entonces, varias acciones GET siguen aceptando el token estático en modo `dual`.

## 2. Secretos solo en Script Properties o secretos de GitHub

| Control | Dónde está implementado | Prueba | Estado |
| --- | --- | --- | --- |
| Identificador del script fuera del índice | `.clasp.json` salió del índice y está en `.gitignore`. La plantilla `.clasp.json.example` deja `scriptId` vacío. Los comentarios de `gas/siac/WebApi.js`, `gas/siac/Config.js`, `gas/README.md`, `gas/siac/README.md`, `docs/21-github-pasarela-firebase.md` y `docs/34-go-live-piloto-2026-08-07.md` apuntan al archivo local. | `tests/secretosPush.test.mjs` (el ejemplo tiene `scriptId` vacío; un literal largo en `gas/` o `src/` falla). | corregido en este PR |
| Semilla de deployment vacía | `gas/siac/SetupDrive.js` siembra `GAS_DEPLOYMENT_ID` desde `getProp`, o cadena vacía. El valor vive en Script Properties. | El mismo test rechaza `GAS_DEPLOYMENT_ID` con literal de 8 o más caracteres. | corregido en este PR |
| Webhook y espacio de Chat | `gas/siac/CAPTURAS-CHAT.md` ya no nombra el espacio. La URL queda en la Script Property `CHAT_CAPTURAS_WEBHOOK_URL`, leída por `gas/siac/CapturasChat.js`. | Revisión del markdown. El escáner de secretos recorre `gas/` y `src/`. | corregido en este PR |
| Token de API, App Check y clave web | `assertSiacApiToken_` lee `SIAC_API_TOKEN` (`gas/siac/SiacApiAuth.js`). App Check usa `FIREBASE_PROJECT_NUMBER` (`gas/siac/SiacAuthMode.js`). La clave web de marcas está en Script Properties vía `configurarFirebaseWebApiKeySiac` (`gas/siac/MarcasSicap.js`). | Revisión de esas funciones. No hay literales nuevos en el árbol. | cumple |
| Variables del front | `.env.example` documenta `VITE_PBX_*` vacías. El host de planta no entra al bundle: `src/core/pbxEnv.ts` usa cadena vacía si la variable no está. Si faltan `dmsAgenteUrl`, `plantaUrlCertificada`, `tableroDesempenoUrl` o `tableroAgentesUrl`, la UI muestra «Falta configurar en Mantenimiento → SIAC operativo» (`AvisoFaltaSiacOperativo`). | `tests/pbxEnv.test.mjs` y el escáner sobre `dist/`. | corregido en este PR |
| CSP de la planta | `scripts/aplicarCspPbx.mjs` lee `SIAC_PBX_FRAME_ORIGINS` (en Actions, `vars.SIAC_PBX_FRAME_ORIGINS`). Si viene vacía, escribe el respaldo LAN en la cabecera. El comportamiento del iframe no cambia. El log solo imprime `origenes=<n> sha=<8 hex>`. Si el valor viene de la variable, el script lo registra con `::add-mask::` antes de usarlo. `firebase-deploy.yml` y `sync-identity-json.yml` no hacen echo de esas variables: solo las pasan en `env`. `sync-identity-json.yml` corre el script antes de publicar Hosting para no dejar el marcador `__SIAC_PBX_FRAME_SRC__`. No se movieron pasos de `firebase-deploy.yml`. | `tests/aplicarCspPbx.test.mjs` (la salida del respaldo no contiene IP privadas). Simulación local de la secuencia del workflow, sin deploy. | corregido en este PR |
| `.clasp.json` al hacer pull | `scripts/deploy-gas.ps1` regenera `.clasp.json` si falta, con `-ScriptId` o con `scriptId` de `.deploy-gas.local.json`. Si el valor queda vacío, aborta y no llama a clasp. El paso está en `docs/DEPLOY-GAS.md`. En esa PC el script se corre con `powershell -ExecutionPolicy Bypass -File`. | `tests/deployGasPs1.test.mjs`. | corregido en este PR |
| Historial de git | El identificador del script y otros literales sustituidos siguen en commits anteriores. La limpieza es destructiva y está descrita en `docs/seguridad/F0-SEG2-limpieza-historial.md`. | Este PR no reescribe historia. | pendiente con dueño y riesgo |

Si hay que volver a sembrar el deployment, el dueño ejecuta `saveConfigProperty` en `gas/siac/Config.js` (o `bootstrapSiacDriveInfrastructure` en `gas/siac/SetupDrive.js`, que ahora deja el código vacío hasta que la property exista). El webhook de Chat se pega en la Script Property; no hay función nueva para eso.

## 3. Sin datos personales en git

| Control | Dónde está implementado | Prueba | Estado |
| --- | --- | --- | --- |
| Escáner de DUI, citas, correos e IP privadas en todo el árbol versionado | `scripts/checks/anti-datos-personales.mjs` recorre `git ls-files` (omite binarios y `package-lock.json`) y, con `--dir`, un directorio de build. Falla ante un DUI distinto de `00000000-0`, un código de cita que no sea `CITA-EJEMPLO-0001`, un correo fuera de `example.com` / `dominio.test` (salvo `scripts/checks/correos-permitidos.json`) y una IP privada RFC1918. El informe es ruta y línea, nunca el valor. | `tests/antiDatosPersonales.test.mjs`. Corrida sobre el árbol y sobre `dist/` en la sección de verificación. | corregido en este PR |
| Lista blanca explícita de IP | `scripts/checks/ips-permitidas.json`: el puente, `scripts/aplicarCspPbx.mjs` y `tests/pbxEnv.test.mjs` van por archivo. `firebase.json` no está entero: solo la línea de la cabecera CSP que contiene `frame-src` y `connect-src`, porque el iframe de la planta PBX lo requiere cuando el script escribe el respaldo. | `tests/antiDatosPersonales.test.mjs` exige las cuatro rutas, niega el archivo completo `firebase.json` y acepta la IP solo si la línea trae las dos directivas. `tests/aplicarCspPbx.test.mjs` corre el script con `SIAC_PBX_FRAME_ORIGINS` vacía y después el escáner del árbol. | corregido en este PR |
| IP de planta sustituida en documentos y textos visibles | Frase única: `IP LAN de planta, ver configuración local`. Quedó en `docs/TRACKING-F0.md`, `docs/33-dms-bridge-telefonia.md`, `docs/pbx-telefonia-csp.md`, `export/MTPS-Chrome-Bridge/README.md`, `content-dms.js`, `popup.html`, `popup.js` y la ayuda de `SiacOperativoPanel.tsx` (`TEXTO_HOST_PLANTA_LOCAL` en `src/core/pbxEnv.ts`). | Escáner en verde sobre el árbol. | corregido en este PR |
| Nombres y un celular en el catálogo misional | `src/modules/conocimiento/data/catalogoMisionalJulio2025.json`: las cadenas de responsable que nombraban a una persona quedaron en `Persona Ejemplo`. Se retiró un celular. Los teléfonos institucionales `2529-` y `2240-` se conservan: son números públicos del ministerio. | `tests/catalogoMisional.test.mjs` sigue contando 78 servicios. El diff no reformateó el JSON. | corregido en este PR |
| Textos de ley dentro del mismo catálogo | Esos párrafos citan a quienes firmaron la norma. Reescribirlos alteraría el texto legal. | Revisión del JSON. No se copian nombres a este expediente. | pendiente con dueño y riesgo |
| Placas, teléfonos personales y nombres en docs, CSV y tests | El barrido de este PR no encontró placas ni teléfonos móviles fuera del catálogo ya corregido. Los CSV de ejemplo siguen en `00000000-0` y `Persona Ejemplo` (PR anterior, `docs/seguridad/F0-SEG2-datos-personales.md`). | Escáner más revisión dirigida. | cumple |
| Historial y versiones viejas de Hosting | Los valores sustituidos siguen en commits anteriores y en versiones de Hosting publicadas antes de este cambio. Procedimiento: `docs/seguridad/F0-SEG2-limpieza-historial.md`. | No ejecutado. | pendiente con dueño y riesgo |

## 4. Entradas validadas

| Control | Dónde está implementado | Prueba | Estado |
| --- | --- | --- | --- |
| `doPost` rechaza cuerpo que no es un objeto JSON y acciones desconocidas | `gas/siac/WebApi.js`: parseo, rechazo de arreglo, acción vacía responde `No autorizado`. | Lectura de `doPost`. `tests/gasClaspSyntax.test.mjs` comprueba que el Apps Script parsea. | cumple |
| Aviso de acceso | `gas/siac/NotificacionesAcceso.js`: cuerpo crudo máximo 2000, a lo sumo 20 correos, cada uno de hasta 120 caracteres y con `@`. | Lectura de `notifyAccesoSiac`. | corregido en este PR |
| Teléfono de consulta | `lookupPhone` en `gas/siac/WebApi.js`: solo dígitos, longitud 8 a 15, además del token. | Lectura de la acción. | corregido en este PR |
| Productividad histórica | `gas/siac/ProductividadHist.js`: `sedeId` y `colaId` con juego de caracteres y tope 64, agente hasta 120, tipo de documento hasta 20, documento hasta 32, fechas `before` validadas. | Lectura de `siacProductividadHist_`. | corregido en este PR |
| Buzones | `gas/siac/BuzonesSiac.js`: id de hilo `/^[a-f0-9]{8,40}$/i`, respuesta máximo 4000, filtro `general` \| `asesoria` \| `sugerencias`, límite acotado a `SIAC_BUZONES_MAX_HILOS_` (30). | Lectura de `handleSiacBuzonesApi_`. | corregido en este PR |
| HTML de la captura hacia Chat | `motivoHtmlChat_` en `gas/siac/CapturasChat.js` escapa `&` y comillas; los ángulos ya se quitaban. | Lectura de la función. `tests/capturaChat.test.mjs`. | corregido en este PR |
| Acceso de usuarios | `gas/siac/UsuariosRolesSiac.js`: ticket `SIAC-AAAA-MM-NNNN`, motivo en `SIAC_MOTIVOS_ACCESO_`, operación preparada contra la matriz. | Lectura de `siacGestionarAcceso_`. | cumple |
| Enlaces de manuales en el front | `hrefSeguro` en `src/modules/mantenimiento/lib/hrefSeguro.ts` rechaza `javascript:`, `data:`, `vbscript:`, `//` y cadenas de más de 500. `manualesMarkdown.ts` lo usa en enlaces e imágenes. | `tests/manualesMarkdown.test.mjs`. | corregido en este PR |
| Alta y edición de alertas | `validarAlertaEntrada` en `src/modules/alertas/lib/validarAlerta.ts`: título 1–140, mensaje 1–4000, sección de la lista, ruta interna (acepta `?`, `#` y `.`; rechaza esquemas y dominios externos), prioridad 0–999, roles de `SIAC_ROLES`, ids acotados, modo de audiencia `todos` \| `uids`, estado de publicación de la lista. El panel pone `maxLength`. El motivo sale de `MOTIVOS_ALERTA` (`src/modules/alertas/lib/motivosAlerta.ts`), no de la lista de acceso. | `tests/validarAlerta.test.mjs` y `tests/bitacoraAlerta.test.mjs`. | corregido en este PR |
| Formularios de catálogo que ya escriben con ticket | Mantenimiento usa `exigirTicketMotivo` y `upsertAuditado` / `escrituraAuditada` en `src/modules/mantenimiento/api/` (catálogo, CMS, dispositivos, operaciones, propuestas de rol, SIAC operativo, ticket, documento). | Revisión de esas APIs. `tests/f0seg.unit.test.mjs`. | cumple |

## 5. Bitácora de auditoría

La bitácora de cliente es `auditLog`, escrita en el mismo lote por `escrituraAuditada` / `upsertAuditado` (`src/core/audit.ts`). Las reglas exigen `_rev`, `_auditId`, `updatedAt == request.time`, `updatedBy` y el después igual al documento (`entradaAuditOk` en `firestore.rules`). Una subcolección o un `keys().hasOnly` que no admite `_rev` no puede auditarse sin cambiar reglas. Este PR no cambia reglas.

| Escritura | Registro | Estado |
| --- | --- | --- |
| Catálogo nacional, CMS de identidad y textos, documento, plantilla de ticket, operaciones de sede, propuestas de rol, configuración operativa SIAC, dispositivos | `upsertAuditado` o `escrituraAuditada` en `src/modules/mantenimiento/api/catalog.ts`, `cms.ts`, `documento.ts`, `ticket.ts`, `ops.ts`, `roleProposals.ts`, `siacOperativo.ts`, `usersDevices.ts` | cumple |
| Alertas administrativas (alta, cambio, baja) | `src/modules/alertas/api/alertasSiac.ts` usa `upsertAuditado` / `escrituraAuditada`. La bitácora guarda `audienceSnapshotCount` y quita la lista (`src/modules/alertas/lib/bitacoraAlerta.ts`, `quitarClaves` en `src/core/audit.ts`). `updatedAt` se muestra como fecha (`src/core/fechaLegible.ts`). Ticket y motivo de alertas en `AlertasGestionPage.tsx` y en la pestaña Alertas de `MantenimientoPage.tsx`. | corregido en este PR |
| Evento visto / atendido de una alerta | `alertaEventos` es historial del propio usuario (`setDoc` en `alertasSiac.ts`). Reglas: solo crea el uid de la sesión, sin update ni delete. | cumple |
| Acceso de usuarios por GAS | `siacFsCommitAuditado_` en `gas/siac/Firestore.js`, llamado desde `gas/siac/UsuariosRolesSiac.js`. | cumple |
| Semillas de script | `scripts/lib/auditado.mjs` (origen de acciones). | cumple |
| Usuarios e invitaciones con la bandera apagada | `src/modules/mantenimiento/api/usersDevices.ts` escribe directo si `VITE_SIAC_ACCESO_GAS` no es `true` (`src/core/accesoGas.ts`). Con reglas E4 esa escritura se deniega. El comportamiento está descrito en `docs/seguridad/F0-SEG-despliegue.md` (no editado aquí). | pendiente con dueño y riesgo |
| Ficha de conocimiento | `upsertKbFichaIdentidad` en `src/modules/conocimiento/api/kbFichas.ts`. `kbIdentidadKeysOk` no admite `_rev`. Mismo documento de despliegue. | pendiente con dueño y riesgo |
| Instantánea `identity/current/versions` | `setDoc` en `src/modules/mantenimiento/api/cms.ts`. La subcolección permite write de staff sin `docAuditado` (`firestore.rules` 358-360). | pendiente con dueño y riesgo |
| Espejo ATUS | `atusEspejo` exige `keys().hasOnly` de seis campos (`firestore.rules` 1511). No cabe `_rev`. | pendiente con dueño y riesgo |
| Alta de jefatura desde ficha | `crearJefaturaFicha` en `catalog.ts`. La rama de reglas no es la auditada. | pendiente con dueño y riesgo |
| Aprobaciones y publicación de fichas | `src/modules/conocimiento/api/kbWorkflow.ts` escribe `kbAprobaciones`, `kbPublicado` y `kbVersiones` y puede borrar `kbPublicado`. Esas colecciones no pasan por `escrituraAuditada`. | pendiente con dueño y riesgo |
| Hoja y Drive (infraestructura, fin de día, exportaciones) | `logAction` en `gas/siac/Config.js`. El esquema de `auditLog` exige un documento Firestore de destino. No se inventó un segundo formato. | pendiente con dueño y riesgo |
| Turnos, gestiones, presencia y coaching | Historial operativo del día. `src/modules/presencial/api/turnos.ts` documenta que la bitácora `auditLog` es para configuración administrativa. | cumple |

## npm audit

`npm audit fix` sin `--force` actualizó el lockfile (14 paquetes). Quedan 0 críticas, 6 altas y 11 moderadas.

Altas que se dejan a propósito:

- `firebase`, `@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js` y `@firebase/rules-unit-testing`: el arreglo que publica npm baja a `firebase@9.14.0` o a `rules-unit-testing@2.0.7` (cambio mayor). Rompería el cliente actual.
- `xlsx`: alta sin arreglo publicado (contaminación de prototipo y ReDoS). Sigue en el árbol.

No se ejecutó `npm audit fix --force`. No se bajó Firebase ni se saltó de Tailwind ni de firebase-admin.

## .gitignore

| Patrón | Estado |
| --- | --- |
| `.deploy-gas.local.json` | ya estaba |
| `.clasp.json` y `.clasprc.json` | `.clasp.json` agregado en este PR; el token de clasp ya estaba |
| `.env` y `.env.*`, con excepción `!.env.example` | corregido en este PR |
| `InformacionAgente*.md`, `*chat-export*`, `*.cursor-chat.md` | ya estaban |
| `*credentials*.json`, `*serviceAccount*.json`, `*service-account*.json`, `*-firebase-adminsdk-*.json`, `*.pem`, `*.p12` | corregido en este PR |

## Pendientes que requieren al dueño

Nada de esta lista se ejecutó en este PR.

1. **Limpiar el historial de git.** Procedimiento en `docs/seguridad/F0-SEG2-limpieza-historial.md`. Reescribe todos los SHA. El archivo de reemplazo vive fuera del repo. Riesgo: los commits viejos aún contienen el identificador del script, nombres sustituidos en el catálogo y la IP de planta.
2. **Borrar versiones viejas de Hosting** que se publicaron cuando el bundle todavía llevaba un DUI real. La consola de Hosting no se abrió desde aquí. Riesgo: una versión anterior sigue sirviendo ese valor.
3. **Rotar el token de API.** Función `configurarSiacApiToken` en `gas/siac/SiacApiAuth.js`. Hay que actualizar el secreto de GitHub y los clientes que llaman al Web App. Riesgo: el token que estuvo en circulación sigue válido hasta que se rote.
4. **Revisar compartidos de Drive** del árbol que siembra `bootstrapSiacDriveInfrastructure` en `gas/siac/SetupDrive.js`. Riesgo: un enlace amplio deja hojas de operación fuera de SIAC.
5. **App Check y modo de identidad.** `configurarFirebaseProjectNumberSiac`, `fijarAuthModeSiac('strict')` y `estadoAuthSiac` están en `gas/siac/SiacAuthMode.js`. En `dual`, un ID token ausente se anota y se deja pasar. Riesgo: mientras el modo no sea `strict`, el token estático basta para varias lecturas de la Web App (buzones incluidos).
6. **Proveedores de Auth.** Confirmar en la consola de Firebase que solo entra el proveedor institucional previsto. Este PR no abre la consola. Riesgo: un proveedor de más abre cuentas que las reglas todavía tratan como `isMtps()` si el correo cumple el dominio.
7. **Bandera `VITE_SIAC_ACCESO_GAS`.** Debe estar en `true` en el Hosting publicado antes de las reglas E4, según `docs/seguridad/F0-SEG-despliegue.md`. Con la bandera apagada, el alta de usuarios desde el cliente no audita y, con E4, se deniega. Riesgo: la pantalla de usuarios parece guardar y la regla rechaza.
8. **Reglas de lectura amplia y escrituras que no admiten `_rev`.** Colecciones listadas en los requisitos 1 y 5. Ampliar `kbIdentidadKeysOk`, la rama de jefatura, `atusEspejo` y `identity/.../versions` exige un cambio de `firestore.rules` que este PR no hace. Riesgo medio en `atusEspejo` y `orgUnidades` (dato de identificación o de contacto legible sin sesión).
9. **Cuatro campos de planta, antes de fusionar.** En Mantenimiento → SIAC operativo, confirmar o guardar `dmsAgenteUrl`, `plantaUrlCertificada`, `tableroDesempenoUrl` y `tableroAgentesUrl`. Si el documento de producción no los trae, el botón y los tableros muestran el aviso y no abren. El runbook está en `docs/pbx-telefonia-csp.md`. El CSP, si `SIAC_PBX_FRAME_ORIGINS` viene vacía, sigue con el respaldo LAN (`scripts/aplicarCspPbx.mjs`) para no dejar el iframe sin origen. Una URL pública de tablero que no sea IP privada puede quedar como respaldo en código.
10. **Código de deployment.** Si se vuelve a correr el bootstrap, `GAS_DEPLOYMENT_ID` nace vacío. El dueño lo guarda con `saveConfigProperty` en `gas/siac/Config.js`.
11. **Vulnerabilidades altas de npm** citadas arriba. Hace falta una decisión de dependencia (seguir en Firebase 11 y aislar `xlsx`, o planear un salto que no es un parche).
12. **Textos de ley del catálogo misional** que nombran a firmantes. Sustituirlos es una decisión editorial, no un reemplazo mecánico.

## Verificación

Comandos de este PR, sin deploy y sin workflows. Corrida del 2026-10-24 en la VM (OpenJDK 21.0.12, firebase-tools 14.27.0 solo para el emulador local; no se publicó nada).

| Comando | Resultado |
| --- | --- |
| `npm run test:unit` | exit 0. 332 pruebas, 57 suites, 0 fallos. Incluye que la salida de `aplicarCspPbx.mjs` no contiene IP privadas. |
| `npm run test:rules` | exit 0. El emulador imprimió `firestore rules: OK`. |
| `npm run build` | exit 0. `tsc -b` y Vite terminaron el bundle. |
| `node scripts/checks/anti-datos-personales.mjs` | exit 0 sobre el árbol versionado. |
| `node scripts/checks/anti-datos-personales.mjs --dir dist` | exit 0 sobre `dist/`. |
| Secuencia de `firebase-deploy.yml` sin deploy | exit 0. Orden: `npm run build`, `SIAC_PBX_FRAME_ORIGINS` vacía con `node scripts/aplicarCspPbx.mjs`, escáner del árbol y escáner de `dist/`. `firebase.json` quedó otra vez con el marcador; no se publicó Hosting. |

`npm` 10.8.2 (Node 20.20.2, la misma línea que CI) ejecutó `npm install --package-lock-only`. El lockfile ya estaba al día; no hizo falta reescribirlo.

## Confirmación

No se desplegó Hosting, no se publicaron reglas, no se ejecutó clasp ni un workflow, no se rotó ningún secreto y no se reescribió el historial.
