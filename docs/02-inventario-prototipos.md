# 02 — Inventario de prototipos (material didáctico)

> **Decisión (doc 19):** SIAC se desarrolla **desde cero**. Este inventario describe prototipos MTPS solo como **referencia didáctica** (flujos, UX, integraciones, anti-patrones). **No** son el código base del producto.

Análisis de carpetas fuente para orientar el diseño de SIAC en `TomaTurno`.

---

## 1. Mapa de relación

```text
Ciudadano
   │
   ├─► STT (presencial) ──lookup/write──► ATUS (dba_DATOS_USUARIO)
   │         │
   │         └─► COLA.TURNOS ──► Ventanilla / TV / SMS-Email
   │
   ├─► CallCenter (remoto) ──gestiones──► Sheets CRM + Gmail + DMS
   │         │
   │         └─► Integración ATUS (historial / migración)
   │
   └─► UIMEL (encuestas) ──submissions──► Firestore (+ GAS bridge)
```

**STT** = fila / turno del día.  
**ATUS** = identidad + bitácora.  
**CallCenter** = omnicanal remoto.  
**UIMEL** = motor de formularios/satisfacción.  
Juntos aún **no** forman un caso único omnicanal (gap a cerrar en `TomaTurno`).

---

## 2. STT / SGAU (Toma de Turnos)

| Atributo | Valor |
|----------|-------|
| Ruta | `STT/` |
| Nombre en código | SGAU v2.0 · `APP_ID = "SGAU"` |
| Stack | Apps Script V8 + Sheets + HTML (Bootstrap/jQuery) |
| Plan relacionado | `STT/PLAN_MANTENIMIENTO_SGAU.md` |

### Pantallas

| URL | Pantalla | Estado |
|-----|----------|--------|
| `?page=kiosco` | Autoservicio ciudadano | Implementado |
| `?page=tv` | Pantalla pública + TTS | Implementado |
| `?page=ventanilla` | Escritorio agente | Implementado |
| `?page=colaborador` | Alta asistida de turno | Implementado |
| `?page=mantenimiento` | Administración multi-sede | **No implementado** (solo plan) |

### Capacidades

| Capacidad | Estado |
|-----------|--------|
| Atención presencial | Sí |
| Captura de datos / sync ATUS | Sí |
| Turnos y estados | Sí (`ESPERA → LLAMADO → ATENDIENDO → FINALIZADO`) |
| Tracking por token | Parcial (API sin UI ciudadana) |
| Escalamiento | No |
| Multi-sede / multi-cola | No (cola global) |
| Reportes / histórico real | Débil (fin de día limpia `TURNOS`) |
| RBAC | No (token admin hardcodeado) |

### Archivos clave

- `Constants.js` — IDs Sheets, estados, SMS
- `server/Controller.js` — `doGet` + APIs
- `server/Service_DB.js` — ATUS, catálogo, auditoría
- `server/Service_Queue.js` — motor de cola
- `server/Service_Historico.js` — fin de día
- `server/Service_SMS.js` — ClickSend + Gmail
- `client/*.html` — frontends por rol

### Qué tomar / qué no arrastrar

| Tomar | No arrastrar |
|-------|--------------|
| Cola, estados, kiosco/TV/ventanilla | Cola global sin `ID_SEDE`/`ID_COLA` |
| Sync ATUS, SMS/email ticket | `ADMIN_TOKEN` en código |
| Plan de mantenimiento | Borrado nocturno sin archivo histórico |

---

## 3. ATUS (Bitácora)

| Atributo | Valor |
|----------|-------|
| Ruta | `atus/` |
| Stack | Apps Script + 4 Spreadsheets vía `PropertiesService` |
| UI | Una sola app (`atuSist.html` + `JS.html` + `CSS.html`) |

### Funcionalidad

- CRUD visitante (DUI/RES/DCA/PAS + características vulnerables).
- Gestiones: **VISITA**, **CORRESPONDENCIA**, **AUDIENCIA**.
- Auth: lista Access + lista Modifier.
- Historial por `KEY_ATUS` + logs de cambios.

### Capacidades

| Capacidad | Estado |
|-----------|--------|
| Identidad ciudadana | Sí |
| Bitácora / tracking por persona | Sí |
| Turnos | No |
| Multicanal | No |
| Escalamiento / SLA | No |
| Roles por sede/módulo | No (binario) |

### Qué tomar / qué no arrastrar

| Tomar | No arrastrar |
|-------|--------------|
| Modelo `KEY_ATUS`, CRUD, logs | Catálogo `Listas` desacoplado de URMCC |
| Características vulnerables | Falta de partición por sede |

---

## 4. CallCenter (CRM 130)

| Atributo | Valor |
|----------|-------|
| Ruta | `CallCenter/` |
| Stack | Apps Script + Sheets + Gmail + DMS telefonía |
| Auth | Dominio + lista ACCESS + OTP |

### Canales configurados

`LLAMADA ENTRANTE`, `LLAMADA SALIENTE`, `MEDIOS DIGITALES`, `CORREO DE VOZ`, `PRESENCIAL`, `EMAIL`, `REDES SOCIALES`

### Capacidades

| Capacidad | Estado |
|-----------|--------|
| Llamadas (DMS) | Sí |
| Correo institucional | Sí (buzones) |
| Redes / WhatsApp | Captura manual (sin API Meta) |
| Quejas / inspección | Sí |
| Escalamiento | Parcial (email libre) |
| SLA / alertas | Sí (`SeguimientoService.gs`) |
| Roles | ROOT, SUPERVISOR, AGENTE, COLABORADOR, OTRO |
| Menú por módulo | Sí (base limitada) |
| Modo mantenimiento sistema | Sí (`SYSTEM_STATUS`) |
| Encuestas reales | No (solo tipo servicio) |

### Archivos clave

`Code.gs`, `Config.gs`, `AuthService.gs`, `OtpService.gs`, `GestionService.gs`, `EmailService.gs`, `TelefoniaService.gs`, `SeguimientoService.gs`, `ColaboradorService.gs`, `Index.html`, `JS.html`

### Qué tomar / qué no arrastrar

| Tomar | No arrastrar |
|-------|--------------|
| Canales, OTP, roles, Gmail, DMS, SLA | Escalado solo por texto libre |
| Menú por módulo, modo mantenimiento | Redes sin inbox nativo |
| Integración ATUS | Dependencia fuerte de cuotas Sheets/Gmail sin partición sede fuerte |

---

## 5. mtpsform / UIMEL (Formularios)

| Atributo | Valor |
|----------|-------|
| Ruta | `mtpsform/` |
| Stack | React 18 + TS + Vite + PWA + GAS + Firestore |
| Producto | Field Protocol / formularios dinámicos |

### Capacidades relevantes para atención

| Capacidad | Estado |
|-----------|--------|
| Motor de encuestas | Sí |
| Offline / sync | Sí |
| Skip-logic / validación | Sí |
| Auth Firebase / RBAC | Pendiente |
| Vínculo CallCenter/STT | No |

### Qué tomar

- Runtime de captura, schema JSON, Hosting + Firestore free tier.
- Cablear instrumento **satisfacción post-atención** (no el PML de campo como producto principal del CRM).

---

## 6. SIGEP (referencia solamente)

| Atributo | Valor |
|----------|-------|
| Ruta | `sigep/` |
| Naturaleza | Gestión de proyectos / fichas / actividades |
| Utilidad para TomaTurno | Patrones de `Mantenimiento.js`, roles institucionales, OTP |

**No** es módulo de atención ciudadana. No integrar dominio SIGEP en el núcleo de turnos/CRM.

---

## 7. Gaps conjuntos (a cerrar en TomaTurno)

1. Sin **caso único** transversal canal ↔ turno ↔ gestión.
2. Sin **Mantenimiento multi-sede** operativo (14 sedes).
3. Sin **RBAC por módulo** unificado.
4. Escalamiento ≠ protocolo NC/AC.
5. Histórico de turnos incompleto.
6. Satisfacción no cableada al cierre de atención.
7. Catálogos duplicados (URMCC vs Listas ATUS vs CRM).
8. Canal ético ISO 37001 ausente.
9. Registro de competencia/capacitación ausente.
10. Redes sociales solo como tipificación manual.
