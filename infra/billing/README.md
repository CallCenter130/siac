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

## 7. Pruebas de carga (piloto)

| Prueba | Criterio |
|--------|----------|
| TV 30 min idle | 0 lecturas periódicas |
| 100 turnos × 3 TVs | ~300 lecturas `colaState` + escrituras acotadas |
| Sync ATUS sin cambios | 0 escrituras espejo |
| Mantenimiento tab Auditoría | 1 fetch de 200 docs, sin bucle |

Ver también [docs/31-control-costos.md](../docs/31-control-costos.md).
