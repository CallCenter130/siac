# Runbook del lunes — Ventanilla + ATUS

Nada de esto se ejecutó. Los PR están abiertos, ninguno fusionado, ningún despliegue hecho.
Cada PR parte del anterior. El legado de hojas sigue abierto y no se toca.

## 1. Cadena de PR y qué publica cada merge

Merge a `main` hace **una sola cosa sola**: el workflow `Deploy SIAC — Firebase Hosting` (`.github/workflows/firebase-deploy.yml`, push a `main`). Reglas, índices y GAS **no** salen con el merge. Se publican a mano (pasos de la sección 3).

| Orden | PR | Rama | Base | Qué trae | Hosting al fusionar | Reglas | Índices | GAS |
|:-----:|:--:|------|------|----------|:-------------------:|:------:|:-------:|:---:|
| 1 | #21 | `cursor/inventario-ventanilla-atus-712d` | `main` | Inventario, ajustes de `ciudadanos.ts`, `gestiones.ts`, `turnos.ts`, `codigoTurno.ts` | Sí | No | No | No |
| 2 | #22 | `cursor/ventanilla-f0-regresion-712d` | #21 | F0: pruebas puras y checklist V1–V41 en `docs/manuales/usuarios/05-STT-VENTANILLA.md` | Sí (solo manual) | No | No | No |
| 3 | #23 | `cursor/ventanilla-f1-flujo-712d` | #22 | F1: comprobante abierto, `onResuelto`, nombre partido, aviso del padrón, sin correo de respaldo, anti doble envío | Sí | No | No | No |
| 4 | #24 | `cursor/ventanilla-f3-id-gestion-712d` | #23 | F3-1: id determinista de gestión | Sí | No | No | No |
| 5 | #25 | `cursor/ventanilla-f2-visitante-712d` | #24 | F2: país, lote con `auditLog`, `canModificarFichaAtus`, espejo con nombre corto | Sí | **Sí** (`firestore.rules`) | No | **Sí** (`SyncEspejoAtus.js`) |
| 6 | #26 | `cursor/ventanilla-f5-import-padron-712d` | #25 | F5: importador del padrón, regla `importRuns` | Sí (sin cambio visible) | **Sí** (`importRuns`) | No | **Sí** (`ImportPadronAtus.js`) |
| 7 | #27 | `cursor/ventanilla-f7-reporte-712d` | #26 | F7: pestaña «Atención al Usuario», menú GAS de importación, placeholder de ticket sin dígitos | Sí | No | **Sí** (`gestiones` por sede y fecha) | **Sí** (`Menu.js`, `ImportPadronAtus.js`) |

Cómo fusionar una cadena: fusionar #21 a `main`. GitHub reapunta #22 a `main` si la rama base se borra al fusionar; si no, cambiar la base de #22 a `main` a mano. Repetir hasta #27. Esperar el verde de `CI SIAC` en cada uno antes de pasar al siguiente (ese workflow corre solo en PR hacia `main`, así que los PR todavía apilados no lo tienen).

Cada merge dispara un Hosting. El grupo de concurrencia cancela el anterior si aún corre. Lo que cuenta es el Hosting del merge de #27.

## 2. Orden que importa

1. Hosting con F2 y reglas con F2 van **juntos**. El cliente nuevo escribe el espejo y el `auditLog` con el formato nuevo. Las reglas viejas lo rechazan. Las reglas nuevas rechazan el formato del cliente viejo. En medio, **guardar una ficha** falla. Emitir turnos y registrar gestiones no se afecta. Por eso la ventana va fuera de horario y las reglas salen enseguida después del Hosting.
2. El índice de F7 va **antes** de que alguien abra la pestaña. Sin índice, el panel dice que falta publicarlo.
3. Primero se importa el padrón (`importarPadronAtus`) y después se sincroniza el espejo. El espejo nuevo ya no trae nombre completo. Si ese paso va antes, una persona que existe solo en el legado aparece con nombre corto y el agente tendrá que teclear el nombre. No se pierde nada (la hoja sigue intacta), pero estorba.
4. GAS se publica una sola vez, después de fusionar #27. Trae todo lo de #25, #26 y #27.

## 3. Pasos del propietario

Cada paso nombra el archivo donde está la función o el workflow.

### Antes de fusionar

1. **Validar en local.** `npm.cmd run dev` desde la rama de #27 y recorrer V1–V41 de `docs/manuales/usuarios/05-STT-VENTANILLA.md`. La directriz del proyecto exige esta confirmación antes de cualquier push a `main` o despliegue.
2. **Pruebas.** `npm.cmd run test:unit`, `npm.cmd run lint`, `npm.cmd run build` y `npm.cmd run test:rules` (necesita Java y el emulador). Todo en verde en la rama de #27.
3. **Confirmar qué etapa de reglas rige hoy.** Ver `docs/seguridad/F0-SEG-despliegue.md`. Los cambios de F2 y F5 están en `firestore.rules` (etapa E4). `firestore.rules.e2` no los lleva.
   - Si ya rige E4: seguir. El objetivo del workflow será `reglas-e4`.
   - Si rige E2: **parar.** Publicar `reglas-e4` exige completar E3-ROLES y `VITE_SIAC_ACCESO_GAS=true` en Hosting. Eso es una decisión aparte. Sin ella, F2 no puede salir a producción con sus reglas.
4. **Propiedades de Script del proyecto GAS SIAC** (no van al git). Ya deben existir `FIREBASE_SA_JSON`, `ATUS_SHEET_ID` y `ATUS_SHEET_TAB` si la pestaña no se llama `dba_DATOS_USUARIO`. Opcionales: `ATUS_IMPORT_MAX_FILAS` (200 por corrida), `ATUS_ESPEJO_MAX_WRITES` (500 por corrida). `ATUS_IMPORT_TICKET` se crea en el paso 14.

### Fusión y publicación (fuera de horario)

5. **Fusionar #21 → #27 en orden**, con CI verde en cada uno (sección 1).
6. **Esperar el Hosting del último merge.** Pestaña Actions, workflow `Deploy SIAC — Firebase Hosting`, ejecución del merge de #27, en verde.
7. **Publicar reglas.** Actions → `Deploy SIAC — Firestore rules/indexes (manual)` (`.github/workflows/firebase-deploy-firestore.yml`) → objetivo `reglas-e4`. Marcar `bandera_acceso` solo si `VITE_SIAC_ACCESO_GAS=true` ya está publicada y verificada. Este paso publica `firestore.rules` con los cambios de F2 (`ciudadanos`, `atusEspejo`, `auditLog`) y F5 (`importRuns`).
8. **Publicar índices.** Mismo workflow → objetivo `indices`. Publica `firestore.indexes.json`, incluido `gestiones(sedeId, registradoEn)` de F7. Un índice nuevo tarda unos minutos en construirse. Esperar a que figure como activo en la consola de Firestore antes del paso 17.
9. **Probar guardar una ficha** con datos de prueba (documento ficticio) desde Ventanilla. Si da `permission-denied`, ver `docs/seguridad/F0-SEG-despliegue.md` (rollback a `reglas-e2`).

### GAS

10. **Publicar GAS.** `scripts/deploy-gas.ps1` desde la copia principal, con `-Ref origin/main` y el `deploymentId` existente. Nunca `clasp deploy` sin `--deploymentId`. Primero `-SoloVerificar`. Sube `gas/atus/SyncEspejoAtus.js`, `gas/atus/ImportPadronAtus.js` y `gas/siac/Menu.js`.
11. **Recargar la hoja SIAC.** Aparecen en el menú SIAC las entradas «Importar padrón ATUS → ciudadanos (simulación)» y «(aplicar)».
12. **Simulación del padrón.** Menú «Importar padrón ATUS → ciudadanos (simulación)» → función `importarPadronAtusDryRun` (`gas/atus/ImportPadronAtus.js`). No escribe nada en `ciudadanos`. Deja un documento en `importRuns` solo con conteos. La simulación mira solo las próximas `ATUS_IMPORT_MAX_FILAS` filas desde el cursor. Para revisar más, subir esa propiedad antes.
13. **Revisar el resultado.** `creados`, `omitidos`, `conflictos`, `duplicados` (con `filasDuplicadas`) y `errores`. Con `errores` mayor que cero, o duplicados que no se entiendan, no aplicar.
14. **Aplicar.** Crear la propiedad `ATUS_IMPORT_TICKET` con un ticket real `SIAC-AAAA-MM-NNNN`. Menú «Importar padrón ATUS → ciudadanos (aplicar)» → función `importarPadronAtusAplicar` (`gas/atus/ImportPadronAtus.js`). Aplicar sin ticket válido se niega. Repetir hasta que `cursorDesde` y `cursorHasta` queden iguales (cursor `ATUS_IMPORT_CURSOR`, avanza solo si no hubo errores). No escribe la hoja. No pisa fichas que ya existen.
15. **Sincronizar el espejo.** Menú «Sincronizar espejo ATUS → Firestore» → función `sincronizarEspejoAtus` (`gas/atus/SyncEspejoAtus.js`). Reemplaza cada documento de `atusEspejo` por `{ keyAtus, registrado, nombreCorto, actualizadoEn, fuente }`; el nombre completo, el tipo y el número dejan de estar en la lectura anónima. Si el resultado trae `capped: true`, repetir hasta que `upserted` sea 0.
16. **Trigger diario.** Si el trigger de las 03:00 no existe, menú «Instalar trigger espejo ATUS (03:00)» → función `instalarTriggerEspejoAtus` (`gas/atus/SyncEspejoAtus.js`). Si ya existe, no repetir.

### Verificación

17. **Pestaña nueva.** Supervisión → Toma Turno → elegir sede → «Atención al Usuario» → Consultar. Con un rol de sede solo ve su sede. Descargar el CSV y confirmar que no trae nombres, documentos ni teléfonos de visitantes (solo aparecen los correos de los agentes, igual que en los reportes del Call Center).
18. **Kiosco.** Consultar un documento ficticio registrado. Debe decir que está registrado y mostrar solo el nombre corto. `VITE_ATUS_LOOKUP_ENABLED` se queda en `N`.
19. **Convivencia.** El legado sigue abierto. SIAC no escribe la hoja. Volver al legado es inmediato.

## 4. Reversa

| Qué | Cómo |
|-----|------|
| Hosting | Re-ejecutar el workflow de Hosting sobre el commit anterior de `main`, o revertir el merge. |
| Reglas | Workflow de reglas, objetivo `reglas-e2` (ver `docs/seguridad/F0-SEG-despliegue.md` antes). Cuidado: con E2 los campos nuevos de F2 no están protegidos. |
| Índices | No hace falta. Un índice sobrante no estorba. |
| GAS | `scripts/deploy-gas.ps1` con `-Ref` apuntando al commit anterior. |
| Padrón importado | Las fichas importadas llevan `origen: ATUS_LEGACY` y cada una deja su copia en `ciudadanosLegacy`. Este cambio no borra nada. |
| Espejo | Correr el espejo del commit anterior reescribe el nombre completo. No se recomienda: reabre la lectura anónima del nombre. |

## 5. Lo que no entra el lunes

- **F4** edición de gestiones y **F6** propuestas de catálogo: `docs/ventanilla/PLAN-POST-LUNES.md`.
- Importación histórica de gestiones (id `ATUS_` + ROWID): después del lunes.
- Corte del legado a solo lectura: T+3 días después del acta de pruebas.
- Cerrar el `doGet` del Web App legado: fuera de este repositorio.
