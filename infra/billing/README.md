# Control de costos GCP — SIAC (`mtpssv`)

Checklist operativo para evitar cargos accidentales en Blaze.

## 1. Presupuesto mensual (obligatorio)

1. Consola GCP → **Billing** → **Budgets & alerts**
2. Crear presupuesto **USD 25/mes** para el proyecto `mtpssv`
3. Alertas al **50 %, 75 %, 90 % y 100 %**
4. Notificar a `callcenter@mtps.gob.sv` y finanzas TI

> Las alertas **no detienen** el servicio. Evitar corte automático de billing (interrumpiría SIAC).

## 2. Inventario de servicios costosos

Ejecutar trimestralmente:

```bash
gcloud run services list --project=mtpssv
gcloud functions list --project=mtpssv
firebase apphosting:backends:list --project=mtpssv
gcloud artifacts repositories list --project=mtpssv
```

Eliminar recursos huérfanos (Cloud Run, imágenes Artifact Registry, backends App Hosting no usados).

## 3. Firestore

- Revisar **Usage** en Firebase Console diariamente durante el piloto (14 días).
- Meta: TV en reposo = **0 lecturas/min** de `config/systemStatus` y `colaState` estables.
- Sync ATUS: primera corrida puede escribir todo el padrón; siguientes = solo deltas.

## 4. BigQuery

- Cuota **Query usage per day** en IAM → Quotas (proyecto y usuario).
- Scheduled queries con `maximum_bytes_billed` (ej. 1 GiB).
- Tablas de hechos **particionadas por fecha** (`infra/bigquery/fact_turnos_siac.sql`).

## 5. Logging

- Mantener **Data Access logs** desactivados salvo auditoría puntual.
- Retención de logs de aplicación ≤ 30 días.

## 6. App Check

1. Firebase Console → App Check → registrar reCAPTCHA Enterprise
2. Fase piloto: `VITE_FIREBASE_APPCHECK_ENABLED=S` (telemetría)
3. Tras validar kioscos/TV: **enforcement** en Firestore

## 7. Pruebas de carga / cuota (F05.11)

Dónde medirlo: **Firebase Console → proyecto `mtpssv` → Firestore → Usage** (lecturas/escrituras del día).

| Prueba | Cómo | Criterio |
|--------|------|----------|
| TV idle 30 min | Abrí `/tv?d=…` sin llamar turnos | ≈ 0 lecturas periódicas de `colaState` / `systemStatus` |
| 100 turnos × 1–3 TVs | Kiosco emite + Ventanilla llama/atiende | Lecturas ≈ eventos de cambio (no poll) |
| Sync ATUS sin cambios | Trigger espejo / menú SIAC | 0 escrituras `atusEspejo` si hash igual |
| Mantenimiento → Auditoría | Abrir pestaña una vez | 1 fetch acotado, sin bucle |

Meta Blaze: **5 000–18 000 lecturas/día** (doc 31). Detalle de diseño: [docs/12-firestore-lecturas-minimo-cero.md](../../docs/12-firestore-lecturas-minimo-cero.md).

Ver también [docs/31-control-costos.md](../docs/31-control-costos.md).
