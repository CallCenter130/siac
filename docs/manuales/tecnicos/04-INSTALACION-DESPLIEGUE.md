# Manual Técnico — Instalación y despliegue

**Tipo:** Técnico
**Audiencia:** TI / desarrollo
**Versión:** 1.1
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
