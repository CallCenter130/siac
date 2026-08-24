# GAS / siac — núcleo SIAC

Código del proyecto Apps Script SIAC (scriptId en `.clasp.json`).  
Menú, CONFIG, Drive, Firestore, listas, citas DTIC, export turnos, **WebApi**, **NotificacionesCc**, **BuzonesSiac** (Gmail asesorialaboral@).

El puente Sheet ATUS → espejo está en [`../atus/`](../atus/).

**NumLookup:** Property `NUM_LOOKUP_API_KEY` vía `configurarNumLookupSiac('…')` · deploy Web App · `VITE_SIAC_GAS_URL=…/exec`.

**Buzones:** `BuzonesSiac.js` + actions `listCorreos|syncCorreos|detalleCorreo`. Web App como `asesorialaboral@mtps.gob.sv` + scopes gmail.* · Property opcional `SIAC_BUZONES_TOKEN`.

**Correos CC:** `notifyGestion` (kind `oficina`|`cita`) · Property opcional `SIAC_PUBLIC_ORIGIN` · menú **Instalar trigger citas CC**.