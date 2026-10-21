# MTPS Call Center 130 — Bridge DMS

## v1.3.6 — estado del agente (pausa)

- Lee la etiqueta de estado en `agente.php` (`ESTADO_AGENTE_CFG` al inicio de `content-dms.js`).
- La manda en `MTPS_CALL` como `estadoAgente` (y `tipoPausa` / `estadoDesde` / `estadoDesdeMs` si los hay).
- También manda `MTPS_AGENT_STATE` al cambiar y cada 8 s, sin esperar una llamada. Ese mensaje no va al webhook del CRM legado.
- El contrato anterior de `MTPS_CALL` se mantiene: los campos nuevos son opcionales.

## v1.3.5 — HTTP o HTTPS

- Pestaña planta en la **misma ventana** (Vista dividida nativa del agente).
- Default **HTTP** (`http://172.16.0.1/CallCenterV2/agente.php`).
- Opciones en popup:
  - **Preferir HTTPS** (solo si hay TLS en la planta)
  - **URL planta** personalizada (opcional)
- SIAC puede enviar `url` en `MTPS_BRIDGE_SPLIT_REQUEST` (prioridad).
- `manifest` incluye `https://172.16.0.1/*` y `https://172.16.8.1/*` para el content script DMS.

### Actualizar

Recargar extensión → **1.3.6**. En la consola de `agente.php` debe aparecer `[MTPS Bridge 1.3.6] estado agente`.
