# GAS / siac — núcleo SIAC

Código del proyecto Apps Script SIAC (scriptId en `.clasp.json` local, no versionado).  
Menú, CONFIG, Drive, Firestore, listas, citas DTIC, export turnos, **WebApi**, **NotificacionesCc**, **BuzonesSiac** (Gmail asesorialaboral@).

El puente Sheet ATUS → espejo está en [`../atus/`](../atus/).

**NumLookup:** Property `NUM_LOOKUP_API_KEY` vía `configurarNumLookupSiac('…')` · nunca en `VITE_*`.

**Token API (obligatorio):** `configurarSiacApiToken('…')` escribe `SIAC_API_TOKEN` + `SIAC_BUZONES_TOKEN` (mín. 16). El mismo valor va en GitHub secret `VITE_SIAC_BUZONES_TOKEN`. Sin property, `lookupPhone` / `notify*` / `productividadHist` / buzones responden error.

**Buzones:** `BuzonesSiac.js` + actions `listCorreos|syncCorreos|detalleCorreo|pingBuzones`. Web App como `asesorialaboral@mtps.gob.sv` + scopes gmail.* · token obligatorio.

**Correos CC:** `notifyGestion` (kind `oficina`|`cita`) exige el mismo token.

**Capturas a Chat:** solo personal CC (`AGENTE_CC`, `SUPERVISOR_CC`, `JEFE_CC`, `CORREO_CC`) dentro de `/callcenter` (alias `/call` y `/cc`). `POST` `action=enviarCapturaPantalla` al mismo `/exec`. `CHAT_CAPTURAS_WEBHOOK_URL` ya está en las propiedades del script. `CAPTURAS_DRIVE_FOLDER_ID` se crea solo en el primer envío. El servidor lee los roles en Firestore `users/{uid}`. Detalle: [CAPTURAS-CHAT.md](CAPTURAS-CHAT.md).