# Módulo — mantenimiento

Sedes, listas, org/colas, **usuarios**, **dispositivos**, CONFIG. Auth Google `@mtps.gob.sv` vía `AuthProvider` global.

| Pieza | Estado |
|-------|--------|
| Tab Sedes | Lectura + editar + Estado Activo/Inactivo |
| Tab Listas | Lectura FS (edición Sheet+GAS) |
| Tab Org/colas | Alta servicio/cola/disposición + Estado |
| Tab Usuarios | CRUD perfiles `users` (ROOT) · roles · sedes |
| Tab Dispositivos | TV/Kiosco · código · MAC inventario · copiar link |
| Tab CONFIG | Enlaces Sheet |
| Auth | `RequireAuth` módulo MANTENIMIENTO · `canWrite` ROOT/ADMIN |

**TV/Kiosco:** links `/tv?d=` y `/kiosco?d=` — gate **off** hasta preprod (`DEVICE_GATE_ENABLED=false`).

**Primer ROOT:** `npm run seed:root` con `ROOT_UID` + `ROOT_EMAIL`.

Docs: 04, 06, 23, 26
