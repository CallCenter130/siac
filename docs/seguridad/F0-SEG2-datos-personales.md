# F0-SEG2 — datos de identificación y manuales

Ticket `SIAC-2026-10-0003`. Este documento describe el PR-A. No contiene valores sustituidos.

## Qué cambió

- El registro de ejemplo de `infra/drive-templates/SIAC_CITAS_DIA.csv` fue sustituido por uno ficticio (`00000000-0`, «Persona Ejemplo»).
- Los ejemplos de documento en `docs/24-integracion-citas-dtic.md` usan el mismo DUI ficticio.
- `ID_FOLDER_ROOT` y `GAS_DEPLOYMENT_ID` en `infra/drive-templates/TBL_CONFIGURACION.csv` quedaron vacíos.
- `InformacionAgente.md` salió del índice de git. `.gitignore` ignora `InformacionAgente*.md`, `*chat-export*` y `*.cursor-chat.md`.
- Los manuales de usuario entran al bundle solo por la lista blanca `MANUALES_PUBLICOS` de `src/modules/mantenimiento/lib/manualesCatalog.ts`.
- El resto de `docs/**/*.md` no va en el JavaScript. Un paso de `.github/workflows/firebase-deploy.yml` los sube a `manualesTecnicos/{slug}` en la base `siac`, después de pasar el escáner. Si un archivo falla, no se sube.
- `ManualesPanel.tsx` pide esos documentos solo con sesión iniciada y rol ROOT. Sin permiso muestra «Documento restringido».

## Manuales que quedan en el bundle

Confirmar esta lista. No incluye plantillas ni manuales técnicos.

- `docs/00-enlaces-sistema.md`
- `docs/manuales/usuarios/README.md`
- `docs/manuales/usuarios/01-MANTENIMIENTO.md` a `23-OPS-MAN-CC.md` (los 23 numerados)

Quedan fuera del bundle, entre otros: `docs/manuales/usuarios/_PLANTILLA.md`, `docs/manuales/README.md`, `docs/manuales/tecnicos/**` y el resto de `docs/*.md`.

## Reglas

En `firestore.rules`, `manualesTecnicos/{slug}`:

- `read` si hay sesión, `email_verified` y rol ROOT leído de `users/{uid}`.
- `write` es `false` para el cliente.

## Escáner

`scripts/checks/anti-datos-personales.mjs` recorre `git ls-files` (salvo binarios y `package-lock.json`) y, con `--dir dist`, el directorio de build. Falla ante un DUI distinto de `00000000-0` o ante un correo cuyo dominio no sea `dominio.test` ni `example.com`, salvo `scripts/checks/correos-permitidos.json`. El informe es ruta y línea, nunca el valor. Sobre `dist/` no marca correos que están en una línea de licencia de una dependencia (`Copyright`, `@author`, `@license`): el árbol versionado sí los marcaría si estuvieran en el repo.

`ci.yml` y `guard-cost.yml` ejecutan ese escáner sobre `dist/` después de `npm run build`. `ci.yml` también corre `npm run test:unit`.

## Funciones que el usuario debe ejecutar

Ninguna función de Apps Script. No hay `configurar*` nuevo.

El paso de publicación es `node scripts/publicarManualesTecnicos.mjs` (archivo `scripts/publicarManualesTecnicos.mjs`), dentro de `.github/workflows/firebase-deploy.yml`, después del build y antes del despliegue de Hosting. Usa la cuenta de servicio que el workflow ya autentica. Ambiente: el del workflow al fusionar en `main` (Hosting de producción). No lanzar el workflow a mano salvo decisión expresa.

## Pendiente de decisión

Estos buzones de unidad no están en `gas/siac/BuzonesSiac.js` ni en `TBL_CONFIGURACION.csv`, pero el sistema los publica (canal ético, catálogo, sitio). Se dejaron en la lista blanca para no cambiar lo que ve el agente. Si deben salir del repositorio, hay que sustituirlos:

- `antisoborno@mtps.gob.sv`
- `rncam@mtps.gob.sv`
- `contrato.dgt@mtps.gob.sv`
- `info@mtps.gob.sv`
- `perfiles.laboral@mtps.gob.sv`
- `inspeccion-agropecuaria@mtps.gob.sv`
- `n.laboral@mtps.gob.sv`

La ausencia de correo de sesión en una gestión de ATUS usa ahora el buzón `callcenter@mtps.gob.sv` (`FormularioAtusSiac.tsx`).

## Limpieza del historial

No se ejecuta en este PR. El procedimiento está en [F0-SEG2-limpieza-historial.md](./F0-SEG2-limpieza-historial.md).
