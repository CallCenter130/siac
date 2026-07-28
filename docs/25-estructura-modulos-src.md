# 25 — Estructura modular `src/` (SIAC)

**Fecha:** 2026-07-25  
**Decisión:** un solo frontend Vite + Hosting; separación por **módulos de dominio** bajo `src/modules/*`.  
**No** microfrontends ni repos por canal en F0.

---

## Árbol

```text
src/
  app/                 # Router, layout shell, Home
  core/                # Firebase, (auth/rbac futuros)
  types/               # Contratos dominio (sedes, colas, citas…)
  modules/
    shared-ui/         # UI reutilizable
    mantenimiento/     # F0.5
    presencial/        # Kiosco, TV, ventanilla (F05)
    citas/             # Prep DTIC (flag N)
    identidad/         # F0.6
    callcenter/        # F1 (vacío)
    atus/              # F1 (vacío)
  main.tsx
  index.css
```

Alias: `@/` → `src/` (Vite + tsconfig).

---

## Reglas

1. Lógica de un canal solo dentro de su carpeta de módulo.  
2. Firebase / auth / config → `core` (no duplicar).  
3. Páginas “thin”: rutas en `app` importan exports del módulo.  
4. CallCenter/ATUS: README + `index.ts` vacío hasta F1.  
5. GAS sigue en `gas/` (clasp: `siac/` + `atus/`); citas server-side en `gas/siac/CitasLookup.js` hasta bridge.

---

## Relacionado

- Módulos producto: [03-matriz-modulos-a-e.md](03-matriz-modulos-a-e.md)  
- Citas: [24-integracion-citas-dtic.md](24-integracion-citas-dtic.md)  
- Índice módulos código: `src/modules/README.md`
