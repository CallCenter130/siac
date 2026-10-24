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

## Revisión del #28 (head 92b260a)

Todo en la rama de integración `cursor/ventanilla-integracion-712d` (PR #28). Un commit por punto. Nada fusionado.

1. **Regresión del Call Center.** La captura CC (`ciudadanosCc.ts`: alta `TEL-`/`MAIL-`, anónima, agregar teléfono, hidratación) ahora escribe la ficha con su `auditLog` en el mismo lote, con el mismo armado que Ventanilla (`src/modules/atus/lib/fichaAuditoria.ts`). Se eliminó la rama «solo CC sin auditoría» de `firestore.rules`: una sola regla vale para todos los roles. En `TEL-`/`MAIL-` el nombre se corrige sin ticket (auditado). Pruebas de reglas: ROOT, ADMIN, ADMIN_SEDE, AGENTE_CC, AGENTE_CC+SUPERVISOR, AGENTE_CC+VENTANILLA, JEFE_CC+SUPERVISOR+VENTANILLA y CORREO_CC en alta `TEL-`, anónima, agregar teléfono y alta desde candidato, más negativas (sin `auditLog`, cambio de identidad por documento sin ticket). La prueba falla contra las reglas anteriores.
2. **Fichas heredadas.** En una actualización solo se validan los campos que cambian (`diff().affectedKeys()`), incluido `hasOnly` de claves. Pruebas con apellido de una inicial, nombres de más de 60, `docNorm` vacío o fuera de rango, característica no homologada, clave heredada ajena y correo largo: agregar teléfono pasa (AGENTE_CC, AGENTE_CC+SUPERVISOR, VENTANILLA, ADMIN); tocar el campo inválido sigue fallando.
3. **E2.** `firestore.rules.e2` lleva `ciudadanos`, `atusEspejo` e `importRuns` idénticos a E4 (F3-1 y F7 no necesitan regla en E2). `tests/firestore.rules.test.mjs` corre contra los dos archivos (`RULES_FILE` para uno solo; las pruebas propias de E4 están en `E4_SOLO`). `tests/ventanilla.reglasE2.test.mjs` compara los bloques. El runbook publica `reglas-e2`.
4. **CI.** Job `rules` en `.github/workflows/ci.yml` (Java 21, `npm run test:rules` con el emulador, contra E4 y E2).
5. **Runbook.** Paso 11 con captura CC (ADMIN y varios roles), reversa en pareja reglas + Hosting con etiqueta `pre-ventanilla`, sección 6 corregida.
6. **Menores.** `siacFsBatchSetEstricto`: una escritura sin estado cuenta como fallo (`code -1`). Correos de `tests/firestore.rules.test.mjs` cambiados a cuentas sintéticas `agente01` a `agente60` del dominio institucional (listadas en `scripts/checks/correos-permitidos.json`).

Además: la hidratación desde el espejo ya no intenta un `merge` sobre un documento inexistente (creaba una ficha sin campos y las reglas la negaban); ahora sigue al alta completa. `docNorm` y `tipoDoc` se derivan de la clave cuando el candidato no los trae.

## Tercera revisión del #28 (head 0847ec5)

La captura CC quedó bien; tres ajustes más, un commit por punto en la misma rama. Nada fusionado.

1. **Clave atada a `tipoDoc`/`docNorm`** (`firestore.rules` y `firestore.rules.e2`). Al crear: con `DUI-`, `RES-`, `DCA-` o `PAS-` la clave debe ser `tipoDoc + docNorm`; con `TEL-` o `MAIL-` debe empezar con ese mismo prefijo. `identidadSeudoFicha(keyAtus)` exige además `keyAtus.matches('^(TEL|MAIL)-.+')`, y la tercera rama de `entradaAuditOk` (E4) exige lo mismo sobre `docId`. Así no se crea `ciudadanos/DUI-#########` declarándola `TEL-` para renombrarla sin ticket. Pruebas negativas: crear una clave DUI con `tipoDoc` `TEL-`, `docNorm` distinto de la clave, prefijos cruzados `TEL-`/`MAIL-`, y renombrar sin ticket una clave DUI (también si la ficha heredada dice `TEL-`), con VENTANILLA, ADMIN y AGENTE_CC. Probado: sin el cambio de reglas la prueba falla.
2. **Hidratación** (`ciudadanosCc.ts`). `tipoDoc` y `docNorm` salen siempre de la clave (`identidadDeClave` en `fichaAuditoria.ts`). Si el candidato trae otros valores gana la clave y el motivo de la auditoría anota «difiere de la clave: gana la clave». Una clave sin prefijo o sin cuerpo se rechaza en vez de caer a `DUI-`. Prueba unitaria en `tests/ventanilla.ccAuditoria.test.mjs`.
3. **`auditLog` de fichas.** E4 ya exigía el id `ciudadanos__docId__rev` y `getAfter(ficha)._auditId == id` en `entradaAuditOk`. E2 no: se agregó `auditFichaIdOk` (solo cuando `coleccion == 'ciudadanos'`; las demás colecciones de E2 no cambian). Pruebas: reservar por adelantado el id de una ficha inexistente, un id que no es el canónico y una entrada sin su ficha en el lote fallan; el lote completo pasa. Probado: sin el cambio, la prueba falla en E2.

Opcionales: SUPERVISOR_CC agregado a `testCapturaCcAuditadaTodosLosRoles`. No se cambiaron los correos sintéticos a `dominio.test`: `isMtps()` exige el dominio institucional, así que con otro dominio las pruebas de reglas no pueden simular personal.

Nota (superada por R2 de la cuarta revisión): en una actualización la clave solo se revalida cuando cambian `tipoDoc` o `docNorm`.

## Cuarta revisión del #28 (head 06fafaa)

Tres huecos obligatorios y tres recomendados, un commit por punto en la misma rama. Nada fusionado.

- **A. Clave atada para todo `tipoDoc`** (E4 y E2). `claveFichaCoherente` ya no tiene la rama `: true`: con `TEL-`/`MAIL-` la clave empieza con el prefijo; para cualquier otro `tipoDoc` debe ser `tipoDoc + docNorm`. Pruebas: `DUI-…` con `tipoDoc` `XX-` falla, con `DUI` sin guion falla, y `NIT-123` con `tipoDoc` `NIT-` y `docNorm` `123` pasa (lista abierta, pero siempre coherente). La hidratación de CC sigue pasando (`testCapturaCcAuditadaTodosLosRoles`; su clave sale de `identidadDeClave`, así que siempre es `tipoDoc + docNorm`).
- **B1. `auditFichaIdOk` en E2: baja.** Con `accion == 'eliminar'` ya no hay exención: exige `exists(ficha) && !existsAfter(ficha) && rev == _rev + 1`, como E4. Cualquier otra acción exige la ficha en el mismo lote con `_auditId` igual al id.
- **B2. `auditFichaIdOk` en E2: exención por id.** Se reconoce una entrada de ficha por `entryId.matches('^ciudadanos__.+')` o por `coleccion == 'ciudadanos'`; en ambos casos exige `coleccion == 'ciudadanos'`, `docId` string, `rev` int, id canónico y la atadura de B1. Una entrada con ese id y `coleccion` `gestiones` o sin `coleccion` ya no se crea.
- Pruebas en `testAuditLogFichaIdCanonico` (E2 y E4), con ficha sembrada en rev 1: crear `ciudadanos__DUI-X__2` con `eliminar` sin borrar la ficha falla; actualizar la ficha sola con ese `_auditId` falla; el mismo id con `coleccion` `gestiones` o sin `coleccion` falla; después el lote legítimo de la revisión 2 pasa; ROOT borrando la ficha más su entrada `eliminar` con `rev = _rev + 1` pasa; con `rev` equivocado falla. Comprobado: con la regla anterior de E2 la prueba falla, y también si solo se quita la exención por id.
- **R1.** `testCambioIdentidadFichaSinTicketFalla`: cambiar `docNorm` o `tipoDoc` sin ticket falla con VENTANILLA, AGENTE_CC y AGENTE_CC+SUPERVISOR, en clave `DUI-` y en `TEL-`.
- **R2.** En una actualización, si cambia `tipoDoc` o `docNorm` se exige `claveFichaCoherente` (solo cuando cambian; no se revalida si no cambian). Efecto: con ticket y rol tampoco se puede dejar la clave incoherente; corregir el número de documento de una ficha implica una ficha nueva (el cliente ya lo hace así: la clave sale de tipo + número). Sí se puede reparar con ticket una ficha heredada con `docNorm` vacío al valor que dicta su clave. Documentado en el runbook, sección 6.
- **R3.** El motivo de la hidratación dice «difieren» cuando discrepan los dos campos.

## Corrección urgente del workflow de reglas e índices

`.github/workflows/firebase-deploy-firestore.yml` (pasos «Dry-run Firestore» y «Deploy Firestore (DB siac)»): `ONLY` pasa de `firestore:rules` / `firestore:indexes` a `firestore:siac,firestore:rules` / `firestore:siac,firestore:indexes`. Motivo: con firebase-tools 13.29.1 y `firebase.json` declarando la base como lista, `firestore:rules` y `firestore:indexes` se leen como nombres de base; las reglas no se publicaban y aun así salía «Deploy complete» (ejecuciones #9, #10 y #11 no publicaron nada), y los índices fallaban con un TypeError mostrado como «unexpected error». No se usa `--only firestore` a secas, porque con el objetivo `indices` subiría la E4. El paso Deploy corre con `--debug` (log en `$RUNNER_TEMP`, con `pipefail`) y un paso nuevo, «Comprobar que Firebase publicó de verdad», falla si el log no contiene «released rules» (reglas-e2 y reglas-e4) o «deployed indexes» (indices). No se cambió la versión del CLI ni se ejecutó el workflow. Las ejecuciones #9, #10 y #11 deben repetirse con el workflow corregido. Aviso: el log `--debug` queda en la salida del job; no pegarlo fuera del repositorio sin revisarlo.

## Pendiente

- **Decisión del propietario:** E3/E4 (alcance por sede, `auditLog` estricto, historial). PROD sigue en E2; este corte no los publica.
- **Después del lunes:** F4 y F6, descritos en `docs/ventanilla/PLAN-POST-LUNES.md`, junto con el corte.

## Siguiente paso

Validar en local la rama de integración (`npm.cmd run dev`, checklist V1–V41) y recién entonces seguir `docs/ventanilla/RUNBOOK-LUNES.md`. Nada se fusiona ni se despliega sin esa confirmación.

## Decisiones cerradas

- (a) El alta diaria en ventanilla lleva `auditLog` sin ticket. El ticket es obligatorio solo en correcciones y ediciones posteriores.
- (b) `atusEspejo` anónimo guarda solo `registrado` y un nombre corto. El nombre completo vive en `ciudadanos`. El kiosco sigue. `VITE_ATUS_LOOKUP_ENABLED` queda en N.
