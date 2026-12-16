# Identidad de la Web API y rotación del token estático

El Web App sigue siendo el mismo `/exec` (`executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`). No se crea otra implementación. El despliegue del servidor es `clasp push` y una **versión nueva de esa misma implementación**.

## Modo `SIAC_AUTH_MODE`

Property de script. Si no está definida, el código usa **dual**.

| Modo | Token estático | ID token Firebase | App Check |
| --- | --- | --- | --- |
| `legacy` | Igual que hoy en las acciones que ya lo pedían | No se exige | No se exige |
| `dual` (default) | Igual que hoy | Si viene, se verifica con `accounts:lookup` (aud/iss = `mtpssv`, exp, firma la comprueba Google). Si no viene, se acepta y se anota el `action`. Si viene y es inválido, se rechaza. | Se verifica la firma RS256 contra el JWKS de Firebase. Si falta o no se puede comprobar, solo se anota. |
| `strict` | Igual que hoy | Obligatorio y válido | Obligatorio y válido. Sin `FIREBASE_PROJECT_NUMBER` también rechaza. |

> Desde 2026-12-16 la columna «Token estático» ya no aplica a la app web: ver «Sin token compartido en el navegador» más abajo.

Las capturas (`enviarCapturaPantalla` y la automática) ya exigían ID token antes de este cambio. En `legacy` y `dual` siguen exigiéndolo. El modo no las afloja.

`marcarPrimerAcceso` y `marcarCierreSesion` siguen autenticando solo con el ID token (sin token estático).

### Cómo cambiar el modo

En el editor de Apps Script, con el proyecto SIAC ya abierto:

```
fijarAuthModeSiac('dual')
fijarAuthModeSiac('strict')
fijarAuthModeSiac('legacy')
estadoAuthSiac()
limpiarAuthAusentesSiac()
```

Archivo: `gas/siac/SiacAuthMode.js`.

`estadoAuthSiac` muestra el modo, si hay apiKey y número de proyecto (sí/no, sin el valor) y las últimas llamadas sin ID token o sin App Check. No imprime tokens.

Orden recomendado:

1. Publicar el front (Hosting) para que el SPA empiece a mandar `idToken` y `appCheckToken`.
2. `clasp push` y nueva versión del **mismo** `/exec`. Dejar `dual`.
3. `configurarFirebaseProjectNumberSiac('<messagingSenderId>')` — es el número de proyecto, no el id `mtpssv`.
4. Confirmar que `FIREBASE_WEB_API_KEY` ya está (la misma apiKey web). Si no: `configurarFirebaseWebApiKeySiac('…')` en `gas/siac/MarcasSicap.js`.
5. Revisar `estadoAuthSiac()`. Cuando las acciones del SPA dejen de salir en `ausentes`, pasar a `fijarAuthModeSiac('strict')`.
6. Si algo del Call Center, de las capturas o de un trigger deja de responder, `fijarAuthModeSiac('legacy')` vuelve al token estático sin tocar el deployment.

La extensión MTPS-Chrome-Bridge 1.4.1 no llama a este `/exec`. Habla con `agente.php` y con otro Web App de CRM. Los triggers de tiempo no pasan por `doGet`/`doPost`.

## ID token

`verificarFirebaseIdTokenSiac_` (`gas/siac/MarcasSicap.js`) revisa `aud`, `iss` (`https://securetoken.google.com/mtpssv`), `exp` e `iat`, y luego `POST https://identitytoolkit.googleapis.com/v1/accounts:lookup`. Identity Toolkit rechaza firma inválida, token vencido o de otro proyecto. GAS no verifica RS256 del ID token en local: no hace falta, porque lookup ya lo hace Google. El resultado correcto se guarda en `CacheService` unos minutos (clave = hash del token, valor = email).

El navegador lo manda en el cuerpo `text/plain` del POST al mismo `/exec` (marcas, buzones, notify, lookup, productividad y capturas). No va en una cabecera: un header custom dispara preflight y el Web App no responde OPTIONS. El GET JSONP sigue existiendo, pero el front ya no lo usa para estas acciones: el query no alcanza para el ID token y el token de App Check a la vez, y el parámetro que se caía era `appCheckToken` (`falta:'appCheck'`, el token ni siquiera llegaba a verificarse).

## App Check

`gas/siac/SiacJwtVerify.js` baja `https://firebaseappcheck.googleapis.com/v1/jwks`, cachea las claves 6 horas y comprueba PKCS#1 v1.5 / SHA-256 con `BigInt`. Revisa `alg=RS256`, `iss` y `aud` contra `FIREBASE_PROJECT_NUMBER`.

En `dual` un fallo de App Check no corta la llamada. Si el parámetro no viene, se anota `appCheck`. Si viene y la firma no cierra, se anota `appCheck:<motivo>` (`firma`, `iss-aud`, `jwks`, …). `strict` rechaza los dos casos. Este cambio no afloja esa verificación: el mismo `exigirIdentidadSiac_` corre sobre el cuerpo POST.

`doPost` reconoce las acciones de `doGet` y las reenvía a `doGet` con un `e.parameter` armado desde el JSON. No hay deployment nuevo ni URL nueva. Hace falta `clasp push` y **una versión nueva de la misma implementación** `/exec` antes de publicar el front: si el front llega primero, esas acciones reciben `No autorizado` hasta que el GAS nuevo esté en esa implementación.

### Si después del despliegue `estadoAuthSiac` sigue anotando `appCheck`

Eso ya no es el query: el cuerpo trae el token solo si `getToken` de App Check devolvió uno. El SDK traga un HTTP 403 del intercambio (`content-firebaseappcheck.googleapis.com`) y deja de reintentar cerca de 24 h en esa pestaña. La consola del navegador muestra una sola línea `[SIAC] App Check sin token (appCheck/…)` sin el token. Si el código es `appCheck/recaptcha-error`, `appCheck/fetch-status-error` o `appCheck/initial-throttle`, hay que revisar la consola (no se puede deducir el valor desde el repo):

1. Firebase Console del proyecto `mtpssv` → App Check → la app web cuyo `appId` es el de `VITE_FIREBASE_APP_ID` → registrarla con el proveedor reCAPTCHA Enterprise y la **misma** site key que `VITE_FIREBASE_APPCHECK_KEY`. La clave tiene que ser score (invisible), no checkbox.
2. Google Cloud → Security → reCAPTCHA Enterprise → esa clave → dominios: `siac-mtps.web.app`. `localhost` solo si se prueba en dev.
3. Google Cloud → APIs y servicios → «Firebase App Check API» habilitada.
4. Credenciales → la API key de navegador (`VITE_FIREBASE_API_KEY`) → restricciones de API que incluyan Firebase App Check API, y referrers `https://siac-mtps.web.app/*`.
5. Cerrar la pestaña de SIAC (el SDK puede seguir en backoff) y volver a entrar. En el editor GAS: `limpiarAuthAusentesSiac()` y después `estadoAuthSiac()`.

La extensión MTPS Chrome Bridge no llama a este `/exec` (habla con `agente.php` y con otro Web App de CRM). Los triggers de tiempo tampoco pasan por `doGet`/`doPost`.

Enforcement de App Check en Identity Toolkit y Storage sigue siendo un ajuste de consola. Ver el checklist del PR.

## Sin token compartido en el navegador (desde 2026-12-16)

El bundle web ya no lleva `VITE_SIAC_BUZONES_TOKEN`. Todas las rutas de la Web API que lo pedían (`ping`, `lookupPhone`, `notifyGestion`, `notifyAcceso`, `registrarCalculoLiquidacion`, `listarCalculosLiquidacion`, `reporteCalculosLiquidacion`, `historialAtus`, `productividadHist` y los buzones) pasan por `exigirAccesoApiSiac_` (`gas/siac/SiacApiAuth.js`):

- **Con ID token:** se verifica (`aud`/`iss` `mtpssv`, `exp`, `iat` y `accounts:lookup`), el usuario debe estar activo en `users/{uid}` con un rol permitido para la acción (`SiacRoles.js`) y App Check se exige según `SIAC_AUTH_MODE`. Esto vale **también en `legacy`**: ese modo ya no abre la Web API, solo deja de mirar App Check.
- **Sin ID token:** solo un servicio con el token estático válido, y solo en las acciones de `SIAC_API_ACCIONES_SERVICIO_`. La lista está **vacía**: ningún consumidor sin navegador usa ese token (SICAP usa su propio `SICAP_SERVICE_TOKEN`; el envío de roles usa `SIAC_ROLES_PUSH_TOKEN`; los paneles de pared de la planta y del CC-130 incrustan SIAC con sesión; los triggers no pasan por `doGet`/`doPost`).
- Un bundle viejo que todavía manda `token` junto con el ID token sigue funcionando: el `token` se ignora.
- Buzones: el agente es el correo del ID token, ya no el parámetro `agenteEmail`.

El build falla si existe una variable `VITE_*` con `TOKEN`, `SECRET`, `PASSWORD`, `PRIVATE` o `CREDENTIAL` en el nombre (`vite.config.ts`), y `scripts/checks/secretos-scan.mjs` falla si el `dist` trae un token incrustado. Corre en CI y antes de publicar Hosting.

### Retiro del token estático (después de publicar)

1. Publicar GAS (`clasp push` + versión nueva del mismo `/exec`) **antes o junto con** Hosting: el GAS nuevo acepta los dos bundles.
2. Publicar Hosting (bundle sin token).
3. En SIAC → Mantenimiento → **Secretos del sistema** (ROOT): **Borrar** `SIAC_API_TOKEN`, `SIAC_BUZONES_TOKEN` y `SIAC_API_TOKEN_ANTERIOR`. No hace falta rotarlos: ninguna ruta los acepta y el valor viejo quedó expuesto en bundles anteriores. Si algún día un servicio lo necesita, cargar un valor **nuevo** y agregar la acción a `SIAC_API_ACCIONES_SERVICIO_`.
4. En GitHub → Settings → Secrets → Actions: borrar `VITE_SIAC_BUZONES_TOKEN` (el workflow ya no lo usa).
5. Opcional: `estadoAuthSiac()` (`gas/siac/SiacAuthMode.js`) para revisar `ausentes` y, cuando App Check esté estable, `fijarAuthModeSiac('strict')`.
