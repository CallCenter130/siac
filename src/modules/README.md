# Módulos SIAC (`src/modules`)

Un solo app Vite/Hosting. Separación por **dominio**, no microfrontends.

| Carpeta | Estado | Notas |
|---------|--------|-------|
| `shared-ui` | Activo | UI genérica |
| `mantenimiento` | Scaffold | F0.5 |
| `presencial` | Scaffold | Kiosco / TV / ventanilla |
| `listas` | Prep F0.4 | Espejo FS; publicar vía GAS |
| `citas` | Prep | Flag off hasta DTIC |
| `identidad` | Reservado | F0.6 |
| `callcenter` | Reservado | F1 |
| `atus` | Reservado | F1 |

Núcleo compartido: `src/core` (Firebase). Tipos de dominio: `src/types`.
Shell de rutas: `src/app`.
