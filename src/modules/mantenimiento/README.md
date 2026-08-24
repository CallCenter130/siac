# Módulo — mantenimiento

Sedes, listas, org/colas, **usuarios**, **dispositivos**, **ticket**, **identidad**, **textos**, **auditoría**, CONFIG. Auth Google `@mtps.gob.sv` vía `AuthProvider` global.

## UX catálogo (obligatorio)

- Relacionar siempre con **listas por nombre** (padre, unidad, sede, cola, servicio).
- **No** pedir códigos `DIR-` / `SRV-` / `COLA-` en altas; se generan en `lib/ids.ts`.
- Tras crear, la referencia técnica se muestra solo lectura.
- Prefijo de ticket de cola (`A`, `B`) sí es campo visible (ticket ciudadano).
- Regla Cursor: `.cursor/rules/siac-mantenimiento-ux.mdc`

| Pieza | Estado |
|-------|--------|
| Tab Sedes | Lectura + editar + Estado Activo/Inactivo |
| Tab Listas | Lectura FS (edición Sheet+GAS) |
| Tab Org/colas | CRUD Dir/Depto/Jefatura + contactos + servicios; colas/disposición por sede |
| Tab Usuarios | CRUD perfiles `users` (ROOT) · roles · sedes |
| Tab Dispositivos | TV/Kiosco · código auto · MAC inventario · copiar link |
| Tab Ticket | Layout de comprobante térmico (`ticket/current`, F0.8): ancho 58/80mm + caracteres, **margen lateral** (columnas en blanco), densidad (largo del rollo), campos visibles con **alineación** (`ESC a n`), **tamaño** pequeña/normal/doble (Fuente B/A/doble ancho-alto) y **negrita** (`ESC E n`) individuales por campo, pie con su propio formato, QR con plantilla `{codigo}` y layout **columnas QR+código**, **columnas QR+logo** (usa el imagotipo horizontal real de Identidad, con fallback a texto, y checkbox propio **"Invertir colores del logo"** — independiente del `invertir` de Identidad, para ajustar el logo específicamente en el ticket) o **apilado**, más una línea con el nombre del ministerio (`uiCopy['app.ministerio']`) bajo el enlace del QR + vista previa fiel (usa `text-align` real de CSS, no relleno manual — así la alineación no se rompe si el texto envuelve a una segunda línea). Solo layout/contenido — impresión ESC/POS real es hardware, Fase 0.6/F06. No hay "orientación horizontal" ni largo fijo: una térmica de rollo solo imprime verticalmente y el largo lo define el contenido |
| Tab Identidad | Submenú plano de 3 subpestañas: **Marca** (nombre/logos/colores/tipografía/iconos/protección), **Textos** (CRUD `uiCopy/{clave}` · botón "Importar valores actuales" · editable `canWrite` · muestra nombreOficial/acronimo/eslogan como filas de solo lectura, fuente real: Marca) y **Medios** (video/fondo institucional para TV). Marca y Medios comparten un mismo documento (`identity/current`) y el mismo flujo borrador→publicar→historial, visible en ambas. Cada uno de los 6 logos (`IdentityLogoAsset`) además de URL y márgenes (px) tiene **placa de fondo** (mostrar/ocultar + color, ej. header navy) e **invertir colores** (filtro CSS, variante clara/oscura sin subir otro archivo) — el header (`MtpsLogo`) y la vista previa del Ticket (layout QR+logo) ya respetan ambas opciones |
| Tab Auditoría | Solo lectura (ROOT/AUDITOR) · últimas 200 entradas de `auditLog` · filtros por módulo/acción/correo |
| Tab CONFIG | Modo mantenimiento + **config operativa SIAC** (`configOperativo`) + cola Registro + Resembrar + links Sheet SIAC |
| Tab Roadmap | Plan completo por fases (F0…F5, piloto) con estado real (hecho/en progreso/pendiente/diferido) — fuente `src/modules/mantenimiento/roadmap.ts`, sin Firestore. Para que cualquiera vea el avance del sistema sin preguntar |
| Tab Manuales | Biblioteca in-app de `docs/**/*.md`. ROOT: Documentación + Usuario + Técnico. Resto: solo Usuario por módulo. Misma UI en `/manuales`. La pantalla no menciona ROOT. |
| Auth | `RequireAuth` módulo MANTENIMIENTO · `canWrite` ROOT/ADMIN/ADMIN_SEDE · AUDITOR y ADMIN_COMUNICACION también entran (solo lectura salvo permisos puntuales en rules) |

**TV/Kiosco:** links `/tv?d=` y `/kiosco?d=` — gate **off** hasta preprod (`DEVICE_GATE_ENABLED=false`).

**Primer ROOT:** `npm run seed:root` con `ROOT_UID` + `ROOT_EMAIL`.

**CMS Identidad/Copy:** módulos nuevos deben usar `useIdentity()`/`useUiCopy()` de `@/core` en vez de hardcodear — ver doc 27.

**Auditoría (F0.11):** toda escritura admin (sedes/listas/org/colas/servicios/usuarios/dispositivos/identidad/uiCopy) llama `logAdminAction()` (`src/core/audit.ts`) con el correo de quien la hizo — best-effort, nunca rompe la acción principal si falla. Colección `auditLog` es append-only (rules: sin update/delete).

**Modo mantenimiento (F0.11):** `useSystemStatus()` (`src/core`) expone `config/systemStatus` con caché 30s. `<MaintenanceBanner />` es informativo (personal, no bloquea). `<MaintenanceGate>` bloquea pantalla completa — sin bypass en Kiosco/TV, con `bypassRoot` en Ventanilla. Mantenimiento nunca se bloquea (para poder apagar el aviso).

**Resembrar (F0.10):** `resembrarSeedMinimo()` (`api/ops.ts`) usa el seed embebido `src/core/seed/seedMinimo.ts` (sin Admin SDK). Sedes: `merge` no destructivo (14 sedes de referencia). `listasMeta/config`, `identity/current`, `config/systemStatus`: **solo se crean si no existen** — nunca pisa identidad/listas ya publicadas (para eso está el historial de versiones en Identidad).

**Roadmap:** `src/modules/mantenimiento/roadmap.ts` es la fuente del tab **Roadmap** — datos estáticos en código (sin lecturas Firestore), visible para cualquiera con acceso a Mantenimiento. **Al cerrar/avanzar una tarea, actualizar este archivo Y `docs/TRACKING-F0.md`** (roadmap.ts = resumen visual por fases; TRACKING-F0.md = evidencia técnica detallada por ID).

**Ticket (F0.8):** `useTicketTemplate()` (runtime, `@/core`) y `useTicketTemplateAdmin()` (admin) leen/escriben `ticket/current`. Kiosco/Ventanilla lo consumirán al implementar impresión real (F0.6/F06); por ahora el CMS solo define layout/contenido. El QR de la vista previa se genera 100% en el navegador con el paquete `qrcode` (MIT, sin llamadas de red ni costo) a partir de la plantilla configurada (`{codigo}` se sustituye con el código real del turno).

Docs: 04, 06, 23, 26, 27
