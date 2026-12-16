# GAS / siac — núcleo SIAC

Código del proyecto Apps Script SIAC (scriptId en `.clasp.json` local, no versionado).  
Menú, CONFIG, Drive, Firestore, listas, citas DTIC, export turnos, **WebApi**, **NotificacionesCc**, **BuzonesSiac** (Gmail asesorialaboral@).

El puente Sheet ATUS → espejo está en [`../atus/`](../atus/).

**NumLookup:** Property `NUM_LOOKUP_API_KEY` vía `configurarNumLookupSiac('…')` · nunca en `VITE_*`.

**Autenticación de la Web API:** `exigirAccesoApiSiac_` (`SiacApiAuth.js`): ID token de Firebase verificado + usuario activo con rol permitido (`SiacRoles.js`) + App Check según `SIAC_AUTH_MODE`. El bundle web **no** lleva token compartido. El token estático `SIAC_API_TOKEN` (alias `SIAC_BUZONES_TOKEN`) solo se acepta en `SIAC_API_ACCIONES_SERVICIO_` (hoy vacía) y puede borrarse desde Mantenimiento → Secretos del sistema.

**Buzones:** `BuzonesSiac.js` + actions `listCorreos|syncCorreos|detalleCorreo|pingBuzones`. Web App como `asesorialaboral@mtps.gob.sv` + scopes gmail.*. El agente es el correo del ID token (no un parámetro).

**Correos CC:** `notifyGestion` (kind `oficina`|`cita`): ID token + rol.

**Capturas a Chat:** solo personal CC (`AGENTE_CC`, `SUPERVISOR_CC`, `JEFE_CC`, `CORREO_CC`) dentro de `/callcenter` (alias `/call` y `/cc`). `POST` `action=enviarCapturaPantalla` al mismo `/exec`. `CHAT_CAPTURAS_WEBHOOK_URL` ya está en las propiedades del script. `CAPTURAS_DRIVE_FOLDER_ID` se crea solo en el primer envío. El servidor lee los roles en Firestore `users/{uid}`. Detalle: [CAPTURAS-CHAT.md](CAPTURAS-CHAT.md).