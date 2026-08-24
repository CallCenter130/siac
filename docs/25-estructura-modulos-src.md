# 25 — Estructura modular `src/` (SIAC)

**Fecha:** 2026-07-25 · **Actualizado:** 2026-08-18
**Decisión:** un solo frontend Vite + Hosting; separación por **módulos de dominio** bajo `src/modules/*`.
**No** microfrontends ni repos por canal en F0.

---

## Árbol

```text
src/
  app/                 # Router, layout shell, Home
  core/                # Firebase, auth/RBAC, CMS de identidad, semillas
    auth/              #   AuthProvider, roles.ts (matriz de módulos)
    cms/               #   Identidad y copy institucional
    seed/              #   Datos iniciales de catálogo
  types/               # Contratos dominio (siac, turnos, ops)
  modules/
    shared-ui/         # UI reutilizable (MaintenanceGate, ConfirmDialog, logo)
    mantenimiento/     # Sedes, org, colas, servicios, usuarios, dispositivos, listas, manuales in-app
    presencial/        # Kiosco, TV, Ventanilla y consulta pública del turno
    supervision/       # Dashboard diario, presencia y asignación de ventanillas
    atus/              # Padrón ciudadano y bitácora (formulario embebido en Ventanilla)
    listas/            # Lectura compartida de listas maestras
    identidad/         # Panel de identidad y medios
    citas/             # Prep DTIC (flag N)
    callcenter/        # Canal 130 (escritorio nativo)
    normativa/         # Calculadora laboral
    alertas/           # Cintillo / campana
    conocimiento/      # F8 — fichas DG (docs/35); identidad CRUD F8.3
  main.tsx
  index.css
```

Alias: `@/` → `src/` (Vite + tsconfig).

---

## Dependencias entre módulos

Permitidas hoy y por qué:

| Consume | De | Motivo |
|---------|----|--------|
| `presencial` | `atus` | El formulario ATUS-SIAC se renderiza dentro de Ventanilla |
| `presencial` | `supervision` | Presencia del agente y asignación remota de puesto |
| `supervision` | `presencial` | Reusa catálogo de sede/colas, `colaState` y fecha operativa |
| todos | `core`, `types`, `shared-ui` | Base común |

`atus` **no** importa de `presencial/pages` ni `supervision`: recibe el turno por props.

---

## Reglas

1. Lógica de un canal solo dentro de su carpeta de módulo.
2. Firebase / auth / config → `core` (no duplicar).
3. Páginas “thin”: rutas en `app` importan exports del módulo.
4. Cada módulo expone su superficie pública en `index.ts`; no se importan rutas internas
   de otro módulo salvo hooks y API explícitamente compartidos.
5. CallCenter: módulo activo (F2). Conocimiento (F8.1–F8.3): `src/modules/conocimiento/` + `/conocimiento`; consulta en 130 es F8.8.
6. GAS sigue en `gas/` (clasp: `siac/` + `atus/`); citas server-side en `gas/siac/CitasLookup.js` hasta bridge.
   El ATUS de Apps Script queda congelado como fuente histórica: el alta nueva ocurre en SIAC.

---

## Relacionado

- Módulos producto: [03-matriz-modulos-a-e.md](03-matriz-modulos-a-e.md)  
- Citas: [24-integracion-citas-dtic.md](24-integracion-citas-dtic.md)  
- Índice módulos código: `src/modules/README.md`
