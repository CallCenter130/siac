# 22 — Sesiones GitHub (Git Credential Manager) y Firebase CLI

**Fecha:** 2026-07-24  
**Contexto:** Repo privado https://github.com/CallCenter130/siac.git  
**Herramienta:** Git Credential Manager (GCM) — ya viene con Git for Windows  
**Por qué importa:** Si estás logueado con otra cuenta (p. ej. `agdysa`), GitHub responde `Repository not found` en repos privados aunque el repo exista.

Ejecutar en PowerShell desde el proyecto:

```powershell
cd d:\2026\Clientes\mtps\TomaTurno
```

---

## 1. Ver cuentas activas

```powershell
git credential-manager github list
```

Lista los usuarios de GitHub.com guardados en GCM (ej. `agdysa`, `tu-usuario-callcenter`).

Versión de GCM (opcional):

```powershell
git credential-manager --version
```

---

## 2. Cerrar sesión (logout)

Sustituye `CUENTA` por el usuario que aparece en `list`:

```powershell
git credential-manager github logout CUENTA
```

Ejemplo:

```powershell
git credential-manager github logout agdysa
```

Confirmar que quedó vacío:

```powershell
git credential-manager github list
```

(Sin salida = ninguna cuenta.)

---

## 3. Abrir sesión (login)

Opción A — login explícito (recomendado al cambiar de cuenta):

```powershell
git credential-manager github login
```

Se abre el navegador / dispositivo. Entra con la cuenta que **sí** tiene acceso a `CallCenter130/siac`.

Opción B — al primer `git push` / `git pull` / `git fetch`, GCM pide login solo:

```powershell
git push -u origin main
```

---

## 4. Flujo típico: cambiar de cuenta

```powershell
cd d:\2026\Clientes\mtps\TomaTurno

# 1) Ver quién está logueado
git credential-manager github list

# 2) Cerrar la cuenta incorrecta
git credential-manager github logout CUENTA_INCORRECTA

# 3) Entrar con la cuenta correcta
git credential-manager github login

# 4) Verificar
git credential-manager github list

# 5) Subir código
git push -u origin main
```

---

## 5. Remote del proyecto SIAC

```powershell
git remote -v
```

Debe apuntar a:

```text
origin  https://github.com/CallCenter130/siac.git (fetch)
origin  https://github.com/CallCenter130/siac.git (push)
```

Si hace falta fijarlo:

```powershell
git remote set-url origin https://github.com/CallCenter130/siac.git
```

---

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| `remote: Repository not found` | Cuenta sin acceso al repo privado, o sin login | Logout + login con cuenta CallCenter130 / colaborador |
| Pide credenciales en loop | Login cancelado o PAT inválido | `github login` de nuevo |
| Empuja a otro repo / org | `origin` mal configurado | `git remote -v` y `set-url` |

**Nota:** GitHub oculta repos privados a usuarios sin permiso mostrando “not found”, no “access denied”.

---

## 7. Relacionado

- Pasarela GitHub → Firebase: [21-github-pasarela-firebase.md](21-github-pasarela-firebase.md)
- Checklist secrets / push: [CHECKLIST-VINCULACION-SIAC.md](CHECKLIST-VINCULACION-SIAC.md)

---

## 8. Sesiones Firebase CLI (`firebase login`)

**Por qué importa:** igual que con GitHub, si `firebase-tools` está logueado con la cuenta equivocada
(ej. `<usuario>@mtps.gob.sv`, del proyecto AGDYSA), los comandos `firebase deploy` fallan o —peor—
despliegan al proyecto incorrecto. El proyecto de SIAC es **`mtpssv`**.

**Importante:** `firebase login` requiere una terminal **interactiva** (abre el navegador y espera el
callback). Un agente/IA no puede completarlo por ti — ejecútalo en tu propia terminal (PowerShell,
la de VS Code/Cursor, etc.), no en un comando "en segundo plano".

Ejecutar en PowerShell desde el proyecto:

```powershell
cd d:\2026\Clientes\mtps\TomaTurno
```

### 8.1 Ver cuenta activa

```powershell
firebase login:list
```

### 8.2 Ver a qué proyectos tiene acceso esa cuenta

```powershell
firebase projects:list
```

Debe aparecer `mtpssv` en la lista. Si no aparece, la cuenta logueada no tiene acceso al proyecto de SIAC.

### 8.3 Cerrar sesión (logout)

```powershell
firebase logout
```

### 8.4 Abrir sesión (login)

```powershell
firebase login
```

Se abre el navegador. Entra con la cuenta que **sí** tiene acceso al proyecto `mtpssv` (la misma que
administra Firebase Console para SIAC).

### 8.5 Flujo típico: cambiar de cuenta

```powershell
cd d:\2026\Clientes\mtps\TomaTurno

# 1) Ver quién está logueado
firebase login:list

# 2) Cerrar la cuenta incorrecta
firebase logout

# 3) Entrar con la cuenta correcta (abre navegador)
firebase login

# 4) Verificar que ve el proyecto mtpssv
firebase projects:list

# 5) Desplegar (ejemplo: solo reglas de Firestore)
firebase deploy --only firestore:rules --project mtpssv
```

### 8.6 Nota — despliegue normal (sin login manual)

En operación normal **no hace falta** `firebase login` ni desplegar a mano: el workflow
`.github/workflows/firebase-deploy.yml` despliega Hosting + Firestore automáticamente en cada
`git push` a `main`, usando el secret `FIREBASE_SERVICE_ACCOUNT_SIAC` (cuenta de servicio, sin
sesión interactiva). El login manual de esta sección es solo para desplegar algo puntual desde tu
equipo sin esperar al pipeline.

### 8.7 Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| `Cannot run login in non-interactive mode` | Se ejecutó `firebase login` desde un proceso/agente sin terminal interactiva | Ejecutarlo en tu propia terminal (PowerShell normal) |
| `Missing or insufficient permissions` en la app (Firestore) | Las `firestore.rules` locales tienen cambios que aún no se desplegaron | `firebase deploy --only firestore:rules --project mtpssv` (o push a `main`) |
| `mtpssv` no aparece en `projects:list` | Cuenta logueada sin acceso al proyecto | `firebase logout` + `firebase login` con la cuenta correcta |
