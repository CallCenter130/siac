# Inventario F0-SEG

Ticket: SIAC-2026-10-0001. Solo conteos. El workflow `inventario-f0-seg.yml` es de lectura y no se ejecuta desde este cambio.

## Llamadores de la actualización libre de gestiones

`actualizarCamposGestionCc` ya no existe. El único llamador del parche libre era `FormularioCapturaCc.tsx`, y solo escribía `citaUrlSeguimiento`.

Quedó sustituido por funciones con lista blanca:

| Función | Campos |
| --- | --- |
| `actualizarEstadoGestionCc` | `estado`, `prioridad` si pasa a `DERIVADA_PRESENCIAL`, `actualizadoEn`, `actualizadoPor` |
| `actualizarCitaUrlSeguimientoCc` | `citaUrlSeguimiento` |
| `marcarCitaPresentadaCc` | `presentadoAt`, `citaEstado`, `cierreMotivo`, `estado`, `actualizadoEn`, `actualizadoPor` |
| GAS `NotificacionesCc.js` | `notificadoRemitenteTrasladoAt`, `notificadoRemitenteTrasladoA`, `notificadoTrasladoAreaAt`, `notificadoTrasladoAreaA`, `notificadoOficinaAt`, `notificadoOficinaA`, y el cierre `estado=CERRADA`, `citaEstado=NO_PRESENTADO`, `cierreMotivo=NO_PRESENTADO` |

En cada update el cliente también escribe `_rev` y `_histId`, y la subcolección `historial/{rev}`.

## ADMIN_SEDE

Puede leer catálogos y listas nacionales. Solo escribe documentos de su `sedeId`. No asigna roles nacionales. Decisión del 2026-10-23.

Este inventario no corrige datos. Si hay `ADMIN_SEDE` sin sede, la corrección es el workflow `e0-admin-sede-sin-sede.yml` (ver `docs/seguridad/F0-SEG-despliegue.md`).
