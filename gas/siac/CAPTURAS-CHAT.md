# Capturas de pantalla → Google Chat

**Captura** está en el encabezado, solo para personal de Call Center y solo dentro del módulo (`/callcenter`, y los alias `/call` y `/cc`). En Supervisión, Ventanilla u otra ruta no aparece, aunque la persona tenga sesión.

Roles que pueden usarla (los de planta CC en `src/core/auth/roles.ts`, constante `ROLES_CAPTURA_PANTALLA_CC`):

- `AGENTE_CC`
- `SUPERVISOR_CC` (supervisor de piso; no hay un rol aparte de coordinador)
- `JEFE_CC`
- `CORREO_CC`

`ROOT` y `ADMIN` entran al módulo Call Center, pero no son personal de Call Center: no ven el botón y el servidor los rechaza si no tienen además uno de esos cuatro roles.

Al pulsarlo, el navegador toma la **pantalla completa** con `getDisplayMedia` (incluye lo que esté encima de SIAC, como otras ventanas) y abre un diálogo con la vista previa y el campo **Motivo de la captura** (opcional). Con **Enviar** manda la imagen al Web App por POST (`text/plain`, sin límite de largo de URL). **Cancelar** descarta la imagen. Mientras envía, **Enviar** queda deshabilitado. Si sale bien, el diálogo deja solo el aviso verde y **Cerrar** (también se cierra solo a los 3 segundos). Al abrirlo de nuevo, el motivo y la vista previa vuelven a empezar.

**Un permiso por sesión de página.** El navegador no deja capturar la pantalla sin permiso de la persona; eso no se puede saltar desde la página. SIAC pide el permiso la primera vez y deja el flujo compartido abierto, así que las siguientes capturas son de un solo clic y toman el cuadro al instante. El cuadro de permiso sugiere el **monitor completo** (`displaySurface: 'monitor'`, `selfBrowserSurface: 'include'`, `surfaceSwitching: 'include'`, `monitorTypeSurfaces: 'include'`); la persona confirma qué comparte. Mientras la pantalla sigue compartida, junto al botón aparece un indicador pequeño **● Compartiendo ×**; al pulsarlo (o con «Dejar de compartir» del navegador, o al recargar la página) se cierra el flujo y la siguiente captura vuelve a pedir permiso. Antes de tomar el cuadro se oculta el panel de envío y ese indicador (solo si la pantalla ya está compartida; cuando hay que pedir permiso no se espera, porque `getDisplayMedia` necesita el gesto del clic).

**Respaldo: vista de SIAC.** Si el navegador no permite `getDisplayMedia`, o la persona cancela o rechaza el permiso, se toma la vista de la aplicación con `html2canvas`. El diálogo lo dice («No se compartió la pantalla; se tomó solo la vista de SIAC»). En el diálogo, **Volver a capturar la pantalla** y **Usar solo la vista de SIAC** permiten cambiar.

Tamaño y calidad:

- **Pantalla completa:** resolución nativa, lado mayor hasta **3840 px** (`CAPTURA_LADO_MAX`). Se codifica **PNG** si cabe (sin pérdida, mejor para texto); si no, **JPEG calidad 0.92**. Tope del cliente **4 MB** ya decodificados (`CAPTURA_MAX_BYTES`). Solo si se pasa del tope se reduce escala y calidad, poco a poco.
- **Vista de SIAC (respaldo y evidencia automática de llamadas):** igual que antes, lado mayor **1600 px**, JPEG 0.82 y tope **800 KB** (`CAPTURA_VISTA_*`).
- `html2canvas` usa `scale` = densidad de píxeles de la pantalla, entre 1 y 2. Espera `document.fonts.ready` y, en el clon, normaliza `letter-spacing` y `word-spacing` y apaga ligaduras: html2canvas 1.4 dibuja letra por letra cuando hay `letter-spacing` (las utilidades `tracking-*` de Tailwind) y separaba palabras y letras.

El servidor acepta PNG o JPEG hasta **4 MB** y rechaza un base64 de más de 5.6 millones de caracteres **antes** de `base64Decode`, mirando solo un prefijo. Así se evita el fallo de memoria que dejaba `doPost` en Error a los 5–7 s, sin log y sin cabeceras CORS (`No se pudo contactar el servicio de capturas`).

Si el Web App responde JSON, el diálogo muestra `message`. Si el `fetch` falla, el texto pide **intentar de nuevo**.

El mensaje en el espacio incluye siempre:

- **Nombre** de la ficha en Firestore (`users/{uid}`); si no hay nombres, el que trae la sesión; si tampoco, «Sin nombre en la ficha»
- **Correo** verificado con el ID token de Firebase (no se confía en el correo que escriba el navegador)
- **Roles** leídos de `users/{uid}` en la base `siac`. Los que mande el navegador se ignoran.
- **Fecha y hora** en `America/El_Salvador`, con offset fijo `-06:00` (El Salvador no usa horario de verano), por ejemplo `2026-10-21T08:43:00-06:00`
- **Motivo de la captura**, solo si la persona lo escribió

La tarjeta también indica si fue vista de la aplicación o pantalla completa, la ruta y los roles de la ficha, y un botón para abrir el archivo en Drive (`.jpg` si es JPEG, `.png` si llegó un PNG).

## Dónde está cada función

| Función | Archivo | Para qué |
|---|---|---|
| `doPost` | `gas/siac/WebApi.js` | Entrada HTTP del `/exec` actual. Lee JSON `text/plain` y siempre responde `ContentService` JSON dentro de `try/catch`. |
| `siacWebJson_` | `gas/siac/WebApi.js` | Arma esa respuesta JSON (sin JSONP). |
| `handleEnviarCapturaPantallaPost_` | `gas/siac/CapturasChat.js` | Envuelve la acción `enviarCapturaPantalla`. |
| `enviarCapturaPantallaSiac_` | `gas/siac/CapturasChat.js` | Verifica el ID token, exige rol CC, guarda el JPEG o PNG y publica la tarjeta. Deja `console.log` por etapa (`recibida`, `token ok`, `perfil ok`, `imagen ok`, `drive ok`, `chat ok`) sin token, correo ni webhook. |
| `enviarCapturaPantallaAutomaticaSiac_` | `gas/siac/CapturasChat.js` | Igual, para la evidencia automática. Mismos logs con prefijo `captura auto:`. |
| `decodificarImagenCaptura_` | `gas/siac/CapturasChat.js` | Valida el prefijo, decodifica dentro de `try` y acepta firma JPEG `FF D8 FF` o PNG `89 50 4E 47`. |
| `normalizarBase64Imagen_` | `gas/siac/CapturasChat.js` | Corta el prefijo `data:` y aplica el tope de longitud. No hace `replace` ni una regex sobre el string completo. |
| `perfilCapturaCcSiac_` | `gas/siac/CapturasChat.js` | Lee `users/{uid}` con `siacFsGetDocument` (`gas/siac/Firestore.js`) y rechaza quien no tenga rol de Call Center. |
| `etiquetaRolCaptura_` | `gas/siac/CapturasChat.js` | Etiqueta en español de los roles del perfil, para la tarjeta. |
| `carpetaCapturasSiac_` | `gas/siac/CapturasChat.js` | Resuelve la carpeta. Si no hay id, la crea y guarda `CAPTURAS_DRIVE_FOLDER_ID`. |
| `crearCarpetaCapturasSiac` | `gas/siac/CapturasChat.js` | Igual, para ejecutarla a mano en el editor y compartir la carpeta antes del primer envío. |
| `fijarCarpetaCapturasSiac` | `gas/siac/CapturasChat.js` | Opcional. Fija un id de carpeta ya existente. No modifica el webhook. |
| `estadoCapturasChatSiac` | `gas/siac/CapturasChat.js` | Diagnóstico. Dice si el webhook está configurado y, si ya existe, el id y la URL de la carpeta. No devuelve la URL del webhook. |
| `diagCapturasSiac` | `gas/siac/CapturasChat.js` | Diagnóstico completo para el editor. Llama a `estadoCapturasChatSiac`, abre la carpeta, crea un PNG 1×1 y lo manda a la papelera, y hace POST de prueba al webhook. Cada etapa va en su `try/catch`. No registra la URL del webhook. |
| `verTrazaCapturasSiac` | `gas/siac/CapturasChat.js` | Lee `SIAC_TRAZA_CAPTURAS` en Script Properties (si falta, el respaldo de caché) y escribe las últimas ejecuciones, la más reciente primero. |
| `limpiarTrazaCapturasSiac` | `gas/siac/CapturasChat.js` | Borra esa propiedad y la clave de caché. |
| `probarEnvioCapturaSiac` | `gas/siac/CapturasChat.js` | Editor. Recorre el envío manual desde después del token, con perfil simulado, PNG 1×1 y motivo «Prueba diagnóstico». Incluye `logAction` y `siacWebJson_`. |
| `completarCapturaPantallaSiac_` | `gas/siac/CapturasChat.js` | Parte común después del perfil (Drive, Chat y, solo si el editor lo pide, `logAction`). `doPost` no la llama: pasa siempre por `enviarCapturaPantallaSiac_`, que exige ID token. |
| `anotarTrazaCaptura_` | `gas/siac/CapturasChat.js` | Agrega una etapa y la guarda en `SIAC_TRAZA_CAPTURAS` (y en caché de respaldo). Si eso falla, no interrumpe el envío. |
| `marcaTiempoElSalvador_` | `gas/siac/CapturasChat.js` | `yyyy-MM-dd'T'HH:mm:ss` en `America/El_Salvador` más `-06:00`. |
| `publicarCapturaEnChat_` | `gas/siac/CapturasChat.js` | Arma el texto y la tarjeta (`cardsV2`) y hace `UrlFetchApp` al webhook. |
| `verificarFirebaseIdTokenSiac_` | `gas/siac/MarcasSicap.js` | Ya existía. La captura reutiliza esa verificación. |

En el front:

| Pieza | Archivo |
|---|---|
| Quién puede (roles) | `puedeCapturarPantallaCc` en `src/core/auth/roles.ts` |
| Dónde se muestra (rutas `/callcenter`, `/call`, `/cc`) | `esRutaCallCenter` en `src/modules/capturas/lib/rutaCallCenter.ts` |
| Botón y diálogo | `src/modules/capturas/components/BotonCapturaChat.tsx` |
| POST `text/plain` al mismo `/exec` | `src/core/siacGasClient.ts` (`siacGasPost`) |
| Pantalla completa (`getDisplayMedia`, flujo reutilizado por sesión) y vista de respaldo (`html2canvas`) | `src/modules/capturas/lib/tomarCaptura.ts` |

El botón vive en `AppLayout`, pero solo se pinta si `puedeCapturarPantallaCc` y `esRutaCallCenter` son verdaderos. El servidor repite el control de rol antes de crear el archivo. Kiosco, TV y la fila virtual no lo muestran.

## Propiedades del script

No hardcodear secretos. No pedir ni copiar el valor del webhook al repositorio ni a variables `VITE_*`.

| Propiedad | Estado |
|---|---|
| `CHAT_CAPTURAS_WEBHOOK_URL` | Vive solo en Propiedades del script. El código la lee. No se copia el espacio ni la URL al repositorio. |
| `CAPTURAS_DRIVE_FOLDER_ID` | **No hace falta crearla a mano.** La primera captura (o `crearCarpetaCapturasSiac` en el editor) crea la carpeta `09_CAPTURAS_PANTALLA` bajo `ID_FOLDER_ROOT` —o en Mi unidad de la cuenta del script si esa raíz no está— y guarda aquí el id. |
| `FIREBASE_WEB_API_KEY` | Ya usada por las marcas SICAP. Sin ella el ID token no se puede verificar. |

Para usar otra carpeta: `fijarCarpetaCapturasSiac('idDeLaCarpeta')` en el editor. Eso no toca `CHAT_CAPTURAS_WEBHOOK_URL`.

Los archivos quedan privados, con los permisos de la carpeta. Después del primer guardado, ejecute `estadoCapturasChatSiac()` y comparta esa carpeta (lectura) con quienes deban abrir el enlace del espacio. Los archivos nuevos heredan ese acceso.

Si más adelante hay que rotar el webhook, péguelo de nuevo solo en **Propiedades del script** del editor (mismo nombre `CHAT_CAPTURAS_WEBHOOK_URL`). No lo ponga en el código.

### Cómo se creó el webhook (referencia)

En el espacio de Chat de capturas: nombre del espacio → **Apps y integraciones** → **Webhooks** → **Añadir webhook**. El nombre puede ser «Capturas SIAC». La URL resultante se pega solo en `CHAT_CAPTURAS_WEBHOOK_URL`. No se versiona.

## Por qué Drive y no la imagen dentro de Chat

El webhook de entrada no acepta un archivo binario. El script guarda el JPEG (o PNG) en Drive (cuenta que ejecuta el Web App, `asesorialaboral@mtps.gob.sv`) y la tarjeta lleva el enlace.

No se usa el widget de imagen de la tarjeta: Chat descarga esa URL desde sus servidores, y un archivo de Drive restringido al dominio no es legible para ese servicio. Hacer el archivo público expondría datos de ciudadanos que aparecen en pantalla.

Subir el binario con la API de Chat (`media.upload`) sí mostraría la imagen en el mensaje, pero pide el alcance `chat.messages`, volver a autorizar el script y que la cuenta dueña sea miembro del espacio o que haya una app de Chat instalada. El webhook ya configurado evita ese trámite.

## Despliegue

La URL `/exec` no cambia. No cree otra implementación de Web App. No hace falta tocar `gas/appsscript.json`: el bloque `webapp` se queda como está.

Las ejecuciones anónimas del Web App **no muestran** `console.log` en Registros de Cloud. La traza va a Script Properties, clave `SIAC_TRAZA_CAPTURAS` (JSON, últimas 15, por debajo de 9 KB). `CacheService` (`siacTrazaCapturas`) es solo respaldo. La primera línea (`inicio`, largo de `e.postData.contents`) se escribe al entrar a `doPost`, antes de `JSON.parse`. Después: `parse`, `auth`, `drive`, `chat`, `respuesta` y `antes de return`. Un `catch` guarda mensaje y stack. Sin token, sin webhook y sin base64. Cada escritura va en su propio `try/catch`.

Después de un envío: `verTrazaCapturasSiac()`. Para vaciarla: `limpiarTrazaCapturasSiac()`. `probarEnvioCapturaSiac('doPost')` arma un `e` falso con un PNG 1×1 y llama a `doPost`. Sin ID token se detiene en `auth` y el JSON queda en el registro; el segundo argumento puede ser un ID token real.

Si el navegador no puede leer la respuesta (CORS o página de error), el diálogo dice: «Puede que la captura ya se haya enviado; revise el chat antes de reintentar.»

1. Probar en local: `npm run dev`. El botón aparece con sesión de personal. Confirme la vista previa, el campo **Motivo de la captura**, **Cancelar** y **Enviar**.
2. Desde la raíz del repo: `clasp push` (o `clasp push --force`). `gas/appsscript.json` debe conservar el bloque `webapp` (`executeAs`: `USER_DEPLOYING`, `access`: `ANYONE_ANONYMOUS`). Es el que tiene el proyecto en vivo; si falta, el push lo borra.
3. En el editor de Apps Script: **Implementar → Administrar implementaciones →** el lápiz de la Web App **existente** (la de `VITE_SIAC_GAS_URL`) → **Versión: Nueva versión** → **Implementar**. Ejecutar como yo, acceso de cualquiera, igual que hoy.
4. El front de Hosting se publica al fusionar este cambio en `main` (workflow de Firebase Hosting). No hace falta una variable nueva.

`estadoCapturasChatSiac()` debe responder `webhookConfigured: true`. `folderConfigured` pasa a `true` cuando ya se creó la carpeta.

### Diagnóstico desde el editor

Después del `clasp push` (no hace falta una versión nueva del Web App para una función que solo se corre a mano), en el editor elija `diagCapturasSiac` y **Ejecutar**. No lleva argumentos.

Hace cuatro etapas. Si una falla, la anota y sigue con la siguiente. El registro de esa ejecución muestra:

1. `diagCapturasSiac estado:` más el JSON de `estadoCapturasChatSiac()` (sin la URL del webhook).
2. `diagCapturasSiac carpeta:` y el nombre que devuelve `carpetaCapturasSiac_()` (si no hay id, la crea).
3. `diagCapturasSiac archivo:` con el id de un PNG de 1×1 creado en esa carpeta, y `diagCapturasSiac papelera ok` cuando ya está en la papelera.
4. `diagCapturasSiac chat HTTP` con el código y el cuerpo resumido por `resumirErrorHttp_`. El POST lleva `muteHttpExceptions: true` y el texto exacto `Prueba de diagnóstico de capturas SIAC`. Ese mensaje **sí aparece en el espacio**.

La función devuelve `{ estado, carpeta, archivoId, enPapelera, chatHttp, chatRespuesta, errores }`. Un error de etapa queda en `errores` y en una línea `… error:`. Ni el log ni el resumen incluyen la URL de `CHAT_CAPTURAS_WEBHOOK_URL`.

### Traza y prueba de envío

`verTrazaCapturasSiac()` lee `SIAC_TRAZA_CAPTURAS` y no publica nada. `probarEnvioCapturaSiac()` **sí** guarda un PNG 1×1 en Drive y **sí** publica en el espacio la tarjeta con motivo «Prueba diagnóstico». `probarEnvioCapturaSiac('doPost')` pasa por el router.

El POST del navegador no llama a `logAction`: `conLog` no se lee del JSON y `doPost` solo entra por `enviarCapturaPantallaSiac_`, que verifica el ID token antes de `completarCapturaPantallaSiac_`. Mientras corre `doPost`, `logAction` no abre la hoja.

### Por qué el POST terminaba en Error con la tarjeta ya publicada

En el editor, `probarEnvioCapturaSiac` llegó a `chat ok` y después escribió `[SIAC LOG ERROR] No tienes permiso para acceder al documento solicitado.` La ejecución murió con ese mismo mensaje, ya con el JSON de éxito armado.

`logAction` está en `gas/siac/Config.js`. El `catch` solo hacía `console.log`; no había un `throw`. `SpreadsheetApp.openById` de `ID_FILE_LOG` igual deja la ejecución en Error. `doPost` no llama a `logAction` ni a otro logger por acción. El `throw errSalida` de `WebApi.js` (si fallaba el JSON de respaldo) ya no está: `doPost` siempre devuelve `ContentService` JSON.

Después de Chat, en la captura manual, solo se anota la traza. `logAction` corre en el editor si `conLog` es verdadero, y durante `doPost` se omite. Antes de abrir la hoja se prueba el archivo con `DriveApp`; sin permiso no se llama a `openById`. `LockService` de la carpeta se suelta antes de crear el archivo. La respuesta no trae el base64: `success`, `message`, `fileId` y `url`.

En la automática, después de Chat también corre `guardarEvidenciaLlamadaEstadoSiac_` (Firestore, en `try/catch`). No toca la hoja.

La acción `enviarCapturaPantallaAutomatica` (llamada entrante en pausa o calificando) usa el mismo webhook y la misma carpeta. El detalle está en `gas/siac/EVIDENCIA-LLAMADA-ESTADO.md`.
