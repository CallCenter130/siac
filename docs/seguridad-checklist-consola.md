# Checklist de consola (auditoría) — fuera del código

Este archivo registra lo que se puede afirmar desde el repo. Lo que vive en Firebase Console o en el diálogo de compartir de Drive no se puede comprobar desde aquí: queda **pendiente en consola**.

## App Check en enforcement

| API | Estado |
| --- | --- |
| Identity Toolkit | Pendiente en consola. El front ya inicializa App Check con reCAPTCHA Enterprise si hay `VITE_FIREBASE_APPCHECK_KEY`. El GAS verifica la firma del token (JWKS) y solo lo exige con `SIAC_AUTH_MODE=strict`. |
| Cloud Storage | Pendiente en consola. En el repo no hay `storage.rules` ni sección `storage` en `firebase.json`. El cliente no importa `firebase/storage`. |

## apiKey web

Pendiente en consola: restringir la apiKey por referrer (`https://siac-mtps.web.app/*`, `http://localhost:*` si hace falta) y por las APIs que el SPA usa (Identity Toolkit, Token Service, Firestore, App Check). La clave sigue en el bundle cuando el build de Hosting la inyecta: es pública por diseño del SDK y la restricción es de consola, no del código.

## Sheets y carpeta Drive «cualquiera con el enlace»

Pendiente en consola. Los cuatro libros que el front ya no embebe son los de configuración, listas maestras, logs y el histórico de agente (properties `ID_FILE_CONFIGURACION`, `ID_FILE_LISTAS`, `ID_FILE_LOG`, `ID_FILE_HIST_LOG_AGENTE`). La carpeta raíz es `ID_FOLDER_ROOT`. Deben estar compartidos solo con las cuentas que operan el GAS, no como «cualquiera con el enlace».

## Carpeta `09_CAPTURAS_PANTALLA`

Compartida **a propósito** en solo lectura con el grupo de Google del Call Center MTPS. No quitar ese permiso: el equipo abre las capturas desde Drive. El webhook de Chat no se documenta aquí.

## Reglas de Storage para capturas

Revisado en el repo: no existen. La captura manual y la automática suben la imagen por `doPost` al Web App. GAS (cuenta que ejecuta el script) la guarda en Drive y avisa por Chat. No hay upload ni download de esas imágenes contra Firebase Storage, así que no hay regla que aflojar ni que cerrar en este cambio. Si más adelante se usa un bucket, hay que añadir `storage.rules` antes de abrirlo.
