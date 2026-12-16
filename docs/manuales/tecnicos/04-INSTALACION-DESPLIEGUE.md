# Manual Técnico — Instalación y despliegue

**Tipo:** Técnico
**Audiencia:** TI / desarrollo
**Versión:** 1.5
**Estado:** Vigente
**Última actualización:** 2026-08-07

## 1. Objetivo técnico

Levantar el entorno local, publicar el frontend y las reglas de Firestore, y
sembrar catálogos sin exponer credenciales. Registro del primer go-live piloto
CallCenter: [docs/34-go-live-piloto-2026-08-07.md](../../34-go-live-piloto-2026-08-07.md).

## 2. Stack y proyecto

| Pieza | Valor |
|-------|-------|
| Frontend | React 19 + Vite 6 + TypeScript + Tailwind |
| Hosting | Firebase Hosting, sitio `siac-mtps` |
| Proyecto GCP | `mtpssv` |
| Base Firestore | **`siac`** (base nombrada, no la default) |
| Auth | Google Workspace, dominio `@mtps.gob.sv` |
| Analítica | BigQuery (`infra/bigquery/`) |

## 3. Entorno local

```bash
npm ci
cp .env.example .env.local   # completar con los valores del proyecto
npm run dev                  # http://localhost:5173
```

`.env.local` nunca se versiona. Con las variables de Firebase apuntando a `mtpssv`,
el entorno local trabaja contra los **mismos datos** que producción: sirve para ver
cambios de UI, no para experimentar con datos.

Comprobaciones antes de subir:

```bash
npm run lint
npm run build      # incluye tsc -b
npm run test:rules # requiere Java (emulador Firestore)
```

## 4. Publicar el frontend

Automático: cada push a `main` dispara *Deploy SIAC — Firebase Hosting*, que compila
con los secrets del repositorio y publica solo `hosting:siac-mtps`.

También se puede lanzar a mano desde **Actions → Deploy SIAC — Firebase Hosting → Run workflow**.

## 4b. Cabeceras de Hosting y /ranking-cc

`firebase.json` envía `X-Frame-Options: SAMEORIGIN` y CSP `frame-ancestors 'self'` en todo el sitio, salvo en `/ranking-cc` (Ranking · vivo para pantalla de pared), que lleva `frame-ancestors 'self' file:` y no envía `X-Frame-Options`.

- Cada ruta recibe **una sola** regla de cabeceras de seguridad (no se depende del orden): la global usa `**/!(ranking-cc)`, la raíz `/` tiene su copia y `/ranking-cc` la suya. Si cambia una cabecera de seguridad, cámbiela en las tres (`tests/rankingEmbebibleCc.test.mjs` lo vigila).
- `file:` permite incrustar desde una página abierta como archivo local. `*` **no** cubre `file:` en Chrome. Si el contenedor pasa a un servidor web, agregue su origen exacto a ese `frame-ancestors`.
- Seguridad: la vista exige sesión y rol (agente CC, supervisión, jefatura, ADMIN, ROOT); lee la misma consulta de `gestiones` por `fechaSv` que ya permiten las reglas al personal.
- Tras publicar, verifique con `curl -I https://siac-mtps.web.app/ranking-cc` (sin `x-frame-options`) y `curl -I https://siac-mtps.web.app/tv` (con `x-frame-options: SAMEORIGIN`).

## 5. Publicar reglas e índices de Firestore

**No** viajan con el deploy de hosting. Es un paso manual y deliberado.

**Opción A — GitHub Actions**

1. GitHub → **Actions**.
2. **Deploy SIAC — Firestore rules/indexes (manual)**.
3. **Run workflow** sobre `main`.
4. Aprobar el environment `production-firestore` si lo pide.

**Opción B — CLI (cuenta con acceso `mtpssv`)**

```bash
firebase.cmd deploy --only firestore --project mtpssv
```

El workflow (si se usa) corre primero un `--dry-run` y verifica que el proyecto sea
`mtpssv`. Si una pantalla da `Missing or insufficient permissions` y en local
funciona, casi siempre falta este paso.

**Último deploy registrado:** 2026-08-07 · DB `siac` · ver doc 34.

## 5b. Publicar Apps Script (GAS)

Desde la raíz `TomaTurno/` (cuenta Workspace autorizada):

```bash
clasp.cmd login          # si invalid_grant / invalid_rapt
clasp.cmd push --force
```

Incluye `gas/siac/*` (FinDeDía, HistóricoPersistente, listas, etc.) y `gas/atus/`.
Detalle: `gas/README.md`. Tras el push, confirmar triggers en el editor GAS.

**Cierre diario de la meta KPI (Call Center):** después de publicar GAS, ejecutar una sola vez `instalarTriggerCierreKpiMetaDiariaCc` (archivo `gas/siac/KpiMetaDiariaCc.js`) para instalar el disparador diario de las 00:15 (America/El_Salvador) que guarda la meta del día anterior en `ccKpiMetaDiaria`. Para cerrar a mano el día anterior y los días recientes sin cerrar: `cerrarKpiMetaDiariaAyerCc` (mismo archivo). Las reglas de `ccKpiMetaDiaria` solo permiten crear; nadie modifica ni borra un día cerrado.

## 6. Semillas de catálogo

| Workflow | Qué siembra |
|----------|-------------|
| `seed-firestore-f02.yml` | Catálogo base (sedes, org, colas, servicios) |
| `seed-firestore-f05b.yml` | Datos de la fase 05b |
| `seed-firestore-atus.yml` | Listas ATUS (`LIST_TRAM`, `LIST_DIREC`, `LIST_AUDI`, `TIPO_CORR`) |

Todas son idempotentes: repetirlas no duplica documentos. Se ejecutan desde Actions
con la service account del repositorio; **no** hace falta descargar el JSON de la SA
a la máquina de nadie.

Para correrlas localmente (excepcional) se necesita
`GOOGLE_APPLICATION_CREDENTIALS` apuntando a un JSON válido, o
`gcloud auth application-default login`.

## 7. Guardas de CI

| Workflow | Cuándo | Qué valida |
|----------|--------|------------|
| `ci.yml` | PR y push | lint + build |
| `guard-cost.yml` | PR | patrones de costo (polling, lecturas amplias) + `test:rules` |

`guard-cost.yml` instala Firebase CLI y cachea el emulador para no descargarlo en
cada corrida.

## 8. Checklist de go-live por sede

1. Sede, direcciones, colas y servicios creados en Mantenimiento.
2. Listas maestras publicadas (incluidas las de ATUS).
3. Usuarios con rol y `sedeIds` correctos (incl. `AGENTE_CC` / `SUPERVISOR_CC` si canal 130).
4. Dispositivos kiosco/TV registrados con su `deviceCode`.
5. Identidad institucional publicada (logos, colores, video de TV).
6. Reglas de Firestore desplegadas con la versión de `main`.
7. GAS actualizado (`clasp push`) y triggers Fin de día / espejo verificados.
8. Call Center: extensión DMS en PCs de planta + UAT alta TEL-/documento (manual 08).
9. Prueba de humo presencial: emitir turno en kiosco → anuncio en TV → atender y
   finalizar en Ventanilla → verificar el contador en Supervisión.

## 9. Reversión

Hosting conserva versiones anteriores: se revierte desde la consola de Firebase
Hosting. Las reglas se revierten volviendo a correr el workflow manual desde el
commit anterior.

## Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador | Equipo |
| 2026-07-29 | 1.0 | Contenido real: entorno local, workflows de hosting/reglas/semillas, guardas de CI y go-live | Equipo |
| 2026-08-07 | 1.1 | CLI Firestore · sección GAS/clasp · checklist CC · enlace doc 34 | SIAC |
| 2026-12-15 | 1.2 | Cabeceras de Hosting por ruta: /ranking-cc incrustable | SIAC |
| 2026-12-16 | 1.3 | Disparador de cierre diario de la meta KPI CC (`instalarTriggerCierreKpiMetaDiariaCc`) | SIAC |

## Respaldos en Google Sheets: capacidad y rotación (2026-12-16)

Google Sheets admite como máximo **10 000 000 de celdas por archivo** (suma de filas × columnas de todas las hojas, incluidas las vacías). El módulo `gas/siac/RespaldoSheetsCapacidad.js` mide cada archivo de respaldo después de cada corrida y publica el estado en Firestore `ccRespaldoSheetsEstado/{dominio}`.

| Dominio | Archivo | Rotación |
|---|---|---|
| GESTIONES_CC | DB_DatosCCSIAC (`ID_FILE_GESTIONES_CC_DRIVE`) | **No rota**: archivo único (mismo id y hoja). Solo se mide y alerta |
| TURNOS | SIAC_HIST_TURNOS (`ID_FILE_HIST_TURNOS`) | Sí: `SIAC_HIST_TURNOS_<año>_parteN` |
| HIST_GESTIONES | `ID_FILE_HIST_GESTIONES` | Sí |
| HIST_CASOS | `ID_FILE_HIST_CASOS` | Sí |
| KPI_META | SIAC_HIST_KPI_META (se crea si no existe) | Sí |
| PRODUCTIVIDAD | `ID_FILE_PRODUCTIVIDAD_DRIVE` | Sí |

- **Umbral:** 85 % por defecto (configurable 50–90 %). Orden de lectura: Firestore `ccRespaldoSheetsConfig/umbrales` (lo ajusta ADMIN/ROOT/JEFE_CC desde la sección «Respaldos en Google Sheets · capacidad»), luego la Script Property `RESPALDO_SHEETS_UMBRAL_PCT`, luego 85 %.
- **Rotación:** cuando el archivo activo alcanza el umbral, la siguiente escritura crea la parte siguiente en `08_BACKUP` (`ID_FOLDER_BACKUP`; se crea la carpeta si falta), copia los encabezados y recorta filas/columnas vacías. Los archivos anteriores se conservan; no se borra nada. El registro de partes vive en `RESPALDO_SHEETS_REGISTRO_<DOMINIO>`. Las lecturas del histórico de turnos y el control de duplicados de productividad recorren todas las partes.
- **Validación del umbral:** la holgura entre lo usado por el archivo activo y el umbral debe cubrir la mayor corrida esperada (Gestiones CC semanal: 15 000 filas × 43 columnas = 645 000 celdas). Si no alcanza, el panel bloquea el guardado. Cada cambio queda auditado con quién y cuándo en `ccRespaldoSheetsConfig/umbrales/historial`.
- **Vista gráfica:** barra horizontal por archivo con marca del umbral; verde, ámbar (a 10 puntos o menos del umbral) y rojo (≥ umbral), más el historial de % por corrida (últimas 60). Está en Mantenimiento → Configuración y en Supervisión → Call Center → Respaldos Sheets (esta última para JEFE_CC, que no entra a Mantenimiento).
- **Meta KPI diaria:** el cierre nocturno copia a SIAC_HIST_KPI_META una fila por colaborador por día cerrado (también los días cerrados por el respaldo al consultar). Solo agrega filas; los días ya copiados se controlan con el índice `KPI_META_SHEETS_DIAS_COPIADOS`.
- **Gestiones CC:** la deduplicación lee solo la columna gestionId y el mantenimiento de encabezados no relee la hoja completa si el esquema no cambió. Si llega al umbral, la alerta indica archivar años cerrados con la función manual.

**Capacidad proyectada de DB_DatosCCSIAC:** años restantes ≈ (10 000 000 × umbral/100 − celdas usadas) ÷ (filas por año × 43). Ejemplo: con umbral 85 %, 2 000 000 celdas usadas y 60 000 gestiones al año: (8 500 000 − 2 000 000) ÷ (60 000 × 43) ≈ 2,5 años.

**Funciones de ejecución única o manual (Apps Script):**

| Función | Archivo | Uso |
|---|---|---|
| `revisarCapacidadRespaldosSheets` | `gas/siac/RespaldoSheetsCapacidad.js` | Manual: mide todos los dominios y actualiza el panel |
| `archivarGestionesCcAniosCerradosManual` | `gas/siac/GestionesCcDriveAuto.js` | Manual: mueve años cerrados de DB_DatosCCSIAC a SIAC_GESTIONES_CC_ARCHIVO en 08_BACKUP |
| `exportarKpiMetaCerradaSheets` | `gas/siac/KpiMetaDiariaCc.js` | Primera copia de la meta KPI a Sheets; luego la llama el cierre nocturno |
| `instalarTriggerCierreKpiMetaDiariaCc` | `gas/siac/KpiMetaDiariaCc.js` | Una vez: disparador diario 00:15 SV |

No se envían correos por capacidad.
| 2026-12-16 | 1.4 | Capacidad y rotación de respaldos en Sheets (umbral 85 %, panel de Mantenimiento) | SIAC |

## Secretos fuera de las Propiedades del script

Las Propiedades del script se ven en texto plano desde **Configuración del proyecto** por cualquier persona con acceso de edición al proyecto GAS. Este cambio las saca de ahí. Nunca se documentan valores.

| Nombre | Uso | Destino |
|---|---|---|
| `FIREBASE_SA_JSON` | Clave privada de cuenta de servicio para Firestore REST | Se elimina: Firestore usa el token OAuth de la cuenta que ejecuta (scope `datastore`) |
| `SIAC_API_TOKEN`, `SIAC_BUZONES_TOKEN`, `SIAC_API_TOKEN_ANTERIOR` | Token de la Web API SIAC | Libro de secretos |
| `SICAP_SERVICE_TOKEN`, `SICAP_SERVICE_TOKEN_ANTERIOR` | Token de servicio SICAP → SIAC (solo lectura) | Libro de secretos |
| `SIAC_ROLES_PUSH_TOKEN`, `SIAC_ROLES_PUSH_TOKEN_ANTERIOR` | Token del envío de roles SIAC → SICAP | Libro de secretos |
| `CHAT_CAPTURAS_WEBHOOK_URL` | Webhook de Google Chat de capturas | Libro de secretos |
| `NUM_LOOKUP_API_KEY` | Clave del servicio de consulta de números | Libro de secretos |
| `FIREBASE_WEB_API_KEY` | apiKey web de Firebase (pública por diseño; se usa en `accounts:lookup`) | Libro de secretos |

**Libro de secretos:** `migrarSecretosSiacAHoja` crea `SIAC_SECRETOS (acceso restringido)` (pestaña `SECRETOS`, columnas `CLAVE | VALOR`) y guarda su ID en la Script Property `SIAC_SECRETOS_SS_ID` (el ID no es secreto). No usar `SIAC_CONFIG` / `TBL_CONFIGURACION`: `syncConfigFromSheet` copia esa hoja a Script Properties y esa hoja puede estar compartida con más personas. `syncConfigFromSheet` y `saveConfigProperty` ya no copian secretos.

`siacGetSecret_` lee primero el libro (caché por usuario, 5 min) y, si falta, la Script Property del mismo nombre, así nada se rompe antes de migrar. Las funciones que guardan tokens (`configurarSiacApiToken`, `configurarSiacRolesPushToken`, `configurarNumLookupSiac`, `configurarFirebaseWebApiKeySiac`) escriben en el libro cuando existe.

**Orden (después de publicar, con autorización):**
1. Ejecutar `migrarSecretosSiacAHoja` (archivo `gas/siac/SecretosSiac.js`) con la cuenta dueña del libro, idealmente `callcenter@`.
2. Compartir el libro **solo** con las demás cuentas que ejecutan código: dueñas de triggers y quien desplegó el Web App (`executeAs: USER_DEPLOYING`). Una cuenta sin acceso al libro solo funciona mientras el secreto siga en Script Properties.
3. Ejecutar `verificarSecretosSiac` (archivo `gas/siac/SecretosSiac.js`) desde **cada** una de esas cuentas: debe mostrar `libro.legible: true` y `firestoreConOauth.ok: true`. Solo informa nombres.
4. Ejecutar `retirarSecretosSiacDeScriptProperties` (archivo `gas/siac/SecretosSiac.js`): borra de Script Properties solo los secretos cuyo valor coincide en el libro.
5. Ejecutar `retirarFirebaseSaJsonSiac` (archivo `gas/siac/SecretosSiac.js`): prueba Firestore con OAuth y, si responde, borra `FIREBASE_SA_JSON`.
6. Rotar las claves expuestas: eliminar la clave de la cuenta de servicio en Google Cloud / Firebase, y renovar tokens y webhook, porque estuvieron visibles en Script Properties.

**Límite:** quien puede editar el código puede agregar código que lea el libro cuando corra como una cuenta con acceso. La protección real es limitar quién edita el proyecto y rotar las claves.

| 2026-12-16 | 1.5 | Secretos fuera de las Propiedades del script (libro restringido, Firestore con OAuth) | SIAC |
