# Por qué no se ve el sello de reCAPTCHA

**Fecha del diagnóstico:** 2026-10-22

## Resumen

El sello («badge») de reCAPTCHA no es visible en `siac-mtps.web.app`, pero **no es por la CSP** que quitó `'unsafe-inline'` de `script-src` en el PR #9. Es el comportamiento por defecto de `ReCaptchaEnterpriseProvider` en modo invisible: Google crea el `<div class="grecaptcha-badge">` y lo deja posicionado fuera de pantalla (`right: -186px`) desde el primer render, sin ninguna transición hacia `right: 14px`. SIAC no tiene ningún CSS propio que oculte `.grecaptcha-badge` (se verificó con grep en `src/`).

## Cómo se verificó

1. Proveedor confirmado: `src/core/firebase.ts:9,51` usa `ReCaptchaEnterpriseProvider`, no `ReCaptchaV3Provider`.
2. Grep de `grecaptcha|recaptcha` en `src/**/*.{ts,tsx,css}` y `index.html`: ningún CSS propio toca `.grecaptcha-badge`.
3. Se sirvió `dist/` localmente con los headers reales de `firebase.json` (vía `firebase-tools emulators:start --only hosting`) y se abrió con Chrome headless (Puppeteer) comparando dos CSP:
   - La CSP actual (post-PR #9, `script-src` sin `'unsafe-inline'`).
   - La CSP anterior (`script-src` con `'unsafe-inline'`, tal como estaba antes del PR #9).
   En **ambos casos** el resultado fue idéntico: `grecaptcha` y `grecaptcha.enterprise` quedan definidos, el `<div class="grecaptcha-badge">` y su iframe existen en el DOM, `visibility: visible` y `display: block`, pero con `right: -186px` desde el primer instante y sin cambiar en 10 segundos de espera. **Cero mensajes de consola de tipo «Refused to…», «Content Security Policy» o «violat…» en ninguno de los dos casos.**
4. Conclusión: la CSP no bloquea nada relacionado a reCAPTCHA/App Check. El badge está fuera de pantalla por diseño del propio script de Google para esta integración (modo invisible/Enterprise), no por un error de SIAC.

## CSP revisada (sin cambios, ya cubre lo necesario)

`firebase.json` (política vigente):

- `script-src`: incluye `https://www.google.com` y `https://www.gstatic.com` (cubre `https://www.google.com/recaptcha/…` y `https://www.gstatic.com/recaptcha/…`). `https://recaptcha.google.com` no está de forma explícita, pero no se observó ningún intento de carga de script desde ese host durante la prueba.
- `connect-src`: tiene `https://*.googleapis.com` (cubre `content-firebaseappcheck.googleapis.com`, que es un único label antes de `.googleapis.com`) y `https://*.google.com` (cubre `recaptcha.google.com` si algún día hace falta).
- `frame-src`: tiene `https://*.google.com` y `https://www.google.com` (cubre el iframe `recaptcha/enterprise/anchor` que usa el badge).
- `style-src`: conserva `'unsafe-inline'` (no se tocó en el PR #9), así que un estilo en línea que inyecte el script de Google no se bloquea.

No se encontró ningún bloqueo real, así que no se modificó la CSP (no hacía falta volver a agregar `'unsafe-inline'` a `script-src` ni agregar hosts nuevos).

## Qué se corrigió

El badge oculto, sea por diseño de Google o por elección del sitio, obliga a mostrar el aviso legal de reCAPTCHA en la UI. SIAC no lo tenía en ningún lado (grep de «reCAPTCHA», «Privacy Policy», «Términos» en `src/` y `index.html`: cero resultados antes de este cambio). Se agregó un aviso visible y pequeño en los dos únicos puntos donde SIAC muestra un pie de página:

- `src/app/pages/LoginPage.tsx` (pantalla de login, sin sesión).
- `src/app/layout/AppLayout.tsx` (shell con sesión).

Componente compartido: `src/modules/shared-ui/RecaptchaNotice.tsx`, exportado desde `src/modules/shared-ui/index.ts`. Texto: «Este sitio está protegido por reCAPTCHA y se aplican la Política de privacidad y los Términos del servicio de Google», con enlaces a `https://policies.google.com/privacy` y `https://policies.google.com/terms`.
