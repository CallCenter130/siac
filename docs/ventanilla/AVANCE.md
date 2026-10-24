# Avance Ventanilla + ATUS

Base: PR #21 `cursor/inventario-ventanilla-atus-712d`. Nada se fusiona ni se despliega.
El orden del lunes es F0 → F1 → F3-1 → F2 → F5 → F7. F4 y F6 quedan planificados.

## Hecho

- **F0** — PR #22 `cursor/ventanilla-f0-regresion-712d`, head `c38045d558fc45a9de2c1f3fa62a03c7332f0e7a`. Pruebas puras y checklist V1–V41 en el manual de Ventanilla. Sin cambio en `src/`. Sin GAS.
- **F1** — PR #23, head `5de4ebf8ce711abd899691bd7634b5a32ba4dac2`. R1 el formulario sigue montado mientras el comprobante está abierto. R2 `onResuelto` distingue `servicio` y `gestion`. R3 `partirNombreCompleto`. R4 aviso si fallan las reglas del padrón. R5 sin correo de respaldo. R6 candado síncrono.
- **F3-1** — PR #24, head `d6133fc9caaf58201818fa040eebc257e39867a1` (código `b8d8622`). Id determinista. El duplicado del mismo minuto dice «Gestión ya registrada».
- **F2** — head `3ec1f2db9f47`. País condicional (DCA = Centroamérica, PAS/RES = ISO, DUI oculto). `upsertCiudadano` en un lote: padrón, versión, espejo y `auditLog`. El alta no lleva ticket; la corrección sí. `canModificarFichaAtus` (supervisor o más; el administrador de sede no se acota porque la ficha no tiene sede). Límites de tamaño. Espejo público: `registrado` y nombre corto. Migración en `gas/atus/SyncEspejoAtus.js › sincronizarEspejoAtus`. `VITE_ATUS_LOOKUP_ENABLED` sigue en N.

## Pendiente

- **F5** `gas/atus/ImportPadronAtus.js › importarPadronAtus` (dryRun por defecto, lock, cursor, auditoría, sin escribir el legado).
- **F7** pestaña Supervisión «Atención al Usuario» con el patrón del Call Center.
- **Después del lunes:** F4 edición de gestiones (segunda lista blanca solo ATUS) y F6 propuestas de catálogo. Plan de corte en el análisis §4.9.

## Siguiente paso

F5: `gas/atus/ImportPadronAtus.js › importarPadronAtus`, dryRun por defecto, LockService, cursor `ATUS_IMPORT_CURSOR`, auditoría sin datos personales y sin escribir la hoja legado.

## Decisiones cerradas

- (a) El alta diaria en ventanilla lleva `auditLog` sin ticket. El ticket es obligatorio solo en correcciones y ediciones posteriores.
- (b) `atusEspejo` anónimo guarda solo `registrado` y un nombre corto. El nombre completo vive en `ciudadanos`. El kiosco sigue. `VITE_ATUS_LOOKUP_ENABLED` queda en N.
