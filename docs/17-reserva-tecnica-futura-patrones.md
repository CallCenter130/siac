# 17 — Reserva técnica futura (patrones adicionales destilados)

**Fecha:** 2026-07-24  
**Propósito:** capturar lo que **aún no** estaba completo en docs `08`–`16` y puede hacer falta al implementar. Tras esto, **academy/website pueden salir del workspace** sin pérdida de conocimiento útil.  
**No incluye:** secretos, IDs de proyecto ajenos, textos/marca AGDYSA.

---

## A. Ya cubierto antes (no repetir)

| Tema | Doc |
|------|-----|
| CMS / anti-hardcode / seed+fallback | 14, 15, 16 |
| Listas Sheet↔FS | 15 |
| Player rieles+crop+playerVars | 11, 16 |
| Medios URL / videoId | 09 |
| colaState / lecturas | 12 |
| Hardware térmica/DUI | 14, HARDWARE |

---

## B. Extraer y guardar — prioridad P0 (usar al codificar)

### B1. Validación DUI El Salvador (formato + índice único)

**Utilidad:** kiosco, colaborador, ciudadanos, anti-duplicado.

Algoritmo de UI/dato:

```text
normalizeDui(raw):
  digits = solo dígitos
  si length==9 → "########-#"
  si no → trim

formatDuiInput(raw):
  max 9 dígitos; insertar guion antes del verificador

validateDui(raw):
  debe cumplir /^\d{8}-\d$/
  (NOTA: esto es formato; el dígito verificador matemático SV
   se puede añadir después como mejora)
```

Índice único en Firestore (patrón):

```text
identityDocs/{duiNormalizado}
  { uid o keyAtus, createdAt }

Rules sugeridas:
  - get: permitido (consulta “¿existe?”)
  - list: denegado
  - create: solo si el doc no existe / claim propio
  - update: denegado (inmutable) o solo admin
```

Flujo registro: `claimDui` → si falla el doc de usuario, rollback del índice.  
Cambio de DUI: claim nuevo + borrar índice anterior.

**MTPS:** adaptar `uid` → `KEY_ATUS` / `casoId` según modelo ciudadano.

### B2. Auth dual: custom claims + doc usuario

```text
Custom claims (token)     →  autorización rápida en rules/Functions
users/{uid} en Firestore  →  perfil, sede, módulos[], status
normalizeRole()           →  alias (SUPER → SUPERVISOR, etc.)
status === 'inactive'     →  kick / logout
Throttle lastLoginAt      →  no escribir en cada refresh (p.ej. 30 min)
```

Gates de ruta típicos (cascada):

1. ¿Autenticado?  
2. ¿OTP verificado? (panel admin)  
3. ¿Debe setear password?  
4. ¿Perfil completo?  
5. ¿Tiene módulo X?  
6. ¿Sede autorizada?

### B3. OTP + sesión admin (panel Mantenimiento)

Patrón (sin copiar secretos):

| Pieza | Comportamiento sugerido |
|-------|-------------------------|
| OTP | 6 dígitos, hash (no guardar claro), TTL ~2 h |
| Cooldown reenvío | ~60 s |
| Intentos | máx ~5 luego wipe |
| Sesión panel | `verifiedUntil` ~8 h |
| Idle | ~5 min sin actividad → cerrar panel (puede conservar OTP vigente) |
| Envío correo | Callable → GAS con **secret en servidor** (nunca en cliente) |
| Bitácora | Sheet opcional |

Callables: `invoker` público OK si la seguridad está en Auth + asserts internos.

### B4. Firestore / Storage rules — defensa en profundidad

```text
Público / kiosco lectura limitada:
  - identity publicada, colaState de su device, catálogos activos

Escritura admin:
  - requiere Auth + (claims/modules) + (OTP session si es CMS)

Cliente NUNCA:
  - create libre de turnos sin validación
  - write a settings/secrets
  - list completo de identityDocs

Turnos / quejas públicos:
  - mejor vía Callable / Admin SDK (valida y escribe)
  - no open create en rules
```

Owner/usuario no puede auto-asignarse `role` / `modules` / `status` en su propio doc.

### B5. Firebase Lite vs Full

| SDK | Uso MTPS sugerido |
|-----|-------------------|
| **Firestore Lite** | La mayoría de pantallas (getDoc/setDoc, sin listeners) |
| **Firestore Full** | Solo donde haga falta `onSnapshot` (`colaState` TV/ventanilla) |
| Long polling | Activar en redes corporativas/proxy si WebChannel falla |
| Named DB | Opcional (`mtps-sgau`) para no mezclar con otros proyectos |

**Decisión documentada:** PWA cachea **shell**; **no** fingir offline de colas (diseñar offline aparte si algún día se pide).

---

## C. Prioridad P1 (documentar / implementar en fases tempranas)

### C1. Guardado CMS robusto

- `stripUndefinedDeep` antes de `setDoc` (Firestore rechaza `undefined`)  
- Siempre `{ merge: true }` + `updatedAt` / `updatedBy`  
- Seed merge solo ROOT; no reseeding diario  
- SaveBar explícito (no autosave silencioso en admin)

### C2. Specs de medios (aunque el binario sea externo)

Centralizar en Identidad/Mantenimiento:

| Tipo | Máx tamaño orientativo | Formatos |
|------|------------------------|----------|
| Logo / icono | 1–2 MB | SVG, PNG, WebP |
| Poster / fondo | 3–5 MB | WebP, JPG, PNG |
| Video | N/A app | Solo YouTube ID |

Validar URL https + preview. Si algún día hay upload: sanitizar nombre de archivo (`[a-zA-Z0-9._-]`).

### C3. PWA kiosco

- `registerType: 'prompt'` (actualizar con toast, no a ciegas)  
- Denylist admin en offline shell (`/admin`, `/mantenimiento`)  
- APIs Firebase = NetworkOnly  
- Headers Hosting: `no-cache` en `index.html`, `sw.js`, `manifest`  
- Safe-area insets para notch / barras

### C4. Least-privilege UI + rules alineados

Ejemplo: colaborador edita solo campos permitidos;  
rules: `affectedKeys().hasOnly(['campoA','campoB'])`.  
UI: `pointer-events-none` / inputs disabled en el resto.

### C5. Normalización para match Sheets

- Email: lower + trim  
- Teléfono: solo dígitos  
- Texto: NFD + quitar acentos si se compara con Sheet legacy  
- Timezone display: **America/El_Salvador** (sin DST)

### C6. Round-robin / “siguiente agente”

Doc tipo `crm/turno` o `cola/{id}/cursor` con `lastAgentId` — útil para conmutador / distribución CallCenter.

### C7. Public submit solo por backend

Kiosco genera turno → Callable valida sede/cola/servicio/DUI → escribe `turnos` + `colaState`.  
Evita que un cliente manipule correlativos.

### C8. UX secretos en settings (si aplica)

- Campo vacío = “conservar valor actual”  
- Mask `••••`  
- Test connection  
- **En gobierno preferir Secret Manager / solo Admin SDK**, no secretos legibles en Firestore cliente.

---

## D. Prioridad P2 (si aplica después)

| Patrón | Uso futuro MTPS |
|--------|-----------------|
| Dialogs custom (no `alert`) | Kiosco touch |
| DesktopRecommendedAlert | Backoffice vs kiosco |
| authReturn path sanitizado | Anti open-redirect post-login |
| youtube-nocookie + sanitize ID | Embeds avisos |
| Debounce inputs 300 ms | Formularios largos |
| Máquina estados + días hábiles | NC/AC, SLA |
| Material rights log | Solo si publican PDFs con derechos |
| Multi-database Firebase | Aislar SGAU de otros sistemas |
| Apache `.htaccess` SPA | Solo si no usan Firebase Hosting |

---

## E. Huecos a diseñar en MTPS (NO vienen de academy/website)

| Hueco | Nota |
|-------|------|
| Checksum dígito verificador DUI SV | Mejorar sobre solo regex |
| Offline cola / outbox IndexedDB | No existe en academy; UIMEL tiene offline encuestas |
| Wake Lock / screensaver kiosco | Chrome kiosk flags + política TI |
| ESC/POS + QZ Tray | Propio (doc 14) |
| Lector DUI HID | Propio (doc 14) |
| Error Boundary + Suspense | Implementar estándar React |
| Env-based Firebase config | Nunca apiKey en git |

---

## F. Plantilla de checklist de despliegue (índice)

Orden sugerido al levantar ambiente:

1. Proyecto Firebase Spark + Auth dominio  
2. Rules + indexes mínimos  
3. Sheet `MTPS_SGAU_ListasMaestras`  
4. Seed / publicar listas  
5. Hosting + PWA headers  
6. (Si OTP) GAS correo + secret servidor  
7. Usuarios ROOT + prueba módulo  
8. Dispositivos kiosco/TV  
9. UAT hardware  

---

## G. Conclusión

Con docs `01`–`17` + `manuales/` (índice y specs hardware), la información **reutilizable** de academy/website ya está en `TomaTurno/docs`.  

**Puedes quitar esas carpetas del workspace con seguridad.**  
Si más adelante hace falta un detalle de implementación, se reabre el repo del otro cliente puntual; no es dependencia del proyecto MTPS.
