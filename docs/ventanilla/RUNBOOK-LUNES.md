# Runbook del lunes — Ventanilla + ATUS

Nada de esto se ejecutó. Los PR están abiertos, ninguno fusionado, ningún despliegue hecho.
Cada PR parte del anterior. El legado de hojas sigue abierto y no se toca.

## 0. Resumen

1. **Un solo merge.** Se fusiona **un** PR de integración (`cursor/ventanilla-integracion-712d` → `main`), no siete. Un merge = un Hosting, y `CI SIAC` corre sobre todo el cambio junto.
2. **Las reglas van antes que Hosting, y son las de E2 (`reglas-e2`).** PROD está hoy en E2 (se publicó `reglas-e2` el 23-oct); E3/E4 los decide el propietario después y **no** forman parte de este corte. Se publican desde la rama de integración, con el workflow manual, antes del merge. Si fallan, no se tocó nada más.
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

Desde la revisión del #28 la rama de integración lleva commits propios (captura CC auditada, reglas E2, CI de reglas, runbook) que **no** están en las ramas de #21–#27. Por eso se fusiona la de integración y los apilados solo se cierran; no se debe fusionar ninguno de ellos.

Contenido y qué publica cada parte (todo se publica a mano salvo Hosting):

| PR | Rama | Qué trae | Reglas | Índices | GAS |
|:--:|------|----------|:------:|:-------:|:---:|
| #21 | `cursor/inventario-ventanilla-atus-712d` | Inventario, ajustes de `ciudadanos.ts`, `gestiones.ts`, `turnos.ts`, `codigoTurno.ts` | No | No | No |
| #22 | `cursor/ventanilla-f0-regresion-712d` | F0: pruebas puras, checklist V1–V41 en `docs/manuales/usuarios/05-STT-VENTANILLA.md` | No | No | No |
| #23 | `cursor/ventanilla-f1-flujo-712d` | F1: comprobante abierto, `onResuelto`, nombre partido, aviso del padrón, sin correo de respaldo, anti doble envío | No | No | No |
| #24 | `cursor/ventanilla-f3-id-gestion-712d` | F3-1: id determinista de gestión (sin documento en el id); lectura de id libre para ADMIN_SEDE | **Solo E4** (`gestiones`; en E2 `gestiones` ya se lee con `isStaff` y no hace falta regla) | No | No |
| #25 | `cursor/ventanilla-f2-visitante-712d` | F2: país, ficha auditada (alta sin ticket, identidad con ticket), espejo con nombre corto, reglas de `ciudadanos` con `auditLog` obligatorio para **todos** los roles, incluida la captura del Call Center | **Sí, en E2 y E4** (`ciudadanos`, `atusEspejo`) | No | **Sí** (`SyncEspejoAtus.js`, `MigrarEspejoAtus.js`, `Firestore.js`) |
| #26 | `cursor/ventanilla-f5-import-padron-712d` | F5: importador del padrón (clave validada, precondición, dryRun con `desde` y conteo completo), regla `importRuns` | **Sí, en E2 y E4** (`importRuns`) | No | **Sí** (`ImportPadronAtus.js`) |
| #27 | `cursor/ventanilla-f7-reporte-712d` | F7: pestaña «Atención al Usuario», menú GAS | No | **Sí** (`gestiones` por sede y fecha) | **Sí** (`Menu.js`) |

## 2. Por qué reglas antes que Hosting, y qué pasa en la ventana

- El cliente nuevo y las reglas nuevas son una pareja. Cliente nuevo con reglas viejas: **toda alta de ficha falla** (formato del espejo y del `auditLog` sin ticket). Cliente viejo con reglas nuevas: guardar una ficha también falla (el espejo viejo lleva `nombre`).
- No existe un orden sin ventana. El orden **reglas → Hosting** es el correcto porque: (a) si las reglas no se publican (aprobación del entorno, error del dry-run), se aborta sin haber tocado Hosting; (b) el Hosting del merge sale solo y enseguida, así la ventana dura lo que tarda el workflow (unos minutos); (c) con Hosting primero, la ventana la decide una persona que debe acordarse de lanzar las reglas.
- Lo que sí falla en la ventana: **guardar o completar una ficha** en Ventanilla. Lo que no se afecta: emitir turnos, llamar, registrar gestiones, Call Center.
- Hacerlo fuera de horario y con los pasos 7, 9 y 10 seguidos, sin pausas largas entre ellos.

**¿Se pueden lanzar las reglas desde la rama de integración antes del merge?** Sí: Actions → `Deploy SIAC — Firestore rules/indexes (manual)` → «Use workflow from» = `cursor/ventanilla-integracion-712d` con el objetivo `reglas-e2` → publica `firestore.rules.e2` de esa rama, no `firestore.rules` (el workflow hace `checkout` de la rama elegida y copia `firestore.rules.e2` sobre `firestore.rules` en el runner; el `firestore.rules` del repositorio es E4 y este corte no lo publica). Dos condiciones a verificar **antes del lunes** (no se pueden comprobar desde el repositorio):

1. Que el entorno `production-firestore` (Settings → Environments) permita desplegar desde esa rama (su regla de ramas permitidas). Si solo permite `main`, ver la alternativa.
2. Que el workflow exista en la rama (existe: viene de `main`).

*Alternativa si el entorno solo acepta `main`:* hacer el merge y lanzar enseguida las reglas desde `main` (la ventana es la misma, solo cambia quién la dispara). Preparar el workflow abierto y con los campos llenos antes de fusionar.

## 3. Pasos del propietario

Cada paso nombra el archivo donde está la función o el workflow.

### A. Antes de fusionar (jueves o viernes)

1. **Validar en local.** `npm.cmd run dev` desde la rama de integración y recorrer V1–V41 de `docs/manuales/usuarios/05-STT-VENTANILLA.md`. La directriz del proyecto exige esta confirmación antes de cualquier push a `main` o despliegue.
2. **Pruebas.** `npm.cmd run test:unit`, `npm.cmd run lint`, `npm.cmd run build` y `npm.cmd run test:rules` (necesita Java y el emulador). Todo en verde. En el PR de integración verificar además `CI SIAC` y `guard-cost` en verde.
3. **Etapa de reglas.** PROD está en **E2** (`reglas-e2` publicado el 23-oct). Este corte publica de nuevo `reglas-e2`, ahora con los bloques de Ventanilla + ATUS (`ciudadanos`, `atusEspejo`, `importRuns`) que `firestore.rules.e2` ya lleva, idénticos a los de E4 (lo comprueba `tests/ventanilla.reglasE2.test.mjs`). **No** se publica `reglas-e4` ni se toca `VITE_SIAC_ACCESO_GAS`: E3/E4 los decide el propietario después. Ver `docs/seguridad/F0-SEG-despliegue.md`. Lo propio de E4 (alcance de ADMIN_SEDE por sede, auditLog estricto, historial) no entra en este corte.
4. **Entorno `production-firestore`:** comprobar que permite la rama de integración (sección 2). Anotar el resultado.
5. **Propiedades de Script del proyecto GAS SIAC** (no van al git). Ya deben existir `FIREBASE_SA_JSON`, `ATUS_SHEET_ID` y `ATUS_SHEET_TAB` si la pestaña no se llama `dba_DATOS_USUARIO`. Opcionales: `ATUS_IMPORT_MAX_FILAS` (200 por corrida), `ATUS_ESPEJO_MAX_WRITES` (500 por corrida del sync). `ATUS_IMPORT_TICKET` se crea en el paso 18. `ATUS_ESPEJO_MIGRA_CURSOR` lo crea la migración sola.
6. **Probar `-SoloVerificar` de GAS** (`scripts/deploy-gas.ps1`) sin subir nada.
6b. **Dejar el punto de retorno** (sección 4): crear la etiqueta `pre-ventanilla` sobre el `main` actual y subirla. Sin ella la reversa depende de revertir el merge.
6c. **Variables del front para el Hosting.** Revisar que los secretos de GitHub que lee `firebase-deploy.yml` tengan `VITE_ATUS_ESPEJO_ENABLED=S` y `VITE_ATUS_LOOKUP_ENABLED=N` (el kiosco lee el espejo, pero no muestra el nombre completo). Un valor distinto cambia el comportamiento del kiosco al publicar.

### B. El momento del cambio (fuera de horario)

7. **Reglas.** Actions → `Deploy SIAC — Firestore rules/indexes (manual)` (`.github/workflows/firebase-deploy-firestore.yml`) → «Use workflow from» `cursor/ventanilla-integracion-712d` → objetivo **`reglas-e2`**. No marcar `bandera_acceso` (solo aplica a `reglas-e4`). El workflow copia `firestore.rules.e2` sobre `firestore.rules` en el runner y el paso «Dry-run Firestore» corre solo antes de publicar. **Si falla, parar: Hosting no se ha tocado.** Los pasos del workflow usan `--only firestore:siac,firestore:reglas|indexes` (con firebase-tools 13.29.1 y la base declarada como lista en `firebase.json`, `firestore:rules` a secas se lee como nombre de base y no publica nada aunque diga «Deploy complete»; las ejecuciones #9, #10 y #11 no publicaron). El deploy corre con `--debug` y el paso «Comprobar que Firebase publicó de verdad» falla si el log no trae «released rules» (reglas) o «deployed indexes» (índices): **no dar por publicado un deploy sin ese paso en verde**, y confirmar la versión publicada en la consola de Firestore (DB `siac`, Reglas).
8. **Índices.** Mismo workflow → objetivo `indices`. Mismo control del log («deployed indexes»). Publica `firestore.indexes.json` con `gestiones(sedeId, registradoEn)` de F7. Un índice nuevo tarda unos minutos; no bloquea el merge, pero sí la pestaña F7 hasta que figure activo en la consola de Firestore.
9. **Merge único.** Fusionar el PR de integración con «Create a merge commit». Lo hace el propietario; nadie más.
10. **Esperar el Hosting.** Actions → `Deploy SIAC — Firebase Hosting` (`.github/workflows/firebase-deploy.yml`), ejecución del merge, en verde. Aquí termina la ventana.
11. **Probar Ventanilla y la captura del Call Center** con documentos y teléfonos ficticios:
    1. *Ventanilla:* alta nueva de ficha, y luego asignar un servicio a la misma ficha (no debe pedir ticket ni reescribir la ficha).
    2. *Captura CC con un usuario ADMIN:* alta por **teléfono** (clave `TEL-`) con nombre, y alta **anónima** (Anónimo = Sí). Es el caso que rompía la rama antigua de las reglas.
    3. *Captura CC con un usuario de varios roles* (por ejemplo AGENTE_CC + SUPERVISOR, y AGENTE_CC + VENTANILLA): alta `TEL-`, alta anónima y **agregar teléfono** a una ficha ya guardada (hidratación del candidato).
    4. *Captura CC con un AGENTE_CC solo*: lo mismo, y confirmar que una ficha vieja (por ejemplo con apellido de una inicial) acepta que se le agregue un teléfono.
    5. En la consola de Firestore, `auditLog` debe tener una entrada por cada escritura anterior (`ciudadanos__<clave>__<rev>`).
    Si algo da `permission-denied`, parar y ver la sección 4 (reversa en pareja).

### C. GAS (después del Hosting)

12. **Publicar GAS.** **Avisar a SICAP antes de publicar el GAS de SIAC en PROD.** `scripts/deploy-gas.ps1` desde la copia principal, con `-Ref origin/main` y el `deploymentId` existente. Nunca `clasp deploy` sin `--deploymentId`. Sube `gas/siac/Firestore.js` (`siacFsBatchSetEstricto`), `gas/atus/SyncEspejoAtus.js`, `gas/atus/MigrarEspejoAtus.js`, `gas/atus/ImportPadronAtus.js` y `gas/siac/Menu.js`.
13. **Recargar la hoja SIAC.** El menú trae «Migrar espejo ATUS (simulación/aplicar)» y «Importar padrón ATUS → …» (simulación, contar toda la hoja, aplicar).
14. **Migrar el espejo existente (cierra la lectura anónima del nombre completo).** Recomendado: hacerlo en la misma sesión que el Hosting (pasos 10 a 14 seguidos), porque mientras queden documentos viejos con `nombre` el kiosco anónimo sigue pudiendo leerlo. `atusEspejo` se lee sin sesión (`allow get: if true`), así que **mientras haya documentos viejos con `nombre`, el nombre completo sigue expuesto**. Menú «Migrar espejo ATUS (simulación)» → `migrarEspejoAtusDryRun` (`gas/atus/MigrarEspejoAtus.js`): cuenta cuántos documentos hay que reescribir, sin escribir. Luego «Migrar espejo ATUS (aplicar)» → `migrarEspejoAtusAplicar`. Repetir hasta que el resultado diga `terminado: true`. Recorre **todos** los documentos (no solo las filas de la hoja ni el tope de 500 del sync) y deja `{ keyAtus, registrado, nombreCorto, actualizadoEn, fuente }`. Con `fallidos` mayor que cero el cursor no avanza: revisar y repetir. `conflictos` son documentos que otro proceso ya reescribió; no es un problema. El resultado y el log solo llevan conteos.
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

**Reglas y Hosting van en pareja.** El cliente nuevo y las reglas nuevas se necesitan mutuamente (sección 2). Si se revierte solo una mitad, **guardar una ficha falla** (cliente viejo con reglas nuevas: el espejo viejo lleva `nombre` y la ficha vieja no trae `_rev`/`auditLog`; cliente nuevo con reglas viejas: el espejo nuevo y el `auditLog` sin ticket no pasan). Hay que revertir las dos, una tras otra, fuera de horario.

**Antes del merge (paso 9), dejar un punto de retorno:** el propietario crea una etiqueta (o rama) sobre el `main` actual, por ejemplo `pre-ventanilla`, en GitHub (Releases → nueva etiqueta, o `git tag pre-ventanilla origin/main` y `git push origin pre-ventanilla`). Sirve para lanzar los dos workflows sobre el estado anterior sin depender del merge.

Cómo revertir los dos:

1. **Reglas.** Actions → `Deploy SIAC — Firestore rules/indexes (manual)` → «Use workflow from» = la etiqueta `pre-ventanilla` → objetivo `reglas-e2`. Publica el `firestore.rules.e2` anterior al corte.
2. **Hosting.** Actions → `Deploy SIAC — Firebase Hosting` (`firebase-deploy.yml` acepta ejecución manual) → «Use workflow from» = `pre-ventanilla`. Publica el front anterior.
3. Hacer 1 y 2 seguidos. En medio, guardar fichas falla unos minutos, igual que en la ventana del corte.
4. **Dejar `main` coherente:** abrir un PR que revierta el merge de integración (botón «Revert» del PR). Mientras no se fusione, **cualquier push a `main` volvería a publicar el Hosting nuevo** y dejaría el par roto otra vez. No fusionar nada más a `main` hasta entonces.

| Qué | Cómo |
|-----|------|
| Índices | No hace falta. Un índice sobrante no estorba. |
| GAS | `scripts/deploy-gas.ps1` con `-Ref` apuntando al commit anterior (o a la etiqueta). Las propiedades `ATUS_ESPEJO_MIGRA_CURSOR` y `ATUS_IMPORT_CURSOR` pueden quedarse. |
| Padrón importado | Las fichas importadas llevan `origen: ATUS_LEGACY` y cada una deja su copia en `ciudadanosLegacy`. Este cambio no borra nada. |
| Espejo | La migración **no** guarda copia del `nombre` viejo y no se deshace. Correr el espejo anterior reescribiría el nombre completo y reabriría la lectura anónima: no se recomienda. La hoja ATUS sigue intacta y el sync nuevo puede regenerar el espejo en cualquier momento. |
| Cuenta de pareja | La captura CC auditada deja entradas en `auditLog`; no se borran al revertir. |

## 5. Lo que no entra el lunes

- **F4** edición de gestiones y **F6** propuestas de catálogo: `docs/ventanilla/PLAN-POST-LUNES.md`.
- Importación histórica de gestiones (id `ATUS_` + ROWID): después del lunes.
- Corte del legado a solo lectura: T+3 días después del acta de pruebas.
- Cerrar el `doGet` del Web App legado: fuera de este repositorio.

## 6. Riesgos conocidos que quedan abiertos

- **Call Center:** la captura CC (alta `TEL-`/`MAIL-`, anónima, agregar teléfono, hidratación) ya escribe `ciudadanos` con su `auditLog` en el mismo lote, igual que Ventanilla (`escribirFichaCc` en `src/modules/callcenter/api/ciudadanosCc.ts`). Una sola regla vale para todos los roles; la rama «solo CC sin auditoría» **se eliminó** (era la que dejaba sin permiso a ROOT, ADMIN, ADMIN_SEDE y a quienes tienen un rol CC más SUPERVISOR o VENTANILLA). Queda una diferencia deliberada: en claves seudo-documentales (`TEL-`, `MAIL-`) el nombre se puede corregir sin ticket, con auditoría; en fichas por documento el cambio de identidad sigue exigiendo ticket y rol SUPERVISOR/ADMIN.
- **Clave de la ficha:** al crear, la clave debe ser `tipoDoc + docNorm` (en `TEL-`/`MAIL-`, empezar con el prefijo). En una actualización, si cambia `tipoDoc` o `docNorm` la clave también debe seguir siendo coherente: corregir el número de documento de una ficha implica crear una ficha nueva; no se edita en sitio.
- **Validación:** en una actualización solo se validan los campos que cambian. Una ficha vieja o importada con valores que hoy no pasarían se puede seguir completando (por ejemplo agregar un teléfono); si se toca ese campo, ahí sí se valida.
- **E2 es más laxo que E4 por diseño:** el `auditLog` de E2 solo exige personal autenticado y el correo del autor (no valida el contenido; solo las entradas de fichas, `coleccion == 'ciudadanos'`, llevan id canónico y van atadas a su ficha), y E2 no acota a ADMIN_SEDE por sede. Los bloques de `ciudadanos`, `atusEspejo` e `importRuns` sí son los mismos.
- `atusTelIndex` guarda `candidatos` con nombre; solo lo lee personal (`isStaff`), no es anónimo. No se tocó.
- Los PR apilados no tuvieron `CI SIAC`; el de integración sí, incluido el job `rules` (emulador, contra E4 y E2). No fusionar hasta que esté verde.
