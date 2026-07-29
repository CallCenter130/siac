# Firestore seed F0.2

Datos iniciales para DB named **`siac`** (proyecto `mtpssv`).

| CSV / JSON | Uso |
|------------|-----|
| `sedes.json` | 14 sedes F0.2 |
| `meta.json` | listasMeta + identity |
| `org-piloto-central.json` | Org/colas/servicios piloto SS-CENTRAL (F0.5b) |
| `atus-listas-org.json` | Listas ATUS-SIAC + 14 direcciones `orgUnidades` |

```powershell
npm run seed:f02          # sedes
npm run seed:f05b         # org piloto (requiere GOOGLE_APPLICATION_CREDENTIALS)
npm run seed:root         # users/{uid} ROOT (ROOT_UID + ROOT_EMAIL recomendado)
npm run seed:atus-listas  # LIST_TRAM/DIREC/AUDI/CORR + SEXO + orgUnidades DIR-*
```

> `seed:atus-listas` acepta **SA JSON** o **gcloud ADC**. Sin credenciales locales,
> usar el Action **Seed Firestore ATUS — listas + orgUnidades**.

O Actions: **Seed Firestore F0.2** / **Seed Firestore F0.5b**.

### ROOT (F0.5c)

1. Entra a Mantenimiento con Google `@mtps.gob.sv` (crea el usuario en Auth; copia el **uid** bajo el email).
2. Siembra el perfil (**ROOT_UID + ROOT_EMAIL** — evita `auth/configuration-not-found`):

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "D:\ruta\real\sa.json"
$env:ROOT_UID = "pegaElUidDeLaUi"
$env:ROOT_EMAIL = "tu.usuario@mtps.gob.sv"
npm run seed:root
```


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