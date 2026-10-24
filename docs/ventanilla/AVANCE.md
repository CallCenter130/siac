# Avance Ventanilla + ATUS

Base: PR #21 `cursor/inventario-ventanilla-atus-712d`. Nada se fusiona ni se despliega.
El orden del lunes es F0 → F1 → F3-1 → F2 → F5 → F7. F4 y F6 quedan planificados.

## Hecho

- **F0** — PR #22 `cursor/ventanilla-f0-regresion-712d`, head `8834a6725a36`. Pruebas puras y checklist V1–V41 en el manual de Ventanilla. Sin cambio en `src/`. Sin GAS.
- **F1** — PR #23, head `8562ff0752ba`. R1 el formulario sigue montado mientras el comprobante está abierto. R2 `onResuelto` distingue `servicio` y `gestion`. R3 `partirNombreCompleto`. R4 aviso si fallan las reglas del padrón. R5 sin correo de respaldo. R6 candado síncrono.
- **F3-1** — PR #24, head `790055d26240` (revisión: id sin documento, lectura de id libre para ADMIN_SEDE). Id determinista. El duplicado del mismo minuto dice «Gestión ya registrada».
- **F2** — PR #25, head `b312e566b95b` (revisión: V36, auditoría obligatoria en reglas de `ciudadanos`, apellido sin inicial, migración completa de `atusEspejo`). País condicional. Lote con `auditLog` (alta sin ticket). Espejo con nombre corto. `gas/atus/SyncEspejoAtus.js › sincronizarEspejoAtus`.
- **F5** — PR #26, head `1593d8248205` (revisión: clave validada, `exists:false`, estado por escritura, dryRun con `desde` y conteo completo). `gas/atus/ImportPadronAtus.js › importarPadronAtus`. dryRun por defecto, LockService, cursor `ATUS_IMPORT_CURSOR`, `importRuns` solo con conteos, sin escribir la hoja. La importación de gestiones históricas queda en el plan.

- **F7** — PR #27 `cursor/ventanilla-f7-reporte-712d`, base #26, código `49c6355`, head `55121afe5d6f` (antes de anotar este avance). Pestaña «Atención al Usuario» en Supervisión → Toma Turno, con el patrón de `PanelKpiSemanalCc`: rango de hasta 31 días en hora de El Salvador, tarjetas, tablas por trámite, dirección, institución, audiencia, correspondencia, tipo de documento, sexo, característica, país, agente y por día, cola Registro de Usuario desde `metricsDaily`, y CSV sin nombres, documentos ni contactos. Lee `gestiones` por sede y rango (índice `gestiones(sedeId, registradoEn)` en `firestore.indexes.json`) y las fichas solo por sus campos de clasificación, con tope de 600. El alcance por sede lo da el selector de la página y las reglas; la prueba de reglas cubre ADMIN_SEDE en su sede y fuera de ella. Archivos: `src/modules/atus/lib/reporteAtencionUsuario.ts`, `src/modules/supervision/api/reporteAtencionUsuario.ts`, `src/modules/supervision/components/PanelAtencionUsuario.tsx`. Pruebas: `tests/ventanilla.f7.test.mjs` y `testF7ReporteAtencionUsuario` en `tests/firestore.rules.test.mjs`.
  - También en este PR: el placeholder del ticket en `FormularioAtusSiac.tsx` de F2 parecía un ticket real y rompía `tests/f0seg.unit.test.mjs`. Ahora es `SIAC-AAAA-MM-NNNN`.
  - También: `importarPadronAtusDryRun` e `importarPadronAtusAplicar` en `gas/atus/ImportPadronAtus.js` y dos entradas de menú en `gas/siac/Menu.js`, porque el editor no pasa argumentos. El ticket de aplicar sale de la propiedad `ATUS_IMPORT_TICKET`.
- **Runbook** — `docs/ventanilla/RUNBOOK-LUNES.md`: un solo merge por PR de integración, reglas antes que Hosting, pasos del propietario con el archivo de cada función GAS.

## Revisión de #21–#26 (REVISION_PR21-26)

Cadena rebasada sobre el `main` actual, un commit por fase, push con `--force-with-lease`. Nada fusionado.

- **#24** `gestiones`: `get` permite documento inexistente (`resource == null`) o de la sede; `list` sigue acotado. El id ya no lleva el documento: usa `hashCorto(keyAtus)`. Prueba de reglas con ADMIN_SEDE puro en transacción.
- **#25** V36: `planificarEscrituraFicha` no escribe si nada cambió; el ticket solo se pide si cambia nombres, apellidos, tipo o número que ya tenían valor; completar vacíos o contacto va sin ticket. Reglas de `ciudadanos`: `_rev` +1, `_auditId`, `auditLog` en el mismo lote, ticket si cambia la identidad, `hasOnly`, apellido que no sea una inicial. Pruebas negativas: set sin `auditLog`, cambio de apellido sin ticket. El apellido «L.» ya no queda como apellido (`partirNombreParaFormulario`, `esApellidoIncompleto`). Migración completa: `gas/atus/MigrarEspejoAtus.js › migrarEspejoAtus` (dryRun por defecto, candado, cursor, recorre todos los documentos) con `siacFsBatchSetEstricto` en `gas/siac/Firestore.js`.
- **#26** `gas/atus/ImportPadronAtus.js`: clave `DUI-#########` o `RES|DCA|PAS-` + 5–20 alfanuméricos y coherente con tipo y número; altas con `currentDocument: { exists: false }` y revisión del estado de cada escritura; el dryRun no mueve el cursor, acepta `desde`, y `contar: true` recorre toda la hoja sin tocar Firestore; los duplicados se detectan en toda la hoja.
- **No hecho:** #23 desmontaje opcional `onComprobanteVisible?.(false)` (opcional en la revisión); cuentas sintéticas @mtps.gob.sv de prueba (se usan las ya permitidas del escáner).

## Pendiente

- **Decisión del propietario:** `firestore.rules.e2` no lleva los cambios de F2, F3-1 y F5. Si producción está en E2, esas reglas solo salen con E4 (ver el runbook, paso 3).
- **Abierto:** la captura del Call Center escribe `ciudadanos` sin `auditLog` (como en `main`).
- **Después del lunes:** F4 y F6, descritos en `docs/ventanilla/PLAN-POST-LUNES.md`, junto con el corte.

## Siguiente paso

Validar en local la rama de integración (`npm.cmd run dev`, checklist V1–V41) y recién entonces seguir `docs/ventanilla/RUNBOOK-LUNES.md`. Nada se fusiona ni se despliega sin esa confirmación.

## Decisiones cerradas

- (a) El alta diaria en ventanilla lleva `auditLog` sin ticket. El ticket es obligatorio solo en correcciones y ediciones posteriores.
- (b) `atusEspejo` anónimo guarda solo `registrado` y un nombre corto. El nombre completo vive en `ciudadanos`. El kiosco sigue. `VITE_ATUS_LOOKUP_ENABLED` queda en N.
