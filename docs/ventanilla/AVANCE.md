# Avance Ventanilla + ATUS

Base: PR #21 `cursor/inventario-ventanilla-atus-712d`. Nada se fusiona ni se despliega.
El orden del lunes es F0 → F1 → F3-1 → F2 → F5 → F7. F4 y F6 quedan planificados.

## Hecho

- **F0** — PR #22 `cursor/ventanilla-f0-regresion-712d`, head `c38045d558fc45a9de2c1f3fa62a03c7332f0e7a`. Pruebas puras y checklist V1–V41 en el manual de Ventanilla. Sin cambio en `src/`. Sin GAS.
- **F1** — PR #23, head `5de4ebf8ce711abd899691bd7634b5a32ba4dac2`. R1 el formulario sigue montado mientras el comprobante está abierto. R2 `onResuelto` distingue `servicio` y `gestion`. R3 `partirNombreCompleto`. R4 aviso si fallan las reglas del padrón. R5 sin correo de respaldo. R6 candado síncrono.
- **F3-1** — PR #24, head `d6133fc9caaf58201818fa040eebc257e39867a1` (código `b8d8622`). Id determinista. El duplicado del mismo minuto dice «Gestión ya registrada».
- **F2** — PR #25, head `e7402906562ea198f4337c2cdd4d2fd8a438aaf3` (código `3ec1f2d`). País condicional. Lote con `auditLog` (alta sin ticket). Espejo con nombre corto. `gas/atus/SyncEspejoAtus.js › sincronizarEspejoAtus`.
- **F5** — head `934a7c6b4f15`. `gas/atus/ImportPadronAtus.js › importarPadronAtus`. dryRun por defecto, LockService, cursor `ATUS_IMPORT_CURSOR`, `importRuns` solo con conteos, sin escribir la hoja. La importación de gestiones históricas queda en el plan.

## Pendiente

- **F7** pestaña Supervisión «Atención al Usuario» con el patrón del Call Center.
- **Después del lunes:** F4 y F6, descritos en `docs/ventanilla/PLAN-POST-LUNES.md`, junto con el corte.

## Siguiente paso

F7: pestaña Supervisión «Atención al Usuario» con el patrón de `PanelKpiSemanalCc` (rango, Firestore, CSV). Sin nombres ni documentos en el informe.

## Decisiones cerradas

- (a) El alta diaria en ventanilla lleva `auditLog` sin ticket. El ticket es obligatorio solo en correcciones y ediciones posteriores.
- (b) `atusEspejo` anónimo guarda solo `registrado` y un nombre corto. El nombre completo vive en `ciudadanos`. El kiosco sigue. `VITE_ATUS_LOOKUP_ENABLED` queda en N.
