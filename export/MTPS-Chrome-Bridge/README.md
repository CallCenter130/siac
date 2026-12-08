# MTPS Call Center 130 — Bridge DMS

## v1.5.0 — ANI + tablero de desempeño (sin lectura de pausa)

- **Quita** la lectura del estado del agente (pausa / disponible) en `agente.php` (`ESTADO_AGENTE_CFG`, `MTPS_AGENT_STATE`, campos `estadoAgente` / `tipoPausa` en `MTPS_CALL`). Las pausas se registran directamente en SIAC. Un `AGENT_STATE` de un content script viejo se ignora.
- **Mantiene** el número de quien llama (ANI): `content-dms.js` → `CALL_EVENT` → `INJECT_CALL` (`MTPS_CALL` INICIO/FIN).
- **Mantiene** `FETCH_DESEMPENO`: el service worker lee el tablero acumulado de la planta (`vistadashdesempeno_optimize.php`, 9 métricas + «Datos desde») **sin abrir pestañas**. Solo lo hace cuando SIAC lo pide (`MTPS_REQUEST_DESEMPENO`), y SIAC solo lo pide en sesiones ROOT / ADMIN / JEFE_CC / SUPERVISOR_CC: cada 15 min (06:00–19:00) y en los cortes 06/09/13/15/18. Los colaboradores nunca consultan el tablero.
- Si hay varias sesiones de jefatura abiertas, SIAC reserva cada captura en Firestore antes de pedirla: una sola consulta a la planta por bucket.

### Flujo del tablero

- SIAC pide `MTPS_REQUEST_DESEMPENO`.
- `content-crm.js` lo convierte en `FETCH_DESEMPENO`.
- `background.js` lee el tablero (`parseDesempenoHtml`). IP LAN de planta, ver configuración local.
- El resultado vuelve como `MTPS_DESEMPENO_RESULT` (`window.postMessage` y `window.top.postMessage`).

### Instalar / actualizar (cada PC)

1. Descargue `MTPS-Chrome-Bridge.zip` desde SIAC (`/extensiones/`) y descomprímalo en la misma carpeta fija de la versión anterior (p. ej. `C:\MTPS\MTPS-Chrome-Bridge`), reemplazando los archivos.
2. Abra `chrome://extensions` (Edge: `edge://extensions`) con el modo de desarrollador activo.
3. Pulse «Volver a cargar» en la tarjeta (si es otra carpeta: quite la vieja y «Cargar descomprimida»).
4. La tarjeta debe decir **1.5.0**.
5. Recargue SIAC (Ctrl+F5) y la pestaña de `agente.php`. En la consola de `agente.php` debe salir `[MTPS Bridge 1.5.0] ANI activo`.

Las PCs de jefatura/supervisión son las que importan para el tablero: deben estar en la red del Ministerio con SIAC abierto.

Al publicar otra versión, el mismo número tiene que quedar en `manifest.json`, en estos textos, en los dos zip (`export/` y `public/extensiones/`) y en `VERSION_BRIDGE_REQUERIDA` (`src/modules/callcenter/lib/versionBridgeCc.ts`). SIAC lee `version` del mensaje `MTPS_BRIDGE_STATUS`.
