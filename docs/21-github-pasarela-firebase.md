# 21 — GitHub como pasarela Firebase / Firestore (SIAC)

**Repo:** https://github.com/CallCenter130/siac.git  
**Producto:** SIAC  
**Hosting destino:** https://siac-mtps.web.app  
**Firestore:** named DB `siac`

---

## 1. Rol del repositorio

```text
Desarrollo local (TomaTurno/)
        │  git push origin main
        ▼
GitHub CallCenter130/siac
        │  Actions: firebase-deploy.yml
        ▼
Firebase
   ├─ Hosting  → siac-mtps.web.app
   └─ Firestore → rules + indexes (database: siac)
```

| Qué pasa por GitHub | Qué NO pasa por GitHub |
|---------------------|-------------------------|
| Código React / build `dist` | Script Properties / secrets GAS |
| `firestore.rules` / indexes | Datos de Sheets (CONFIG, LISTAS, LOGS, HIST) |
| `firebase.json` / Hosting config | Contenido Drive evidencias |
| Variables de build `VITE_*` (vía Secrets) | Service account JSON en el repo (solo Secret) |

**GAS** sigue con `clasp push` al script local (`.clasp.json`, no versionado). No sustituye el pipeline Hosting. Opcional: workflow aparte de clasp más adelante.

---

## 2. Workflows en el repo

| Archivo | Disparo | Acción |
|---------|---------|--------|
| `.github/workflows/ci.yml` | PR / push `main` | `npm ci` + `build` (+ lint) |
| `.github/workflows/firebase-deploy.yml` | push `main` + manual | build + deploy Hosting + Firestore |

---

## 3. Secrets de GitHub (Settings → Secrets and variables → Actions)

| Secret | Uso |
|--------|-----|
| `FIREBASE_SERVICE_ACCOUNT_SIAC` | JSON de cuenta de servicio Firebase/GCP con permiso deploy Hosting + Firestore |
| `VITE_FIREBASE_API_KEY` | Build |
| `VITE_FIREBASE_AUTH_DOMAIN` | Build |
| `VITE_FIREBASE_PROJECT_ID` | Build + `--project` deploy |
| `VITE_FIREBASE_STORAGE_BUCKET` | Build |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Build |
| `VITE_FIREBASE_APP_ID` | Build |

Crear SA en GCP del proyecto **`mtpssv`** → rol **Firebase Admin** (o Hosting Admin + **Firebase Rules Admin** + Firestore) → JSON → secret.  
Sin `Firebase Rules Admin` / `Firebase Admin`, el Action falla con `403` en `firebaserules.googleapis.com/...:test`.

---

## 4. Flujo de trabajo diario

1. Desarrollar en `TomaTurno/`.  
2. Commit en rama / PR → CI valida build.  
3. Merge a `main` → Action despliega a `siac-mtps.web.app` y publica rules DB `siac`.  
4. Cambios GAS: `clasp push` (pasarela distinta).  
5. Listas/históricos: Sheets + `bootstrap` / sync (Drive).

---

## 5. Inicializar git local → remoto

```bash
cd TomaTurno
git init
git remote add origin https://github.com/CallCenter130/siac.git
git branch -M main
# Cuando el usuario autorice commit:
# git add ... && git commit && git push -u origin main
```

Si el repo remoto ya tiene README, `git pull --rebase origin main` antes del primer push.

---

## 6. Relación con `.firebaserc`

Reemplazar `YOUR_FIREBASE_PROJECT_ID` por el Project ID real (el mismo que `VITE_FIREBASE_PROJECT_ID` / CONFIG Sheet).  
Sitio Hosting: `siac-mtps` (coincide con `siac-mtps.web.app`).

---

## 7. Integridad

- Nunca commit de `.env`, service accounts, ni `node_modules`.  
- Rules en git = fuente de verdad de seguridad FS; deploy solo vía Action o `firebase deploy` autenticado.  
- Docs `TRACKING-F0.md` registran IDs Drive; no van al pipeline Hosting.
