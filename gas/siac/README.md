# GAS / siac — núcleo SIAC

Código del proyecto Apps Script SIAC (scriptId en `.clasp.json`).  
Menú, CONFIG, Drive, Firestore, listas, citas DTIC, export turnos, **WebApi** (`WebApi.js`: `doGet` ping/lookupPhone/notifyGestion), **NotificacionesCc** (correo oficina/cita + no-show).

El puente Sheet ATUS → espejo está en [`../atus/`](../atus/).

**NumLookup (nativo):** Property `NUM_LOOKUP_API_KEY` vía `configurarNumLookupSiac('…')` · deploy Web App · `VITE_SIAC_GAS_URL=…/exec`.

**Correos CC:** `notifyGestion` (kind `oficina`|`cita`) · Property opcional `SIAC_PUBLIC_ORIGIN` · menú **Instalar trigger citas CC**.