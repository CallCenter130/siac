# Capturas de pantalla → Google Chat

**Captura** está en el encabezado, solo para personal de Call Center y solo dentro del módulo (`/callcenter`, y los alias `/call` y `/cc`). En Supervisión, Ventanilla u otra ruta no aparece, aunque la persona tenga sesión.

Roles que pueden usarla (los de planta CC en `src/core/auth/roles.ts`, constante `ROLES_CAPTURA_PANTALLA_CC`):

- `AGENTE_CC`
- `SUPERVISOR_CC` (supervisor de piso; no hay un rol aparte de coordinador)
- `JEFE_CC`
- `CORREO_CC`

`ROOT` y `ADMIN` entran al módulo Call Center, pero no son personal de Call Center: no ven el botón y el servidor los rechaza si no tienen además uno de esos cuatro roles.

Al pulsarlo, el navegador toma la vista de la aplicación (sin permiso del sistema), abre un diálogo con la vista previa y el campo **Motivo de la captura** (opcional) y, con **Enviar**, manda el PNG al Web App. **Cancelar** descarta la imagen.

El mensaje en el espacio incluye siempre:

- **Nombre** de la ficha en Firestore (`users/{uid}`); si no hay nombres, el que trae la sesión; si tampoco, «Sin nombre en la ficha»
- **Correo** verificado con el ID token de Firebase (no se confía en el correo que escriba el navegador)
- **Roles** leídos de `users/{uid}` en la base `siac`. Los que mande el navegador se ignoran.
- **Fecha y hora** en `America/El_Salvador`, con offset fijo `-06:00` (El Salvador no usa horario de verano), por ejemplo `2026-10-21T08:43:00-06:00`
- **Motivo de la captura**, solo si la persona lo escribió

La tarjeta también indica si fue vista de la aplicación o pantalla completa, la ruta y los roles de la ficha, y un botón para abrir el PNG en Drive.

## Dónde está cada función

| Función | Archivo | Para qué |
|---|---|---|
| `doPost` | `gas/siac/WebApi.js` | Entrada HTTP del `/exec` actual. Lee JSON `text/plain` y siempre responde `ContentService` JSON dentro de `try/catch`. |
| `siacWebJson_` | `gas/siac/WebApi.js` | Arma esa respuesta JSON (sin JSONP). |
| `handleEnviarCapturaPantallaPost_` | `gas/siac/CapturasChat.js` | Envuelve la acción `enviarCapturaPantalla`. |
| `enviarCapturaPantallaSiac_` | `gas/siac/CapturasChat.js` | Verifica el ID token, exige rol CC, guarda el PNG y publica la tarjeta. |
| `perfilCapturaCcSiac_` | `gas/siac/CapturasChat.js` | Lee `users/{uid}` con `siacFsGetDocument` (`gas/siac/Firestore.js`) y rechaza quien no tenga rol de Call Center. |
| `etiquetaRolCaptura_` | `gas/siac/CapturasChat.js` | Etiqueta en español de los roles del perfil, para la tarjeta. |
| `carpetaCapturasSiac_` | `gas/siac/CapturasChat.js` | Resuelve la carpeta. Si no hay id, la crea y guarda `CAPTURAS_DRIVE_FOLDER_ID`. |
| `crearCarpetaCapturasSiac` | `gas/siac/CapturasChat.js` | Igual, para ejecutarla a mano en el editor y compartir la carpeta antes del primer envío. |
| `fijarCarpetaCapturasSiac` | `gas/siac/CapturasChat.js` | Opcional. Fija un id de carpeta ya existente. No modifica el webhook. |
| `estadoCapturasChatSiac` | `gas/siac/CapturasChat.js` | Diagnóstico. Dice si el webhook está configurado y, si ya existe, el id y la URL de la carpeta. No devuelve la URL del webhook. |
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
| Captura de la vista (`html2canvas`) y, si la persona lo pide, pantalla completa (`getDisplayMedia`) | `src/modules/capturas/lib/tomarCaptura.ts` |

El botón vive en `AppLayout`, pero solo se pinta si `puedeCapturarPantallaCc` y `esRutaCallCenter` son verdaderos. El servidor repite el control de rol antes de crear el archivo. Kiosco, TV y la fila virtual no lo muestran.

## Propiedades del script

No hardcodear secretos. No pedir ni copiar el valor del webhook al repositorio ni a variables `VITE_*`.

| Propiedad | Estado |
|---|---|
| `CHAT_CAPTURAS_WEBHOOK_URL` | **Ya está definida** en el proyecto GAS de SIAC, con el webhook del espacio `spaces/AAQAWPE0C0M`. El código solo la lee. |
| `CAPTURAS_DRIVE_FOLDER_ID` | **No hace falta crearla a mano.** La primera captura (o `crearCarpetaCapturasSiac` en el editor) crea la carpeta `09_CAPTURAS_PANTALLA` bajo `ID_FOLDER_ROOT` —o en Mi unidad de la cuenta del script si esa raíz no está— y guarda aquí el id. |
| `FIREBASE_WEB_API_KEY` | Ya usada por las marcas SICAP. Sin ella el ID token no se puede verificar. |

Para usar otra carpeta: `fijarCarpetaCapturasSiac('idDeLaCarpeta')` en el editor. Eso no toca `CHAT_CAPTURAS_WEBHOOK_URL`.

Los PNG quedan privados, con los permisos de la carpeta. Después del primer guardado, ejecute `estadoCapturasChatSiac()` y comparta esa carpeta (lectura) con quienes deban abrir el enlace del espacio. Los archivos nuevos heredan ese acceso.

Si más adelante hay que rotar el webhook, péguelo de nuevo solo en **Propiedades del script** del editor (mismo nombre `CHAT_CAPTURAS_WEBHOOK_URL`). No lo ponga en el código.

### Cómo se creó el webhook (referencia)

En el espacio de Chat (`spaces/AAQAWPE0C0M`): nombre del espacio → **Apps y integraciones** → **Webhooks** → **Añadir webhook**. El nombre puede ser «Capturas SIAC». La URL resultante (`https://chat.googleapis.com/v1/spaces/…/messages?key=…&token=…`) es el secreto que ya está en `CHAT_CAPTURAS_WEBHOOK_URL`.

## Por qué Drive y no la imagen dentro de Chat

El webhook de entrada no acepta un archivo binario. El script guarda el PNG en Drive (cuenta que ejecuta el Web App, `asesorialaboral@mtps.gob.sv`) y la tarjeta lleva el enlace.

No se usa el widget de imagen de la tarjeta: Chat descarga esa URL desde sus servidores, y un archivo de Drive restringido al dominio no es legible para ese servicio. Hacer el PNG público expondría datos de ciudadanos que aparecen en pantalla.

Subir el binario con la API de Chat (`media.upload`) sí mostraría la imagen en el mensaje, pero pide el alcance `chat.messages`, volver a autorizar el script y que la cuenta dueña sea miembro del espacio o que haya una app de Chat instalada. El webhook ya configurado evita ese trámite.

## Despliegue

La URL `/exec` no cambia. No cree otra implementación de Web App.

1. Probar en local: `npm run dev`. El botón aparece con sesión de personal. Confirme la vista previa, el campo **Motivo de la captura**, **Cancelar** y **Enviar**.
2. Desde la raíz del repo: `clasp push` (o `clasp push --force`). `gas/appsscript.json` debe conservar el bloque `webapp` (`executeAs`: `USER_DEPLOYING`, `access`: `ANYONE_ANONYMOUS`). Es el que tiene el proyecto en vivo; si falta, el push lo borra.
3. En el editor de Apps Script: **Implementar → Administrar implementaciones →** el lápiz de la Web App **existente** (la de `VITE_SIAC_GAS_URL`) → **Versión: Nueva versión** → **Implementar**. Ejecutar como yo, acceso de cualquiera, igual que hoy.
4. El front de Hosting se publica al fusionar este cambio en `main` (workflow de Firebase Hosting). No hace falta una variable nueva.

`estadoCapturasChatSiac()` debe responder `webhookConfigured: true`. `folderConfigured` pasa a `true` cuando ya se creó la carpeta.

La acción `enviarCapturaPantallaAutomatica` (llamada entrante en pausa o calificando) usa el mismo webhook y la misma carpeta. El detalle está en `gas/siac/EVIDENCIA-LLAMADA-ESTADO.md`.
