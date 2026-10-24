# Push de roles SIAC → SICAP

Ticket: SIAC-2026-10-0001. Este documento no contiene la URL ni las claves de ambiente: viven en Script Properties y las carga el editor. El vector de abajo usa una clave ficticia.

## Transporte

- URL: Script Property `SICAP_ROLES_PUSH_URL` (el web app de SICAP del ambiente).
- Clave: Script Property `SIAC_ROLES_PUSH_TOKEN`, de al menos 32 caracteres y distinta de `SICAP_SERVICE_TOKEN`. SIAC firma siempre con la vigente. `SIAC_ROLES_PUSH_TOKEN_ANTERIOR` queda guardada para el receptor; SIAC no firma con ella.
- El editor las carga con `configurarSicapRolesPushUrl(url)` y `configurarSiacRolesPushToken(token)`. Esas funciones no devuelven el valor. `configurarSiacRolesPushToken` no guarda una clave de menos de 32 caracteres ni una igual a `SICAP_SERVICE_TOKEN`.
- Envío: `POST` `text/plain`, cuerpo JSON del sobre, cabecera `Authorization` con el token OAuth de la cuenta que instaló el trigger (`ScriptApp.getOAuthToken()`). El web app de SICAP es de acceso DOMAIN. La cuenta tiene que ser la de `SIAC_ROLES_CUENTA_ESPERADA`.
- El resultado está en el campo `codigo` del JSON. Una respuesta que no es JSON cuenta como `ERROR_INTERNO`. No se decide por el código HTTP.
- `gas/appsscript.json` incluye `https://www.googleapis.com/auth/drive.readonly` además de los alcances que ya tenía. Tras `clasp push` hay que volver a autorizar el proyecto en el editor, con la cuenta del dominio. Los triggers que ya existían siguen después de esa reautorización.

## Interruptor

`SIAC_ROLES_PUSH_ACTIVO` nace ausente (apagado). Apagado: los eventos siguen en `sicapOutbox` y no se envían; el cuadre y la carga inicial tampoco. Una vez al día queda en `auditLog` el resumen `push apagado: N pendientes`.

## Sobre

`{ action, eventId, ts, cuerpo, firma }`

- `action`: `rolesCambioSiac`, `rolesCuadreSiac` o `rolesCargaInicialSiac`.
- `eventId`: UUID en minúsculas, fijo desde el encolado.
- `ts`: milisegundos UTC de ese envío. Cada reintento firma otra vez con un `ts` nuevo y el mismo `eventId`.
- `cuerpo`: texto JSON. En un cambio, las claves van en este orden: `email`, `roles`, `sedeIds`, `activo`, `version` y, si viene, `ticket`.
- Cadena canónica: `action.ts.eventId.cuerpo` (el `ts` en decimal, UTF-8).
- `firma`: HMAC-SHA256 de esa cadena con la clave vigente, hexadecimal en minúsculas. El vector ficticio de la sección siguiente lo comprueba el test unitario.

## Vector ficticio

No es una clave de ambiente. El receptor puede repetirlo como segunda prueba. El correo es ficticio.

- clave: `clave-de-prueba-NO-USAR-0123456789abcdef`
- action: `rolesCambioSiac`
- ts: `1792778400000`
- eventId: `00000000-0000-4000-8000-000000000001`
- cuerpo: `{"email":"agente.prueba@example.com","roles":["AGENTE_CC"],"sedeIds":["SEDE-PRUEBA"],"activo":true,"version":3}`
- firma: `027d92406981e678c96b126087ec217a350be0d05cf59135ff7ffecc85b288d2`

Cadena firmada: `action.ts.eventId.cuerpo`, con ese `cuerpo` exacto y el `ts` en decimal.

## Payload de un cambio

| Campo | Regla |
| --- | --- |
| email | Minúsculas. La regla es la misma que `correoOk` de SICAP: `^[a-z0-9._%+\-]+@` y, pegado, el dominio permitido escapado. En un cambio el dominio es `@mtps.gob.sv`. En el cuadre es `ALLOWED_DOMAIN`. Admite `+` y `-` al inicio del local. No admite tildes, apóstrofo ni espacios. Un correo así no entra al bloque: se cuenta como `correo=N`. |
| roles | Intersección con `AGENTE_CC`, `AUDITOR`, `CORREO_CC`, `JEFE_CC`, `SUPERVISOR_CC`, ordenada y sin repetidos. Nunca salen `ROOT`, `ADMIN`, `ADMIN_SEDE`, `SUPERVISOR` ni `VENTANILLA`. |
| sedeIds | Se envía el `sedeId` de la colección `sedes`, no el nombre. En SIAC el id es un código (`SS-CENTRAL`, `SS-SANTA-ANA`); el nombre visible puede llevar espacios o tildes y no sale en el push. Cada id, ya recortado, mide de 1 a 40 caracteres, empieza por letra o dígito y sigue solo con letras, dígitos, guion o guion bajo. Si el usuario sigue activo y cualquiera es inválida (`San Miguel`, `Usulután`, `S.1`, más de 40), no se envía ese usuario: ni recortado ni con la lista vacía. Queda `BLOQUEADO`, con alerta `n` y `hash`, sin correo. `JEFE_CC`, `ADMIN_SEDE` y `SUPERVISOR_CC` tampoco salen si siguen activos y la lista válida queda vacía: en SICAP la lista vacía es sin recorte. Los demás roles de la lista blanca sí pueden salir con lista vacía. Una baja (`activo: false`) sale siempre, con `sedeIds: []`, aunque el rol exija sede, alguna sede sea inválida o la versión sea menor. |
| activo | `false` es una baja. Un usuario desactivado, borrado o sin roles de la lista blanca se envía así, o con `roles` vacío. La baja lleva `sedeIds` vacíos. |
| version | `rolesVersion`, entero ≥ 1, creciente por usuario. Lo sube GAS en el mismo commit. Al reclamar la invitación se hereda. Una discrepancia del cuadre se reencola con la versión y el contenido actuales, sin subir la versión. El receptor acepta una versión igual si el contenido es distinto. La baja (`activo: false`) se aplica con versión mayor, igual o menor que la guardada. |
| ticket | Opcional, `SIAC-AAAA-MM-NNNN`, con mes `01`–`12`. |

Se encola solo si cambian los roles ya filtrados, las sedes o `activo`, y al menos un lado tiene roles de la lista blanca. Un cambio que solo toca roles ajenos a esa lista no sale hacia SICAP.

## Códigos

| codigo | Estado en la cola |
| --- | --- |
| OK, DUPLICADO | ENVIADO, sin reintento |
| VERSION_ANTIGUA | SUPERADO, sin reintento. El receptor la emite si la versión es menor, o si es igual y la línea canónica no cambió. Con la misma versión y contenido distinto, aplica el cambio. `activo: false` con versión mayor o igual se aplica siempre |
| FIRMA_INVALIDA | Hasta 3 intentos; luego FALLIDO y alerta |
| SEDE_INVALIDA | FALLIDO y alerta, sin reintento, si la responde el receptor. Si SIAC ya vio una sede inválida en un usuario activo, no envía el cambio: lo deja `BLOQUEADO` y alerta `n` y `hash`, sin correo. En el cuadre ese usuario activo se excluye (`sede=N`) y el código, si igual llegara, no se reintenta: alerta en el momento, igual que `FIRMA_INVALIDA`. Un inactivo con sede inválida no se excluye: entra como baja con `sedeIds` vacíos |
| TS_FUERA_DE_VENTANA | Reintenta con `ts` nuevo. Alerta si se repite 3 veces seguidas |
| ROL_NO_PERMITIDO, SOLICITUD_INVALIDA | FALLIDO y alerta, sin reintento |
| USUARIO_NO_ENCONTRADO | ENVIADO con nota. El cuadre lo vuelve a informar |
| RECEPTOR_DESACTIVADO, ERROR_INTERNO, respuesta no JSON, timeout | Espera creciente, sigue PENDIENTE |

Espera: `min(2^intentos, 60)` minutos, jitter ±20 %. Tope 12 intentos; después FALLIDO y alerta. Una baja que siga pendiente a los 15 minutos avisa a `SIAC_ROLES_ALERTA_EMAIL`. La alerta no lleva cuerpo, firma ni clave.

## Cola

`sicapOutbox` solo la escribe la cuenta de servicio. Las reglas del cliente son `read, write: if false`. El documento guarda `eventId`, `action`, `email`, `version`, `cuerpo`, `ticket`, `estado`, `intentos`, `intentosFirma`, `proximoIntentoAt`, `ultimoCodigo`, `ultimoError` (máximo 200 caracteres), `nota`, `creadoAt`, `enviadoAt` y `esBaja`. Sale en el mismo commit que el cambio de `users` o `userInvites`.

`procesarSicapOutbox` corre cada 5 minutos. El ScriptLock solo reclama el lease `siacOutboxLease` (330 s) y se suelta antes de `UrlFetch`: el mismo candado lo usa el marcado de asistencia. Toma hasta 50 pendientes vencidos, ordenados por `proximoIntentoAt`. Una baja `PENDIENTE` con más de 15 minutos genera una sola alerta y persiste `nota: ALERTA_15`, aunque el interruptor esté apagado. Por correo envía solo la versión mayor; las menores pasan a SUPERADO sin enviarse. Corta a los 4,5 minutos. Un cambio `BLOQUEADO` no se toma. Cada resultado queda en `auditLog` (`accion: push_roles`) sin cuerpo ni firma.

Los ENVIADO y SUPERADO de más de 35 días los anota el fin de día en Drive si existe `ID_FILE_HIST_OUTBOX`. En F0 no se borran.

## Cuadre

`cuadreRolesSicapDiario` a las 02:00 America/El_Salvador. Lee `users` con `array-contains-any` de la lista blanca, de 300 en 300, también los inactivos (`activo: false`).

Se excluyen los correos vacíos y los de un dominio distinto de `ALLOWED_DOMAIN` (Script Property; el código no trae un dominio fijo). También los que no pasan la regex compartida con SICAP (`^[a-z0-9._%+\-]+@` más el dominio), aunque el dominio coincida: una tilde o un apóstrofo rechazaría el bloque entero. El correo queda en minúsculas. Un correo repetido se queda una sola vez, con la versión mayor. Si el usuario está activo y cualquier sede es inválida, o si trae `JEFE_CC`, `ADMIN_SEDE` o `SUPERVISOR_CC` y no queda ninguna sede válida, ese usuario no entra a la lista: no se recorta. Un inactivo con sede inválida no se excluye: entra como línea de baja, con `sedeIds` vacíos, sin importar el rol ni la versión. El conteo queda en `auditLog` como `excluidos=N dominio=A correo=B sede=C`, sin correos. La alerta de sedes lleva solo `n` y `hash`, y sale una vez por cuadre: el reintento no la repite. Si `ALLOWED_DOMAIN` no está, o si los excluidos por dominio o por correo vacían la lista, el cuadre no se envía.

Lista canónica: `email|roles|sedeIds|activo|version`, `activo` como `true` o `false`. Las líneas se ordenan por la línea completa, con unidades de código (`x < y ? -1 : x > y ? 1 : 0`, no `localeCompare`), y se unen con salto de línea, sin salto final. Los ítems de cada bloque usan ese mismo orden: la lista se ordena una vez y después se parte de 500 en 500. La versión que sale es un entero ≥ 1. Si el usuario no tiene `rolesVersion` ni registro en `rolesVersiones`, el cuadre publica 1 y la deja escrita, para que el cambio real siguiente sea mayor. El hash es SHA-256 de esa lista completa, en claro y sin sal. `ROLES_EMAIL_HASH_SAL` y el `email_hash` con sal los usa solo SICAP para guardar el correo de forma interna; no entran en este hash ni en la firma.

Bloques de 500. El último bloque trae `discrepancias`. Por cada correo de esa lista, SIAC reencola un `rolesCambioSiac` con el contenido y la versión actuales, sin subirla, y con un `eventId` nuevo. Si el hash no coincide, el receptor responde `codigo` `OK` y `hash_ok: false`; no usa un código de error. En ese caso SIAC reenvía el cuadre completo como máximo dos veces. Al terminar, reenvía las discrepancias con el contenido actual, en lotes de 400 y dentro del presupuesto de 4 minutos, y alerta. Si el reencolado no termina, el mismo activador sigue con el resto; lo pendiente queda en Firestore y el estado de Script Properties no lleva correos. Al agotar los reintentos porque el hash no coincide, esa alerta dice `HASH_DISTINTO`, no `OK`. Si `hash_ok` es false y `discrepancias` llega vacía, reenvía el cuadre completo y no reencola a nadie. Ante `ERROR_INTERNO`, un fallo de red (respuesta que no es JSON o timeout) o un corte por presupuesto, reenvía el cuadre completo con otro `cuadreId` y como máximo dos reenvíos, y alerta al agotarlos. La espera es la misma del push, pero no se duerme dentro de la ejecución: el estado queda en `SIAC_ROLES_CUADRE_REINTENTO` (sin correos) y un activador de una sola vez (`siacReanudarCuadre`, `after`) sigue después. La función es pública: el activador no apunta a `siacReanudarCuadre_`. Al correr se borra por el nombre público, y también el activador viejo que apuntaba a la privada. Ninguna ejecución del cuadre pasa de 4 minutos: si el envío de bloques agota ese presupuesto, corta, alerta `PRESUPUESTO` con el conteo de bloques ya intentados y el hash, y deja el reintento al activador. No reintenta `FIRMA_INVALIDA`, `SEDE_INVALIDA`, `SOLICITUD_INVALIDA` ni `RECEPTOR_DESACTIVADO`: alerta en ese momento. La alerta no exige un tercer fallo y no lleva correos, cuerpo ni clave.

El receptor, ante una versión igual a la guardada y contenido distinto, aplica el cambio. La baja (`activo: false`) se aplica siempre, con versión mayor, igual o menor que la guardada.

SICAP revoca sola a quien no aparezca o aparezca con `activo: false`. El cuadre nunca otorga roles.

## Carga inicial

`cargaInicialRolesSicap(ticket, dryRun)` la ejecuta el editor, no un trigger. Comprueba que la cuenta efectiva sea `SIAC_ROLES_CUENTA_ESPERADA`; si no coincide, no envía nada. `dryRun` nace en `true`. Valida el ticket y respeta el interruptor. El cuerpo es el del cuadre más `dryRun` y `ticket`. No evalúa `hash_ok` y no reenvía. Primero el ensayo (SICAP responde conteos) y, después de revisarlo, `dryRun: false`. SICAP solo acepta la carga real si su propietario abrió la ventana. Cada ejecución queda en `auditLog` con `accion: carga_inicial`.

## Instalación

`instalarTriggerSicapOutbox` e `instalarTriggerCuadreRolesSicap` comprueban que la cuenta efectiva sea `SIAC_ROLES_CUENTA_ESPERADA`. Si no coincide, no instalan nada. No se ejecutan desde este repositorio.

## Prerrequisitos de DEV

El receptor de SICAP necesita que `Session.getActiveUser()` venga con valor. Si llega vacío o con valor depende de cómo esté desplegado el web app. Antes de encender el push hay que comprobarlo con un sobre firmado: el receptor solo debe aceptar el cambio cuando ese usuario activo tiene valor.
