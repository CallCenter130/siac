# Firestore seed F0.2

Datos iniciales para DB named **`siac`** (proyecto `mtpssv`).

| Archivo | Colección |
|---------|-----------|
| `sedes.json` | `sedes/{sedeId}` — 14 sedes (doc 23) |
| `meta.json` | `listasMeta/config`, `identity/current` |

## Cómo cargar

### Opción A — GitHub Actions (recomendado)

1. Push del workflow `.github/workflows/seed-firestore-f02.yml`
2. Repo → **Actions** → **Seed Firestore F0.2** → **Run workflow**
3. Usa el secret `FIREBASE_SERVICE_ACCOUNT_SIAC` (no hace falta JSON local)

### Opción B — Local

1. Guarda el JSON de la SA en un path **fuera del repo** (gitignored).
2. PowerShell (ruta **real**, no el ejemplo de la doc):

```powershell
cd d:\2026\Clientes\mtps\TomaTurno
$env:GOOGLE_APPLICATION_CREDENTIALS = "D:\MisSecrets\mtpssv-firebase-adminsdk.json"
npm run seed:f02
```

El script es **idempotente** (merge:true).

Rules e indexes: preferir el Action **Deploy SIAC** tras `git push`, o:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "D:\MisSecrets\mtpssv-firebase-adminsdk.json"
npx --yes firebase-tools@13 deploy --only firestore --project mtpssv
```

Tu usuario interactivo de `firebase login` puede no tener IAM en `mtpssv`; la SA sí.