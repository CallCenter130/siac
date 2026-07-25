# CHECKLIST — Vincular SIAC (tú ejecutas)

**Estado Drive:** carpetas `01_CONFIG` … `08_BACKUP` **OK** (verificadas en UI).  
**Repo:** https://github.com/CallCenter130/siac.git  
**Hosting:** https://siac-mtps.web.app  
**Firestore DB:** `siac`  
**GAS:** script `16xTfHICAw0EcK5zzZanFsg4IIuHG3lXTI6TK2rIoZfaqXBfESM05W4Ou`

No hay un botón único que “envie todo a todos lados”. Cada canal tiene su pasarela:

| Destino | Cómo llega |
|---------|------------|
| **GitHub** | `git push` |
| **Firebase Hosting + Firestore** | GitHub Action al hacer push a `main` (o `firebase deploy`) |
| **GAS** | `clasp push` |
| **Drive / Sheets** | `bootstrapSiacDriveInfrastructure()` en GAS |

---

## A. Google Cloud / Firebase (Project ID real)

1. Abre [Firebase Console](https://console.firebase.google.com/) → proyecto de **SIAC** (el de `siac-mtps.web.app`).
2. ⚙️ **Configuración del proyecto** → **General**.
3. Copia **ID del proyecto** → **`mtpssv`** (confirmado).  
   Anótalo aquí: `FIREBASE_PROJECT_ID=mtpssv`
4. Confirma que existe:
   - Hosting site **`siac-mtps`**
   - Firestore database nombre **`siac`** (us-central1)

### A.1 `.firebaserc` — **HECHO** (`mtpssv`)

### B. Cuenta de servicio — **HECHO**

Secret `FIREBASE_SERVICE_ACCOUNT_SIAC` creado en GitHub Actions (CallCenter130/siac). JSON **no** va al git.

---

## B. Cuenta de servicio (secret `FIREBASE_SERVICE_ACCOUNT_SIAC`)

1. En la misma Configuración del proyecto Firebase → **Cuentas de servicio** →  
   **Generar nueva clave privada** (o en GCP IAM → Service Accounts).
2. Roles recomendados (mínimo viable):
   - Firebase Hosting Admin  
   - Cloud Datastore Owner **o** Firebase Rules Admin + permisos Firestore  
   - (alternativa rápida en lab) Editor del proyecto — luego acotar
3. Descarga el JSON. **No lo subas al git.**
4. GitHub → repo `CallCenter130/siac` → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:
   - Name: `FIREBASE_SERVICE_ACCOUNT_SIAC`
   - Value: pega **todo** el JSON

---

## C. Secrets `VITE_FIREBASE_*` (build del front)

En Firebase Console → ⚙️ → **Tus apps** → app Web → Configuración → objeto `firebaseConfig`.

Crea estos secrets en GitHub (Actions):

| Secret | Valor (de firebaseConfig) |
|--------|---------------------------|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` (**mismo** que `.firebaserc`) |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

Localmente: copia `.env.example` → `.env` con los mismos valores (para `npm run dev`).

---

## D. GAS — crear Sheets dentro de las carpetas + Properties

Las carpetas ya existen; faltan los **Spreadsheets** y el sync.

1. En la raíz `TomaTurno/`:
   ```bash
   clasp.cmd push --force
   ```
2. Abre el proyecto en [script.google.com](https://script.google.com) (script SIAC).
3. Ejecuta **`bootstrapSiacDriveInfrastructure`** (autoriza Drive + Sheets).
4. Ejecuta **`reportSiacDriveIds`** y pega los IDs en `docs/TRACKING-F0.md`.
5. Verifica en Drive que dentro de `01_CONFIG` esté `SIAC_CONFIG`, en `02_LISTAS` → `SIAC_LISTAS_MAESTRAS`, etc.

*(Si bootstrap dice que la carpeta ya existe, está bien: es idempotente; creará solo lo que falte.)*

---

## E. GitHub — primer envío del código (pasarela Hosting/Firestore)

Cuando A–C estén listos:

```bash
cd d:\2026\Clientes\mtps\TomaTurno
git status
git add .
git status   # revisar que NO aparezca .env ni JSON de service account
git commit -m "chore: scaffold SIAC F0 + GAS Drive bootstrap + Firebase CI"
git push -u origin main
```

Si el remoto ya tiene commits:

```bash
git pull --rebase origin main
git push -u origin main
```

Luego: GitHub → **Actions** → workflow **Deploy SIAC** debe quedar en verde → abre https://siac-mtps.web.app

---

## F. Orden recomendado (no saltar)

```text
1. A  Project ID + .firebaserc
2. B  Service account → secret FIREBASE_SERVICE_ACCOUNT_SIAC
3. C  VITE_* secrets + .env local
4. D  clasp push + bootstrapSiacDriveInfrastructure
5. E  commit + push main → Action deploy
```

---

## Verificación rápida

| Check | OK si… |
|-------|--------|
| Drive | Carpetas 01–08 + libros SIAC_* |
| GAS | `reportSiacDriveIds` muestra IDs |
| GitHub Secrets | 7 secrets configurados |
| Action | Deploy verde |
| Navegador | `siac-mtps.web.app` carga SPA |
| Firestore | Rules desplegadas en DB `siac` (consola) |

Cuando termines A, pega aquí el **Project ID** y actualizo `.firebaserc` en el repo por ti (si quieres).
