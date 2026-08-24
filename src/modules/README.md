# Módulos SIAC (`src/modules`)

Un solo app Vite/Hosting. Separación por **dominio**, no microfrontends.

| Carpeta | Estado | Notas |
|---------|--------|-------|
| `shared-ui` | Activo | UI genérica |
| `mantenimiento` | Scaffold | F0.5 · pestaña/ruta Manuales |
| `presencial` | Scaffold | Kiosco / TV / ventanilla |
| `listas` | Prep F0.4 | Espejo FS; publicar vía GAS |
| `citas` | Prep | Flag off hasta DTIC |
| `identidad` | Reservado | F0.6 |
| `callcenter` | Activo | Escritorio 130 F2 |
| `normativa` | Activo | Calculadora |
| `alertas` | Activo | Cintillo / campana |
| `conocimiento` | Activo F8.1–F8.3 | Fichas DG (`/conocimiento`) · docs/35 |
| `atus` | Activo | Padrón / bitácora en Ventanilla |

Núcleo compartido: `src/core` (Firebase). Tipos de dominio: `src/types`.
Shell de rutas: `src/app`.
