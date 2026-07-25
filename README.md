# SIAC — Sistema Integral de Atención al Ciudadano

Scaffold F0.1: React 18 + Vite + TypeScript + Tailwind CSS + Firebase (Firestore named DB `siac`).

## Requisitos

- Node.js 20+
- npm 10+

## Inicio rápido

```bash
npm install
cp .env.example .env   # completar VITE_FIREBASE_* con credenciales del proyecto Firebase SIAC
npm run dev
```

Abrir [http://localhost:5173](http://localhost:5173).

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo Vite |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Vista previa del build |

## Rutas (placeholders F0.1)

| Ruta | Módulo |
|------|--------|
| `/` | Inicio SIAC |
| `/mantenimiento` | Administración (RBAC pendiente) |
| `/kiosco` | Kiosco STT |
| `/tv` | Pantalla TV |
| `/ventanilla` | Ventanilla |

## Firebase

- **Hosting:** `siac-mtps.web.app` (ver `firebase.json`, `.firebaserc`)
- **Firestore:** named database **`siac`** — ver `src/lib/firebase.ts`
- **Pasarela GitHub:** https://github.com/CallCenter130/siac.git → Actions deploy Hosting + rules (doc `docs/21-github-pasarela-firebase.md`)

## Documentación

- [Infraestructura SIAC](docs/18-infraestructura-siac.md)
- [GitHub → Firebase](docs/21-github-pasarela-firebase.md)
- [Tracking Fase 0](docs/TRACKING-F0.md)

## Estructura del repo

```text
TomaTurno/
├── docs/          # documentación (no modificar en scaffold)
├── gas/           # Apps Script SIAC
├── infra/         # plantillas Drive / instrucciones
├── src/           # SPA React
├── firebase.json
└── firestore.rules
```
