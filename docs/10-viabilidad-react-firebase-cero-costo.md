# 10 — Viabilidad React + Firebase (cero costo) para TomaTurno

**Pregunta:** ¿Es viable desarrollar todo el proyecto en React, hospedado en Firebase, con Firestore para datos críticos, Google Sheets donde convenga, BigQuery para análisis, manteniendo cero costo en lo posible?

**Respuesta corta:** **Sí, es viable y recomendable como arquitectura objetivo**, con un diseño **híbrido** y reglas estrictas de cuotas. No todo debe vivir en Firestore; no usar Firebase Storage si se exige Spark puro; BigQuery en modo sandbox o export diferido.

---

## 1. Veredicto por capa

| Capa | ¿Viable cero costo? | Recomendación MTPS |
|------|---------------------|--------------------|
| UI React (Vite/TS) | Sí | **Sí — stack principal** (como UIMEL + Academy) |
| Firebase Hosting | Sí (Spark: 10 GB storage, transferencia diaria limitada) | **Sí** — SPA + PWA kiosco/TV |
| Firebase Auth (Google Workspace) | Sí | **Sí** — dominio `@mtps.gob.sv` |
| Cloud Firestore | Sí con cuotas diarias | **Sí — datos críticos** (casos, sedes, identidad, RBAC, turnos activos) |
| Google Sheets | Sí (Workspace) | **Sí — catálogos, config liviana, puentes, exportaciones operativas** |
| BigQuery | Sandbox gratis con límites; streaming pleno suele pedir Blaze | **Sí para analítica por lotes**; no en el hot path |
| Firebase Storage | **Ya no en Spark** (exige Blaze desde 2026) | **No** para MVP cero costo → contenedor externo |
| Cloud Functions | Cuota free en Blaze; limitado/ausente según plan | **Evitar en MVP**; pegar YouTube ID / URLs |
| YouTube embebido | Sí (gratis) | **Sí — videos TV/tutoriales** |
| Looker Studio | Sí sobre Sheets/BQ | **Sí — tableros** |

---

## 2. Arquitectura objetivo recomendada

```text
                    ┌─────────────────────────────────────┐
                    │  React SPA (Vite) — Firebase Hosting │
                    │  Rutas: kiosco | tv | ventanilla |   │
                    │  colaborador | callcenter | mant.    │
                    └──────────────┬──────────────────────┘
                                   │
              Firebase Auth (Google Workspace + claims/rol)
                                   │
           ┌───────────────────────┼───────────────────────┐
           ▼                       ▼                       ▼
    Cloud Firestore          Google Sheets            Contenedor externo
    (crítico / hot)          (apoyo / catálogo)       (imágenes — URLs)
           │                       │                       │
           │                       ▼                       ▼
           │                 Looker Studio            YouTube (videoId)
           ▼                       ▲
    Export programado ─────────────┴──► BigQuery (sandbox / lote nocturno)
```

### 2.1 Qué va en Firestore (crítico)

| Dominio | Motivo |
|---------|--------|
| `identity/current` + versions | Identidad institucional dinámica |
| `sedes`, `colas`, `dispositivos` | Mantenimiento multi-sede |
| `users` / permisos módulos | RBAC |
| `ciudadanos` (o proyección hot) | Lookup rápido kiosco (o cache de ATUS) |
| `turnos` del día por `sedeId_colaId` | Concurrencia y estados en tiempo real |
| `casos` | Expediente omnicanal |
| `gestiones` recientes / abiertas | CallCenter hot path |
| `nc_ac`, `canal_etico` (metadatos) | ISO |
| Contadores / locks lógicos | Correlativos por cola |

### 2.2 Qué va en Google Sheets

| Dominio | Motivo |
|---------|--------|
| Catálogos grandes editables por no-devs | Servicios, listas, municipios |
| Histórico diario archivado | Evitar crecer Firestore sin necesidad |
| Plantillas / matrices de riesgos | Edición tabular |
| Puente temporal con ATUS/STT legacy | Migración suave |
| Fuentes Looker rápidas | Sin ETL complejo |

### 2.3 Qué va en BigQuery

| Dominio | Motivo |
|---------|--------|
| Hechos de turnos/gestiones/encuestas (histórico) | KPI nacionales, demoras, abandono |
| Agregados por sede/canal/mes | ISO medición / gerencia |
| **No** lecturas por kiosco | Costo/latencia |

Estrategia cero costo: export nocturno Firestore/Sheets → BQ sandbox o CSV a Drive + Looker; si se necesita BQ “siempre on”, evaluar Blaze con budget $0 alert.

### 2.4 Medios

| Medio | Destino |
|-------|---------|
| Logos, iconos, fondos | Contenedor externo → URL en `identity` |
| Video TV / capacitación | YouTube unlisted → `videoId` |
| Evidencias NC (PDF) | Drive carpeta controlada → URL en doc |

---

## 3. Riesgos de cuota y mitigaciones (Firestore)

Límites típicos Spark (orden de magnitud): ~50k lecturas/día, ~20k escrituras/día, 1 GiB storage.

| Escenario de riesgo | Mitigación |
|---------------------|------------|
| 14 sedes × N TVs haciendo polling cada 2s | Usar **onSnapshot** por cola (1 listener) o poll 5–10s; doc agregado `colaState/{colaId}` con “llamando/espera” |
| Kioscos generando turnos concurrentes | Transacciones / `runTransaction` en correlativo por cola |
| Histórico acumulado | Archivar día T-1 a Sheets/BQ; borrar o mover fuera del hot set |
| CallCenter buscando ciudadanos | Índice + doc por DUI; no escanear colecciones |
| Identidad leída en cada pantalla | Cache client (localStorage) TTL 5–15 min |

Si el volumen nacional supera Spark de forma sostenida: **Blaze con presupuesto acotado** (sigue habiendo cuota free) — es el único punto donde “cero costo absoluto” puede volverse “casi cero”.

---

## 4. Comparación con el enfoque Apps Script + Sheets previo

| Tema | Apps Script + Sheets | React + Firebase híbrido |
|------|----------------------|---------------------------|
| UX kiosco/TV moderna | Limitada | **Superior** |
| Identidad dinámica / design system | Difícil | **Natural** (CSS vars + módulo identidad) |
| Concurrencia de cola | LockService frágil | Transacciones Firestore |
| Cero costo | Muy bueno | Muy bueno si se evita Storage/Functions |
| Reuso CallCenter/STT actuales | Directo | Requiere portar o iframe/bridge en transición |
| Multicanal unificado | Varios Web Apps | **Una SPA con rutas + RBAC** |
| Offline PWA | Débil | Fuerte (patrón UIMEL) |
| Tiempo a MVP nacional | Prototipos ya existen | Port + Mantenimiento primero |

**Recomendación de transición:**

1. Nuevo front React en `TomaTurno` (Hosting).
2. Firestore para Mantenimiento + Identidad + turnos activos.
3. Bridge temporal a Sheets ATUS/CRM legacy mientras se migra.
4. No reescribir telefonía DMS: el React llama las mismas integraciones vía backend mínimo (GAS HTTPS o Function solo si Blaze).

---

## 5. Mapa de módulos A–E + Identidad en React

| Módulo | UI React | Datos |
|--------|----------|-------|
| Mantenimiento sedes/colas/usuarios | Sí | Firestore |
| **Identidad institucional** | Sí | Firestore + URLs externas + YouTube |
| STT (kiosco/TV/ventanilla) | Sí | Firestore turnos + Sheets histórico |
| ATUS bitácora | Sí (o embed fase 1) | Firestore / bridge Sheet |
| CallCenter | Sí (port gradual) | Firestore gestiones + Gmail vía backend |
| Satisfacción (UIMEL) | Ya React | Firestore submissions |
| NC/AC, Canal ético | Sí | Firestore + Drive URLs |
| Reportes | Looker | Sheets/BQ |

---

## 6. Condiciones para declarar “cero costo” cumplido

1. Plan **Spark** (sin tarjeta) **o** Blaze con budget alert $0 y uso bajo cuota free.
2. **Sin** Firebase Storage en MVP.
3. **Sin** Cloud Functions obligatorias en MVP (YouTube manual + URLs).
4. Imágenes en contenedor externo; videos en YouTube.
5. Archivo histórico fuera de Firestore hot path.
6. Listeners acotados por `colaId`, no lecturas nacionales en pantallas operativas.
7. BigQuery solo batch/sandbox; dashboards Looker.

---

## 7. Decisión final

| Pregunta | Decisión |
|----------|----------|
| ¿Desarrollar en React + Firebase Hosting? | **Sí** |
| ¿Firestore para datos críticos? | **Sí** |
| ¿Sheets como apoyo? | **Sí** |
| ¿BigQuery para análisis? | **Sí (lote / sandbox)** |
| ¿Storage Firebase para imágenes? | **No (MVP cero costo)** — contenedor externo |
| ¿Videos? | **YouTube + videoId** |
| ¿Módulo mantenimiento de identidad? | **Sí — obligatorio** mientras el PDF de diseño esté pendiente y después como CMS visual |

El proyecto es **técnicamente viable** bajo filosofía cero costo si se adopta este híbrido y se prioriza Fase 0: Mantenimiento (sedes + RBAC) + Identidad (URLs/tokens) antes del despliegue a 14 sedes.

---

## 8. Actualización 2026 — Blaze + Firestore Enterprise (`mtpssv`)

SIAC en producción opera en **Blaze** con base nombrada **`siac`** (Firestore Enterprise), no en Spark puro.

| Aspecto | Decisión actual |
|---------|-----------------|
| Plan Firebase | **Blaze** (tarjeta activa) |
| Techo de gasto | Presupuesto **USD 25/mes** + alertas 50/75/90/100 % (ver `infra/billing/README.md`) |
| Firestore | Enterprise DB `siac`; control por diseño (listeners acotados, sin polling) |
| App Check | Telemetría opt-in (`VITE_FIREBASE_APPCHECK_ENABLED`); enforcement en consola tras piloto |
| Deploy | Hosting automático; reglas/índices **manual** con dry-run (`production-firestore`) |
| Factura esperada | **USD 0–10/mes** con arquitectura optimizada (doc 31) |

**No bajar a Spark:** se perdería la base Enterprise y la flexibilidad operativa. El blindaje es por **cuota lógica en código + CI + alertas**, no por plan gratuito.

Ver [31 — Control de costos SIAC](31-control-costos.md) y runbook en `infra/billing/README.md`.
