# Push de roles SIAC → SICAP

Ticket: SIAC-SEG-2026-001. El receptor es SICAP. La firma viaja en el cuerpo porque un Web App de Apps Script no lee cabeceras.

## Cuerpo `ROLES`

`{ tipo:'ROLES', eventId, ts, payload, firma }`

`firma = hex(HMAC-SHA256(ts + '.' + eventId + '.' + JSON.stringify(payload), SIAC_ROLES_PUSH_TOKEN))`.

`payload` trae `email`, los roles que intersectan `AGENTE_CC`, `SUPERVISOR_CC`, `JEFE_CC`, `CORREO_CC` y `AUDITOR`, `sedeIds`, `activo` y `version`.

## Cuerpo `CUADRE`

`{ tipo:'CUADRE', eventId, ts, payload, firma }` con `payload = { fecha, total, hash, bloque, totalBloques, items }`.

`hash` es SHA-256 de la lista canónica ordenada por correo: `email|roles|sedeIds|activo|version`.

Lo que SICAP tenga y no venga en el cuadre se considera revocado.

## Receptor

1. Verificar el HMAC en tiempo constante. Ante firma inválida, responder cerrado (`ok: false`) y no aplicar nada.
2. Aceptar `ts` solo dentro de ±5 minutos.
3. `eventId` único durante 24 h.
4. Aplicar solo si `version` es mayor que la guardada.
5. Responder `{ ok:true, eventId }`.
6. En el cuadre, responder `{ discrepancias:[emails] }` con los correos que no cuadran.

El interruptor `SIAC_ROLES_PUSH_ACTIVO` nace en `false`. Sin él, SIAC encola y no envía.
