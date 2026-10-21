# Llamada entrante en pausa o calificando

Evidencia automática cuando entra una llamada y el agente de Call Center no está libre en SIAC. No interrumpe la atención: el teléfono se contesta en la planta; SIAC solo registra y, si puede, manda una captura al mismo espacio de Chat de las capturas manuales.

## Cómo se detecta la llamada

SIAC no habla con 3CX. No hay en este repositorio cliente de API, webhook ni CDR de 3CX, y este cambio no lo agrega. Si la planta fuera 3CX puro, haría falta un informe o un webhook que esa central ya ofrezca en su propia consola; aquí no se inventa ese contrato.

Lo que sí existe es la **telefonía automática** del escritorio:

1. Extensión de Chrome **MTPS-Chrome-Bridge** (en el repo, v1.3.4) abierta en la misma ventana.
2. Pestaña de la planta DMS (`agente.php`, botón **Abrir planta telefónica**).
3. La extensión lee del DOM el número, el código de llamada y la extensión, y hace `postMessage` a SIAC con `tipo: MTPS_CALL` y `evento: INICIO`.
4. `useDmsBridge` (`src/modules/callcenter/hooks/useDmsBridge.ts`) lo recibe en Escritorio y en Mis gestiones. En Mensajes el bridge está apagado, igual que el ANI.

Ese mensaje trae teléfono, `callId` (código de la planta), extensión y tipo de número. **No trae cola.** La extensión tampoco lee si el agente está en pausa o calificando en el softphone.

## Qué estado usa SIAC

No hay un campo vivo de «pausa activa» ni de «calificando».

| Nombre que se buscó | Qué es en el código |
|---|---|
| `estadoAtencion` / `codPausa` (`EN_PAUSA`, `PAUSA_ALIMENTICIA`, …) en `users` | Solo están en `src/types/siac.ts`. No se leen, no se escriben y no se muestran. |
| Fases del escritorio | `DISPONIBLE`, `ENTRANTE`, `ATENDIENDO`, `FINALIZADA` en `faseLlamadaCc.ts`. Es el estado de la llamada en pantalla, no la pausa del softphone. `FINALIZADA` dura unos segundos y vuelve a Disponible. |
| Pausa de ventanilla (`disponibilidad: PAUSADO`) | La pone Supervisión para toma de turno presencial. No aplica al canal 130. |
| `estadoPlantaPorAgente` | Sigue pendiente: el bridge no scrapea el estado del agente. |

Regla que sí se aplica:

- **Calificando:** llegó el fin de la llamada (`FIN` del bridge) y esa gestión todavía no se cerró con **Finalizar gestión**. Si entra otra llamada distinta, se registra. Un segundo `INICIO` del mismo número (el código llega uno o dos segundos después) no cuenta como otra llamada.
- **Pausa activa:** solo si el mensaje trae `estadoAgente` o `estadoPlanta` con un texto de pausa (`pausa`, `pausa activa`, `pausa alimenticia`, …). Hoy la extensión **no envía** ese campo, así que una pausa puesta solo en el softphone **no se ve**. Para verla hay que enseñar a la extensión a leer esa etiqueta en `agente.php` y reenviarla. No se inventaron selectores del DOM de la planta.

`tipoPausa` se llena solo cuando el texto coincide con los códigos ya definidos (`PAUSA_ALIMENTICIA`, `PAUSA_CAPACITACION`, `PAUSA_MEDICA`, `PAUSA_SANITARIA`, `PAUSA_ADMINISTRATIVA`, `PAUSA_MISION_OFICIAL`). Si no hay texto, queda vacío. No hay «desde cuándo» de la pausa porque la planta no lo manda; la calificación sí guarda el momento del `FIN`.

## Qué se guarda

Colección Firestore `ccEvidenciaLlamadaEstado` (base `siac`). Un id por llamada (`uid` + código, o el mismo id si el código llega después del teléfono, ventana de 3 minutos).

Campos: uid, correo, nombre, roles, estado (`pausa` o `calificando`), tipo de pausa, desde cuándo, duración, teléfono, id de llamada, extensión, tipo de número, cola (vacía si no vino), hora `America/El_Salvador` con `-06:00`, ruta, `origenDeteccion: bridge_dms`, estado de la captura.

El escritorio escribe el documento al detectar el caso. El GAS lo vuelve a escribir con el correo verificado del ID token cuando procesa la captura, por si las reglas del cliente aún no están desplegadas.

Reglas: `firestore.rules`, `match /ccEvidenciaLlamadaEstado`. El agente crea el suyo; solo puede actualizar `capturaEstado` y `capturaDetalle`. El despliegue de reglas es el workflow manual **Deploy SIAC — Firestore rules/indexes**. Hasta que corra, el alta desde el navegador falla en silencio (queda en la consola) y el documento lo crea el GAS al publicar el aviso.

## Captura y Chat

No pide permiso de pantalla. `getDisplayMedia` no sirve sin un gesto, y no se intenta. Se usa `html2canvas` sobre la vista de SIAC, unos 350 ms después de pintar la llamada, en una tarea aparte: no se espera para contestar.

El POST es el mismo `/exec`, `Content-Type: text/plain`, acción **`enviarCapturaPantallaAutomatica`** (la manual sigue siendo `enviarCapturaPantalla`). El servidor verifica el ID token y el rol de Call Center en `users/{uid}` igual que la captura del botón. El archivo en Drive se llama `AUTO_SIAC_captura_…`.

La tarjeta dice **⚠️ Llamada entrante en pausa/calificando** y lleva agente, estado, duración, teléfono, id de planta, extensión, cola y la hora con `-06:00`. Mismo webhook `CHAT_CAPTURAS_WEBHOOK_URL`. No se copia ese valor al repo.

Cupo para no llenar el espacio: 6 avisos automáticos por uid cada 10 minutos, y una sola publicación por llamada (6 horas), en `CacheService` del script. El navegador aplica el mismo tope de 6 / 10 min antes de tomar la foto. Si algo falla, el agente no ve un aviso; queda `console.warn` con el prefijo `[siac-evidencia]` y, si el documento existe, `capturaEstado: error`.

## Dónde está cada función nueva

| Función | Archivo |
|---|---|
| `handleEnviarCapturaPantallaAutomaticaPost_` | `gas/siac/CapturasChat.js` |
| `enviarCapturaPantallaAutomaticaSiac_` | `gas/siac/CapturasChat.js` |
| `cupoCapturaAutomaticaSiac_` | `gas/siac/CapturasChat.js` |
| `claveCacheCaptura_` | `gas/siac/CapturasChat.js` |
| `guardarEvidenciaLlamadaEstadoSiac_` | `gas/siac/CapturasChat.js` (usa `siacFsBatchSet` de `gas/siac/Firestore.js`) |
| `doPost` (enruta la acción nueva) | `gas/siac/WebApi.js` |

Reutilizadas, sin cambiar su contrato manual: `verificarFirebaseIdTokenSiac_` (`gas/siac/MarcasSicap.js`), `perfilCapturaCcSiac_`, `publicarCapturaEnChat_`, `marcaTiempoElSalvador_`, `carpetaCapturasSiac_`.

En el front: `evidenciaLlamadaEstado.ts` (regla y texto), `dispararEvidenciaLlamada.ts` (Firestore + foto + POST), `useEvidenciaLlamadaEntrante.ts` (enganchado en `EscritorioAgenteCc`).

## Despliegue

La URL `/exec` no cambia. No cree otra implementación de Web App.

1. Probar en local con `npm run dev`, sesión de Call Center, extensión y planta abiertas. Cuelgue una llamada sin finalizar la gestión y deje entrar otra: debe crearse el documento y, si el GAS ya tiene esta versión, el aviso en Chat. Una pausa solo en el softphone no dispara nada hasta que la extensión mande `estadoAgente`.
2. Desde `D:\2026\Clientes\mtps\TomaTurno` (ahí `clasp` usa `rootDir` `gas`):

   ```bat
   clasp push
   ```

   `gas/appsscript.json` debe conservar el bloque `webapp` (`executeAs`: `USER_DEPLOYING`, `access`: `ANYONE_ANONYMOUS`). Si falta, el push borra la configuración del Web App que está en vivo.
3. En el editor de Apps Script: **Implementar → Administrar implementaciones →** el lápiz de la Web App **existente** (la de `VITE_SIAC_GAS_URL`) → **Versión: Nueva versión** → **Implementar**. No cambie la URL.
4. El front de Hosting se publica al fusionar en `main`. Las reglas de `ccEvidenciaLlamadaEstado` salen con el workflow manual de Firestore, no con el de Hosting.
