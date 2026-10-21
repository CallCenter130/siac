# Llamada entrante en pausa o calificando

Evidencia automática cuando entra una llamada y el agente de Call Center no está libre en SIAC. No interrumpe la atención: el teléfono se contesta en la planta; SIAC solo registra y, si puede, manda una captura al mismo espacio de Chat de las capturas manuales.

## Cómo se detecta la llamada

SIAC no habla con 3CX. No hay en este repositorio cliente de API, webhook ni CDR de 3CX, y este cambio no lo agrega. Si la planta fuera 3CX puro, haría falta un informe o un webhook que esa central ya ofrezca en su propia consola; aquí no se inventa ese contrato.

Lo que sí existe es la **telefonía automática** del escritorio:

1. Extensión de Chrome **MTPS-Chrome-Bridge 1.4.1** (fuente en `export/MTPS-Chrome-Bridge/`, zip en `public/extensiones/` y `export/`). Es la **1.4.0** que ya está en las PCs (snapshots de desempeño) más la lectura de pausa. No instale la 1.3.6: esa compilación no trae los snapshots y el tablero deja de guardarlos.
2. Pestaña de la planta DMS (`agente.php`, botón **Abrir planta telefónica**).
3. La extensión lee del DOM el número, el código de llamada, la extensión y la etiqueta de estado del agente. Avisa a SIAC con `tipo: MTPS_CALL` (`evento: INICIO`) y, aunque no haya llamada, con `tipo: MTPS_AGENT_STATE` (`evento: ESTADO`) al cambiar y cada 8 segundos.
4. `useDmsBridge` (`src/modules/callcenter/hooks/useDmsBridge.ts`) lo recibe en Escritorio y en Mis gestiones. En Mensajes el bridge está apagado, igual que el ANI.

El `MTPS_CALL` sigue trayendo teléfono, `callId`, extensión y tipo de número. Los campos nuevos son opcionales: `estadoAgente`, `tipoPausa`, `estadoDesde`, `estadoDesdeMs`. Una extensión anterior que no los manda sigue abriendo la llamada. **No trae cola.** `MTPS_AGENT_STATE` no se reenvía al webhook del CRM legado (ese canal sigue siendo solo de llamadas, y en SIAC debe quedar desmarcado).

## Qué estado usa SIAC

No hay un campo vivo de «pausa activa» ni de «calificando».

| Nombre que se buscó | Qué es en el código |
|---|---|
| `estadoAtencion` / `codPausa` (`EN_PAUSA`, `PAUSA_ALIMENTICIA`, …) en `users` | Solo están en `src/types/siac.ts`. No se leen, no se escriben y no se muestran. |
| Fases del escritorio | `DISPONIBLE`, `ENTRANTE`, `ATENDIENDO`, `FINALIZADA` en `faseLlamadaCc.ts`. Es el estado de la llamada en pantalla, no la pausa del softphone. `FINALIZADA` dura unos segundos y vuelve a Disponible. |
| Pausa de ventanilla (`disponibilidad: PAUSADO`) | La pone Supervisión para toma de turno presencial. No aplica al canal 130. |
| `estadoPlantaPorAgente` | Sigue sin ser un dato de Firestore. La pausa entra por el mensaje del bridge, no por ese mapa. |

Regla que sí se aplica:

- **Calificando:** llegó el fin de la llamada (`FIN` del bridge) y esa gestión todavía no se cerró con **Finalizar gestión**. Si entra otra llamada distinta, se registra. Un segundo `INICIO` del mismo número (el código llega uno o dos segundos después) no cuenta como otra llamada. Si la planta escribe «Calificando», también cuenta.
- **Pausa activa:** si `estadoAgente` (en el INICIO o en el último `MTPS_AGENT_STATE`) dice pausa (`pausa`, `en pausa`, `pausa activa`, `pausa alimenticia`, …). El texto de la llamada gana. Si el INICIO llega sin estado, se usa la pausa que el bridge ya había avisado. «Disponible» no hereda una pausa vieja. Si al sonar la llamada la etiqueta pasa a «en llamada» / «ocupado», la extensión sigue mandando la pausa anterior hasta ver Disponible o Calificando.

`tipoPausa` se llena cuando el texto coincide con los códigos ya definidos (`PAUSA_ALIMENTICIA`, `PAUSA_CAPACITACION`, `PAUSA_MEDICA`, `PAUSA_SANITARIA`, `PAUSA_ADMINISTRATIVA`, `PAUSA_MISION_OFICIAL`). `estadoDesdeMs` es el instante en que **esta página** de `agente.php` mostró la pausa por primera vez (no el reloj de la planta, salvo que la etiqueta «en pausa desde» exista y se vea en el log). La calificación sigue usando el momento del `FIN`.

## Qué lee la extensión en agente.php

No hay una copia del HTML de `agente.php` en el repo. La lectura usa los mismos selectores con los que la extensión ya sacaba el ANI, y una lista de respaldo. Está al inicio de `export/MTPS-Chrome-Bridge/content-dms.js`, objeto **`ESTADO_AGENTE_CFG`**. Para corregir un fallo de lectura se edita ese objeto y se recarga la extensión; no hace falta buscar en el resto del script.

Orden: primero filas etiqueta + valor; si no hubo fila de estado, los selectores directos. El primero que coincida gana. Se descartan etiquetas que hablen de la llamada o del número («estado de la llamada» no es el agente) y textos de más de 80 caracteres. «Tipo de número» no se toma como tipo de pausa.

| Clave | Para qué | Valores de partida |
|---|---|---|
| `filas` | Contenedor de cada dato | `.row-data-client`, `tr`, `.form-group`, `.row` |
| `etiqueta` | El rótulo | `.col-label-field`, `label`, `th`, `.label`, `.col-label` |
| `valor` | El texto | `.col-data-field`, `input`, `select`, `.value`, `td:last-child`, `.col-data` |
| `valorDirecto` | Respaldo si no hay fila | `#valEstado`, `#estadoAgente`, `#estado`, `#status`, `#valPausa`, `select[name="estado"]`, `select[name="pausa"]`, `.estado-agente`, `.agent-status`, `.status-agent` |
| `etiquetasEstado` | Rótulos del estado | `estado`, `estado agente`, `estado del agente`, `status`, `disponibilidad`, `disponibilidad agente` |
| `etiquetasTipoPausa` | Rótulos del motivo | `tipo de pausa`, `tipo pausa`, `motivo pausa`, `motivo de pausa`, `pausa` |
| `etiquetasDesde` | Rótulos de la hora | `en pausa desde`, `pausa desde`, `inicio pausa`, `hora pausa` |

En la consola de la pestaña `agente.php` (F12), al cambiar el estado y como mucho cada 30 s si no cambia:

```text
[MTPS Bridge 1.4.1] estado agente
```

El objeto trae `estadoAgente` (lo que se envía a SIAC), `tipoPausa`, `estadoDesde`, `estadoDesdeMs`, `via` (selector o `etiqueta:…` que coincidió), `crudo` (texto leído), `leido` (etiqueta en vivo) y `retenido: true` si se está reenviando la pausa anterior porque la pantalla pasó a una fase de llamada.

Si no hay rótulo, una sola vez:

```text
[MTPS Bridge 1.4.1] estado agente: no encontré etiqueta. Ajuste ESTADO_AGENTE_CFG al inicio de content-dms.js
```

Ahí se imprime el objeto de config. Copie el rótulo real de la planta a `etiquetasEstado` (o el id a `valorDirecto`) y recargue. No adivine otro selector hasta ver ese log.

## Versión que pide el escritorio

SIAC compara la versión que la extensión ya manda en `MTPS_BRIDGE_STATUS` (`version`) con la constante **`VERSION_BRIDGE_REQUERIDA`** en `src/modules/callcenter/lib/versionBridgeCc.ts`. Hoy es **1.4.1**. No hubo que cambiar la extensión para este aviso: la 1.4.1 ya informa esa versión.

Al subir otra compilación hay que dejar el mismo número en los cuatro sitios:

1. `export/MTPS-Chrome-Bridge/manifest.json` (y los textos del popup, README y logs `[MTPS Bridge …]`).
2. Los dos zip idénticos: `export/MTPS-Chrome-Bridge.zip` y `public/extensiones/MTPS-Chrome-Bridge.zip`.
3. `VERSION_BRIDGE_REQUERIDA` en `versionBridgeCc.ts`.

En `/callcenter`, si pasan unos segundos y no aparece la extensión, o si la versión es menor, el escritorio muestra una franja ámbar (no tapa la llamada) con **Descargar** (`/extensiones/MTPS-Chrome-Bridge.zip?v=1.4.1`), los pasos y **Ocultar**. Ocultar dura esa vista; al recargar la página el aviso vuelve si sigue desactualizada. Con la versión al día no se muestra nada.

## Instalar o actualizar la extensión

Cada PC de agente. La carpeta que ya tengan en 1.4.0 (en la documentación histórica, `D:\2026\Clientes\mtps\MTPS-Chrome-Bridge\`) hay que **reemplazarla** con estos archivos y recargar. Si se recarga la carpeta 1.4.0, Chrome sigue sin leer la pausa. Si se carga la 1.3.6, se pierden los snapshots de desempeño.

1. Descargue `MTPS-Chrome-Bridge.zip` desde SIAC (`public/extensiones/`, o la página de extensiones del Hosting cuando este front esté publicado) o copie la carpeta `export/MTPS-Chrome-Bridge/` del repo.
2. Descomprima en una carpeta fija, por ejemplo `C:\MTPS\MTPS-Chrome-Bridge`. No deje el zip dentro de otra carpeta anidada: `manifest.json` tiene que quedar en la raíz que va a elegir.
3. Abra `chrome://extensions` o `edge://extensions`.
4. Active **Modo de desarrollador**.
5. Si ya estaba cargada: pulse **Recargar** después de sustituir los archivos. Si no: **Cargar extensión sin empaquetar** y elija esa carpeta.
6. La tarjeta y el popup deben decir **1.4.1**. Si dicen 1.4.0, falta la pausa. Si dicen 1.3.6, faltan los snapshots.
7. Empaquetar (`.crx`) solo lo necesita DTIC para una política de instalación. En el modo desarrollador: **Empaquetar extensión**, elija la misma carpeta y guarde el `.pem` que Chrome ya hubiera generado la primera vez. Para el agente basta «Cargar sin empaquetar» o recargar.

Deje desmarcado **También enviar webhook al CRM GAS**.

## Cómo comprobarlo en una sesión real de agente.php

Esta sesión de desarrollo no abre la planta del MTPS. Hay que hacerlo en un Chrome de la red, con SIAC en Escritorio o Mis gestiones (en Mensajes el bridge no escucha).

1. Recargue la extensión 1.4.1 y la pestaña de `agente.php`. F12 → Consola. Un snapshot manual del tablero (06/09/13/15/18) debe seguir guardándose: esa ruta es la de la 1.4.0 y esta versión la conserva.
2. Ponga al agente en **Disponible**. Debe salir el log con ese texto, `retenido: false` y `via` diciendo qué selector coincidió (por ejemplo `etiqueta:estado` o `#valEstado`).
3. Póngalo en **pausa** (y, si la planta lo muestra, el tipo). El log cambia: `estadoAgente` es la pausa, `tipoPausa` el motivo si existe, `estadoDesdeMs` un número. En la consola de SIAC no hace falta un aviso visual: el estado queda en memoria al llegar `MTPS_AGENT_STATE`.
4. Sin colgar esa pausa, deje entrar una llamada. Debe crearse **un** documento en `ccEvidenciaLlamadaEstado` (`estado: pausa`) y **una** tarjeta en Chat «⚠️ Llamada entrante en pausa/calificando». Contestar en la planta no debe esperar a la captura.
5. Un segundo aviso del mismo número (el código llega uno o dos segundos después) no crea otro documento ni otra tarjeta.
6. Vuelva a Disponible y reciba otra llamada: no debe generarse evidencia por pausa.
7. Si el log dice que no encontró etiqueta, no hay evidencia de pausa. Ajuste `ESTADO_AGENTE_CFG` con el rótulo que vea en el DOM y repita desde el paso 2. No invente otro selector antes de ese mensaje.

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

1. Probar en local con `npm run dev`, sesión de Call Center, extensión **1.4.1** y planta abiertas. Siga los pasos de «Cómo comprobarlo en una sesión real de agente.php». La calificación (colgar sin finalizar la gestión y recibir otra llamada) sigue valiendo aunque la etiqueta de pausa no coincida.
2. Desde `D:\2026\Clientes\mtps\TomaTurno` (ahí `clasp` usa `rootDir` `gas`):

   ```bat
   clasp push
   ```

   `gas/appsscript.json` debe conservar el bloque `webapp` (`executeAs`: `USER_DEPLOYING`, `access`: `ANYONE_ANONYMOUS`). Si falta, el push borra la configuración del Web App que está en vivo.
3. En el editor de Apps Script: **Implementar → Administrar implementaciones →** el lápiz de la Web App **existente** (la de `VITE_SIAC_GAS_URL`) → **Versión: Nueva versión** → **Implementar**. No cambie la URL.
4. El front de Hosting se publica al fusionar en `main`. Las reglas de `ccEvidenciaLlamadaEstado` salen con el workflow manual de Firestore, no con el de Hosting.
