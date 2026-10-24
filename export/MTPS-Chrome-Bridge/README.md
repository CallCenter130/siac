# MTPS Call Center 130 — Bridge DMS

## v1.4.1 — snapshots de desempeño (1.4.0) + pausa del agente

Parte de la **1.4.0** (la que está instalada en las PCs) y suma la lectura de pausa. No quite los snapshots.

### Snapshots (igual que 1.4.0)

- SIAC pide `MTPS_REQUEST_DESEMPENO`.
- `content-crm.js` lo convierte en `FETCH_DESEMPENO`.
- `background.js` lee el tablero de desempeño de la planta (`parseDesempenoHtml`: 9 métricas + «Datos desde»). IP LAN de planta, ver configuración local.
- El resultado vuelve como `MTPS_DESEMPENO_RESULT` (`window.postMessage` y `window.top.postMessage`).

### Pausa (nuevo en 1.4.1)

- `ESTADO_AGENTE_CFG` y `leerEstadoAgente` al inicio de `content-dms.js`.
- `estadoAgente`, `tipoPausa`, `estadoDesde` y `estadoDesdeMs` van en el `MTPS_CALL` (el tipo de número ignora la fila «tipo de pausa»).
- También manda `MTPS_AGENT_STATE` al cambiar y cada 8 s, sin esperar una llamada. Ese mensaje no va al webhook del CRM legado.
- Consola de `agente.php`: `[MTPS Bridge 1.4.1] estado agente`.

### Actualizar

Sustituya la carpeta de la 1.4.0 y recargue en `chrome://extensions`. Debe decir **1.4.1**. La 1.3.6 no sirve: no trae los snapshots.

Al publicar otra versión, el mismo número tiene que quedar en `manifest.json`, en estos textos, en los dos zip (`export/` y `public/extensiones/`) y en `VERSION_BRIDGE_REQUERIDA` (`src/modules/callcenter/lib/versionBridgeCc.ts`). SIAC lee `version` del mensaje `MTPS_BRIDGE_STATUS`.
