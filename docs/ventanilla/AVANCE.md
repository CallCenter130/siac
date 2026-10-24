# Avance Ventanilla + ATUS

Base: PR #21 `cursor/inventario-ventanilla-atus-712d`. Nada se fusiona ni se despliega.
El orden del lunes es F0 → F1 → F3-1 → F2 → F5 → F7. F4 y F6 quedan planificados.

## Hecho

- **F0** — PR #22 `cursor/ventanilla-f0-regresion-712d`, head `c38045d558fc45a9de2c1f3fa62a03c7332f0e7a`. Pruebas puras y checklist V1–V41 en el manual de Ventanilla. Sin cambio en `src/`. Sin GAS.
- **F1** — PR #23, head `5de4ebf8ce711abd899691bd7634b5a32ba4dac2`. R1 el formulario sigue montado mientras el comprobante está abierto. R2 `onResuelto` distingue `servicio` y `gestion`. R3 `partirNombreCompleto`. R4 aviso si fallan las reglas del padrón. R5 sin correo de respaldo. R6 candado síncrono.
- **F3-1** — head `b8d862290481ead1dff8406634dfd68f90732b07`. Id `G_{keyAtus}_{turno|sinTurno}_{yyyyMMddHHmm}_{hash}` en zona America/El_Salvador. `registrarGestion` hace `runTransaction` + `setDoc` sin merge. Si el id ya existe, el mensaje es «Gestión ya registrada».

## Pendiente

- **F2** país condicional; `upsertCiudadano` en un solo lote con `auditLog` (alta diaria sin ticket; ticket solo en corrección); `canModificarFichaAtus` y límites en reglas; homologación sexo/característica; espejo público solo con `registrado` y nombre corto; migración en `SyncEspejoAtus`; `VITE_ATUS_LOOKUP_ENABLED` sigue en N.
- **F5** `gas/atus/ImportPadronAtus.js › importarPadronAtus` (dryRun por defecto, lock, cursor, auditoría, sin escribir el legado).
- **F7** pestaña Supervisión «Atención al Usuario» con el patrón del Call Center.
- **Después del lunes:** F4 edición de gestiones (segunda lista blanca solo ATUS) y F6 propuestas de catálogo. Plan de corte en el análisis §4.9.

## Siguiente paso

F2: país condicional en el formulario; `upsertCiudadano` en un solo lote con `auditLog` (alta diaria sin ticket); `canModificarFichaAtus` y límites en las reglas de `ciudadanos`; homologación de sexo y característica; espejo público con `registrado` y nombre corto, incluida la migración en `gas/atus/SyncEspejoAtus.js › sincronizarEspejoAtus`.

## Decisiones cerradas

- (a) El alta diaria en ventanilla lleva `auditLog` sin ticket. El ticket es obligatorio solo en correcciones y ediciones posteriores.
- (b) `atusEspejo` anónimo guarda solo `registrado` y un nombre corto. El nombre completo vive en `ciudadanos`. El kiosco sigue. `VITE_ATUS_LOOKUP_ENABLED` queda en N.
