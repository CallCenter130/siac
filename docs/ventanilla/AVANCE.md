# Avance Ventanilla + ATUS

Base: PR #21 `cursor/inventario-ventanilla-atus-712d`. Nada se fusiona ni se despliega.
El orden del lunes es F0 → F1 → F3-1 → F2 → F5 → F7. F4 y F6 quedan planificados.

## Hecho

- **F0** — PR #22 `cursor/ventanilla-f0-regresion-712d`, head `c38045d558fc45a9de2c1f3fa62a03c7332f0e7a`. Pruebas puras y checklist V1–V41 en el manual de Ventanilla. Sin cambio en `src/`. Sin GAS.
- **F1** — PR #23, head `5de4ebf8ce711abd899691bd7634b5a32ba4dac2`. R1 el formulario sigue montado mientras el comprobante está abierto. R2 `onResuelto` distingue `servicio` y `gestion`. R3 `partirNombreCompleto`. R4 aviso si fallan las reglas del padrón. R5 sin correo de respaldo. R6 candado síncrono.
- **F3-1** — PR #24, head `d6133fc9caaf58201818fa040eebc257e39867a1` (código `b8d8622`). Id determinista. El duplicado del mismo minuto dice «Gestión ya registrada».
- **F2** — PR #25, head `e7402906562ea198f4337c2cdd4d2fd8a438aaf3` (código `3ec1f2d`). País condicional. Lote con `auditLog` (alta sin ticket). Espejo con nombre corto. `gas/atus/SyncEspejoAtus.js › sincronizarEspejoAtus`.
- **F5** — head `934a7c6b4f15`. `gas/atus/ImportPadronAtus.js › importarPadronAtus`. dryRun por defecto, LockService, cursor `ATUS_IMPORT_CURSOR`, `importRuns` solo con conteos, sin escribir la hoja. La importación de gestiones históricas queda en el plan.

- **F7** — PR #27 `cursor/ventanilla-f7-reporte-712d`, base #26, código `49c6355`, head `b24b10f497e99bb96d5d2042338a141714093b4c`. Pestaña «Atención al Usuario» en Supervisión → Toma Turno, con el patrón de `PanelKpiSemanalCc`: rango de hasta 31 días en hora de El Salvador, tarjetas, tablas por trámite, dirección, institución, audiencia, correspondencia, tipo de documento, sexo, característica, país, agente y por día, cola Registro de Usuario desde `metricsDaily`, y CSV sin nombres, documentos ni contactos. Lee `gestiones` por sede y rango (índice `gestiones(sedeId, registradoEn)` en `firestore.indexes.json`) y las fichas solo por sus campos de clasificación, con tope de 600. El alcance por sede lo da el selector de la página y las reglas; la prueba de reglas cubre ADMIN_SEDE en su sede y fuera de ella. Archivos: `src/modules/atus/lib/reporteAtencionUsuario.ts`, `src/modules/supervision/api/reporteAtencionUsuario.ts`, `src/modules/supervision/components/PanelAtencionUsuario.tsx`. Pruebas: `tests/ventanilla.f7.test.mjs` y `testF7ReporteAtencionUsuario` en `tests/firestore.rules.test.mjs`.
  - También en este PR: el placeholder del ticket en `FormularioAtusSiac.tsx` de F2 parecía un ticket real y rompía `tests/f0seg.unit.test.mjs`. Ahora es `SIAC-AAAA-MM-NNNN`.
  - También: `importarPadronAtusDryRun` e `importarPadronAtusAplicar` en `gas/atus/ImportPadronAtus.js` y dos entradas de menú en `gas/siac/Menu.js`, porque el editor no pasa argumentos. El ticket de aplicar sale de la propiedad `ATUS_IMPORT_TICKET`.
- **Runbook** — `docs/ventanilla/RUNBOOK-LUNES.md`: orden de fusión #21 → #27, qué publica cada merge, pasos del propietario con el archivo de cada función GAS.

## Pendiente

- **Decisión del propietario:** `firestore.rules.e2` no lleva los cambios de F2 y F5. Si producción está en E2, esas reglas solo salen con E4 (ver el runbook, paso 3).
- **Después del lunes:** F4 y F6, descritos en `docs/ventanilla/PLAN-POST-LUNES.md`, junto con el corte.

## Siguiente paso

Validar en local la rama de #27 (`npm.cmd run dev`, checklist V1–V41), y entonces seguir `docs/ventanilla/RUNBOOK-LUNES.md`. Nada se fusiona ni se despliega sin esa confirmación.

## Decisiones cerradas

- (a) El alta diaria en ventanilla lleva `auditLog` sin ticket. El ticket es obligatorio solo en correcciones y ediciones posteriores.
- (b) `atusEspejo` anónimo guarda solo `registrado` y un nombre corto. El nombre completo vive en `ciudadanos`. El kiosco sigue. `VITE_ATUS_LOOKUP_ENABLED` queda en N.
