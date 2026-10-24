# Runbook del lunes — Ventanilla + ATUS

Nada de esto se ejecutó. Los PR están abiertos, ninguno fusionado, ningún despliegue hecho.
Cada PR parte del anterior. El legado de hojas sigue abierto y no se toca.

## 0. Resumen

1. **Un solo merge.** Se fusiona **un** PR de integración (`cursor/ventanilla-integracion-712d` → `main`), no siete. Un merge = un Hosting, y `CI SIAC` corre sobre todo el cambio junto.
2. **Las reglas van antes que Hosting.** Se publican desde la rama de integración, con el workflow manual, antes del merge. Si fallan, no se tocó nada más.
3. El Hosting **no** publica reglas ni índices ni GAS. Solo `firebase-deploy.yml` (push a `main`) publica Hosting. Reglas e índices salen únicamente por el workflow manual `firebase-deploy-firestore.yml`.
4. Orden: validar en local → reglas → índices → merge único → esperar Hosting → GAS → migrar espejo → importar padrón → sincronizar espejo.
5. Entre «reglas» y «Hosting» hay una ventana de unos minutos en que **guardar una ficha** da `permission-denied` en el cliente viejo. Turnos y gestiones no se afectan. Va fuera de horario.

## 1. Un solo momento: el PR de integración

La cadena #21 → #27 es lineal: la cabeza de #27 ya contiene los siete. Por eso la rama `cursor/ventanilla-integracion-712d` apunta al mismo commit que la cabeza de #27 y su PR va **directo a `main`**.

Ventajas frente a fusionar siete PR apilados:

- Un solo despliegue de Hosting (cada merge a `main` dispara uno; no hay siete estados intermedios en producción).
- `CI SIAC` (`.github/workflows/ci.yml`) y `guard-cost` solo corren en PR hacia `main`; los PR apilados #25 y #26 no los tenían. El de integración sí.
- No hay estado intermedio en que `main` tenga el cliente de F2 sin sus reglas o el importador sin su regla `importRuns`.

Cómo fusionarlo: **«Create a merge commit»** (no squash), para conservar un commit por fase. Después, cerrar #21 a #27 como reemplazados por el de integración (el contenido ya está en `main`).

Si se agrega algo a la cadena antes del lunes, la rama de integración se actualiza avanzándola al nuevo head de #27 (`git push origin cursor/ventanilla-f7-reporte-712d:cursor/ventanilla-integracion-712d`). No se le hacen commits propios.

Contenido y qué publica cada parte (todo se publica a mano salvo Hosting):

| PR | Rama | Qué trae | Reglas | Índices | GAS |
|:--:|------|----------|:------:|:-------:|:---:|
| #21 | `cursor/inventario-ventanilla-atus-712d` | Inventario, ajustes de `ciudadanos.ts`, `gestiones.ts`, `turnos.ts`, `codigoTurno.ts` | No | No | No |
| #22 | `cursor/ventanilla-f0-regresion-712d` | F0: pruebas puras, checklist V1–V41 en `docs/manuales/usuarios/05-STT-VENTANILLA.md` | No | No | No |
| #23 | `cursor/ventanilla-f1-flujo-712d` | F1: comprobante abierto, `onResuelto`, nombre partido, aviso del padrón, sin correo de respaldo, anti doble envío | No | No | No |
| #24 | `cursor/ventanilla-f3-id-gestion-712d` | F3-1: id determinista de gestión (sin documento en el id); lectura de id libre para ADMIN_SEDE | **Sí** (`gestiones`) | No | No |
| #25 | `cursor/ventanilla-f2-visitante-712d` | F2: país, ficha auditada (alta sin ticket, identidad con ticket), espejo con nombre corto, reglas de `ciudadanos` con `auditLog` obligatorio | **Sí** (`ciudadanos`, `atusEspejo`, `auditLog`) | No | **Sí** (`SyncEspejoAtus.js`, `MigrarEspejoAtus.js`, `Firestore.js`) |
| #26 | `cursor/ventanilla-f5-import-padron-712d` | F5: importador del padrón (clave validada, precondición, dryRun con `desde` y conteo completo), regla `importRuns` | **Sí** (`importRuns`) | No | **Sí** (`ImportPadronAtus.js`) |
| #27 | `cursor/ventanilla-f7-reporte-712d` | F7: pestaña «Atención al Usuario», menú GAS | No | **Sí** (`gestiones` por sede y fecha) | **Sí** (`Menu.js`) |

## 2. Por qué reglas antes que Hosting, y qué pasa en la ventana

- El cliente nuevo y las reglas nuevas son una pareja. Cliente nuevo con reglas viejas: **toda alta de ficha falla** (formato del espejo y del `auditLog` sin ticket). Cliente viejo con reglas nuevas: guardar una ficha también falla (el espejo viejo lleva `nombre`).
- No existe un orden sin ventana. El orden **reglas → Hosting** es el correcto porque: (a) si las reglas no se publican (aprobación del entorno, error del dry-run), se aborta sin haber tocado Hosting; (b) el Hosting del merge sale solo y enseguida, así la ventana dura lo que tarda el workflow (unos minutos); (c) con Hosting primero, la ventana la decide una persona que debe acordarse de lanzar las reglas.
- Lo que sí falla en la ventana: **guardar o completar una ficha** en Ventanilla. Lo que no se afecta: emitir turnos, llamar, registrar gestiones, Call Center.
- Hacerlo fuera de horario y con los pasos 7, 9 y 10 seguidos, sin pausas largas entre ellos.

**¿Se pueden lanzar las reglas desde la rama de integración antes del merge?** Sí: Actions → `Deploy SIAC — Firestore rules/indexes (manual)` → «Use workflow from» = `cursor/ventanilla-integracion-712d` → publica el `firestore.rules` de esa rama (el workflow hace `checkout` de la rama elegida). Dos condiciones a verificar **antes del lunes** (no se pueden comprobar desde el repositorio):

1. Que el entorno `production-firestore` (Settings → Environments) permita desplegar desde esa rama (su regla de ramas permitidas). Si solo permite `main`, ver la alternativa.
2. Que el workflow exista en la rama (existe: viene de `main`).

*Alternativa si el entorno solo acepta `main`:* hacer el merge y lanzar enseguida las reglas desde `main` (la ventana es la misma, solo cambia quién la dispara). Preparar el workflow abierto y con los campos llenos antes de fusionar.

## 3. Pasos del propietario

Cada paso nombra el archivo donde está la función o el workflow.

### A. Antes de fusionar (jueves o viernes)

1. **Validar en local.** `npm.cmd run dev` desde la rama de integración y recorrer V1–V41 de `docs/manuales/usuarios/05-STT-VENTANILLA.md`. La directriz del proyecto exige esta confirmación antes de cualquier push a `main` o despliegue.
2. **Pruebas.** `npm.cmd run test:unit`, `npm.cmd run lint`, `npm.cmd run build` y `npm.cmd run test:rules` (necesita Java y el emulador). Todo en verde. En el PR de integración verificar además `CI SIAC` y `guard-cost` en verde.
3. **Confirmar qué etapa de reglas rige hoy.** Ver `docs/seguridad/F0-SEG-despliegue.md`. Los cambios de F2, F3-1 y F5 están en `firestore.rules` (etapa E4). `firestore.rules.e2` **no** los lleva (decisión del propietario: no se retocó).
   - Si ya rige E4: seguir. El objetivo del workflow será `reglas-e4`.
   - Si rige E2: **parar.** Publicar `reglas-e4` exige completar E3-ROLES y `VITE_SIAC_ACCESO_GAS=true` en Hosting. Es una decisión aparte; sin ella F2 no sale con sus reglas.
4. **Entorno `production-firestore`:** comprobar que permite la rama de integración (sección 2). Anotar el resultado.
5. **Propiedades de Script del proyecto GAS SIAC** (no van al git). Ya deben existir `FIREBASE_SA_JSON`, `ATUS_SHEET_ID` y `ATUS_SHEET_TAB` si la pestaña no se llama `dba_DATOS_USUARIO`. Opcionales: `ATUS_IMPORT_MAX_FILAS` (200 por corrida), `ATUS_ESPEJO_MAX_WRITES` (500 por corrida del sync). `ATUS_IMPORT_TICKET` se crea en el paso 18. `ATUS_ESPEJO_MIGRA_CURSOR` lo crea la migración sola.
6. **Probar `-SoloVerificar` de GAS** (`scripts/deploy-gas.ps1`) sin subir nada.

### B. El momento del cambio (fuera de horario)

7. **Reglas.** Actions → `Deploy SIAC — Firestore rules/indexes (manual)` (`.github/workflows/firebase-deploy-firestore.yml`) → «Use workflow from» `cursor/ventanilla-integracion-712d` → objetivo `reglas-e4`. Marcar `bandera_acceso` solo si `VITE_SIAC_ACCESO_GAS=true` ya está publicada y verificada. El paso «Dry-run Firestore» corre solo antes de publicar. **Si falla, parar: Hosting no se ha tocado.**
8. **Índices.** Mismo workflow → objetivo `indices`. Publica `firestore.indexes.json` con `gestiones(sedeId, registradoEn)` de F7. Un índice nuevo tarda unos minutos; no bloquea el merge, pero sí la pestaña F7 hasta que figure activo en la consola de Firestore.
9. **Merge único.** Fusionar el PR de integración con «Create a merge commit». Lo hace el propietario; nadie más.
10. **Esperar el Hosting.** Actions → `Deploy SIAC — Firebase Hosting` (`.github/workflows/firebase-deploy.yml`), ejecución del merge, en verde. Aquí termina la ventana.
11. **Probar guardar una ficha** con un documento ficticio desde Ventanilla: alta nueva, y luego asignar un servicio a la misma ficha (no debe pedir ticket ni reescribir la ficha). Si da `permission-denied`, ver `docs/seguridad/F0-SEG-despliegue.md` (reversa a `reglas-e2`).

### C. GAS (después del Hosting)

12. **Publicar GAS.** `scripts/deploy-gas.ps1` desde la copia principal, con `-Ref origin/main` y el `deploymentId` existente. Nunca `clasp deploy` sin `--deploymentId`. Sube `gas/siac/Firestore.js` (`siacFsBatchSetEstricto`), `gas/atus/SyncEspejoAtus.js`, `gas/atus/MigrarEspejoAtus.js`, `gas/atus/ImportPadronAtus.js` y `gas/siac/Menu.js`.
13. **Recargar la hoja SIAC.** El menú trae «Migrar espejo ATUS (simulación/aplicar)» y «Importar padrón ATUS → …» (simulación, contar toda la hoja, aplicar).
14. **Migrar el espejo existente (cierra la lectura anónima del nombre completo).** `atusEspejo` se lee sin sesión (`allow get: if true`), así que **mientras haya documentos viejos con `nombre`, el nombre completo sigue expuesto**. Menú «Migrar espejo ATUS (simulación)» → `migrarEspejoAtusDryRun` (`gas/atus/MigrarEspejoAtus.js`): cuenta cuántos documentos hay que reescribir, sin escribir. Luego «Migrar espejo ATUS (aplicar)» → `migrarEspejoAtusAplicar`. Repetir hasta que el resultado diga `terminado: true`. Recorre **todos** los documentos (no solo las filas de la hoja ni el tope de 500 del sync) y deja `{ keyAtus, registrado, nombreCorto, actualizadoEn, fuente }`. Con `fallidos` mayor que cero el cursor no avanza: revisar y repetir. `conflictos` son documentos que otro proceso ya reescribió; no es un problema. El resultado y el log solo llevan conteos.
15. **Contar el padrón completo.** Menú «Importar padrón ATUS → contar toda la hoja» → `importarPadronAtusContar` (`gas/atus/ImportPadronAtus.js`). Recorre **toda** la hoja sin leer ni escribir Firestore y reporta `creados` (los que se importarían), `omitidos`, `clavesInvalidas` (con `filasInvalidas`), `duplicados` (con `filasDuplicadas`). Una clave repetida en cualquier parte de la hoja se omite entera. Corregir en la hoja las filas listadas si se quiere importarlas; no es obligatorio.
16. **Simular por ventanas.** Menú «Importar padrón ATUS → ciudadanos (simulación)» → `importarPadronAtusDryRun` mira las próximas `ATUS_IMPORT_MAX_FILAS` filas desde el cursor y **no mueve el cursor**. Para mirar las siguientes ventanas, desde el editor: `importarPadronAtus({ desde: <cursorHasta anterior> })`. Deja un documento `importRuns` solo con conteos.
17. **Revisar.** `errores` debe ser 0. Los conflictos (fichas que ya existían) no se pisan.
18. **Aplicar.** Crear la propiedad `ATUS_IMPORT_TICKET` con un ticket real `SIAC-AAAA-MM-NNNN`. Menú «Importar padrón ATUS → ciudadanos (aplicar)» → `importarPadronAtusAplicar` (`gas/atus/ImportPadronAtus.js`). Cada alta lleva precondición «no existe» y se revisa el estado de cada escritura; si una ficha aparece entre la lectura y la escritura se cuenta como conflicto y no se pisa. Repetir hasta que `terminado` sea true (cursor `ATUS_IMPORT_CURSOR`; avanza solo sin errores). No escribe la hoja.
19. **Sincronizar el espejo.** Menú «Sincronizar espejo ATUS → Firestore» → `sincronizarEspejoAtus` (`gas/atus/SyncEspejoAtus.js`). Escribe las filas nuevas o cambiadas con el formato nuevo. Si el resultado trae `capped: true`, repetir hasta que `upserted` sea 0.
20. **Trigger diario.** Si el de las 03:00 no existe, menú «Instalar trigger espejo ATUS (03:00)» → `instalarTriggerEspejoAtus` (`gas/atus/SyncEspejoAtus.js`). Si ya existe, no repetir.

### D. Verificación

21. **Pestaña nueva.** Supervisión → Toma Turno → elegir sede → «Atención al Usuario» → Consultar. Con un rol de sede solo ve su sede. El CSV no trae nombres, documentos ni teléfonos de visitantes (solo correos de agentes, como los reportes del Call Center).
22. **Kiosco.** Consultar un documento ficticio registrado: dice que está registrado y muestra solo el nombre corto. `VITE_ATUS_LOOKUP_ENABLED` se queda en `N`.
23. **Espejo cerrado.** En la consola de Firestore, abrir un documento de `atusEspejo`: no debe tener el campo `nombre`.
24. **Convivencia.** El legado sigue abierto. SIAC no escribe la hoja. Volver al legado es inmediato.

## 4. Reversa

| Qué | Cómo |
|-----|------|
| Hosting | Re-ejecutar el workflow de Hosting sobre el commit anterior de `main`, o revertir el merge. |
| Reglas | Workflow de reglas, objetivo `reglas-e2` (ver `docs/seguridad/F0-SEG-despliegue.md` antes). Cuidado: con E2 los campos nuevos de F2 no están protegidos. |
| Índices | No hace falta. Un índice sobrante no estorba. |
| GAS | `scripts/deploy-gas.ps1` con `-Ref` apuntando al commit anterior. |
| Padrón importado | Las fichas importadas llevan `origen: ATUS_LEGACY` y cada una deja su copia en `ciudadanosLegacy`. Este cambio no borra nada. |
| Espejo | Correr el espejo del commit anterior reescribe el nombre completo. No se recomienda: reabre la lectura anónima del nombre. La migración no guarda copia del `nombre` viejo; la hoja ATUS sigue intacta. |

## 5. Lo que no entra el lunes

- **F4** edición de gestiones y **F6** propuestas de catálogo: `docs/ventanilla/PLAN-POST-LUNES.md`.
- Importación histórica de gestiones (id `ATUS_` + ROWID): después del lunes.
- Corte del legado a solo lectura: T+3 días después del acta de pruebas.
- Cerrar el `doGet` del Web App legado: fuera de este repositorio.

## 6. Riesgos conocidos que quedan abiertos

- La captura del Call Center escribe `ciudadanos` directo, **sin** `auditLog` (igual que en `main`). Solo la ruta de ventanilla (`canOperar`) queda auditada.
- `firestore.rules.e2` no lleva los cambios de F2, F3-1 ni F5. La reversa a E2 pierde esas protecciones.
- `atusTelIndex` guarda `candidatos` con nombre; solo lo lee personal (`isStaff`), no es anónimo. No se tocó.
- Los PR apilados no tuvieron `CI SIAC`; el de integración sí. No fusionar hasta que esté verde.
