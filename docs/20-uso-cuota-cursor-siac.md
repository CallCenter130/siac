# 20 — Uso eficiente de cuota Cursor (Pro) durante SIAC

**Fecha:** 2026-07-24  
**Contexto:** Plan Pro — Cursor Models ~**77%** usado · Other Models ~**2%** usado.  
**Objetivo:** no agotar Composer/Grok antes de terminar F0; aprovechar Other Models y el cupo API incluido (~$20).

---

## 1. Lectura de la situación

| Pool | Uso | Implicación |
|------|-----|-------------|
| **Cursor Models** (Composer 2.5, Grok 4.5, etc.) | Alto (~77%) | Reservar para diseño crítico, arquitectura y bloques difíciles |
| **Other Models** | Casi libre (~2%) | Usar para tareas rutinarias, scaffolding, docs, refactors simples |
| **On-demand** | Tras agotar límites | Evitar; el plan ya incluye crédito API — preferir Other Models primero |

Cuando Cursor Models se agota, el exceso puede pasar a Other Models o a gasto on-demand. **Conviene forzar trabajo rutinario en Other Models ahora**, no cuando ya estemos al 95%.

---

## 2. Reglas de trabajo en este proyecto

### 2.1 Qué hacer con **Cursor Models** (Composer / Grok) — escaso

Usar solo cuando aporte más valor:

- Decisiones de arquitectura / seguridad (rules, RBAC, colaState)
- Diseño de modelo de datos Firestore `siac`
- Integraciones delicadas (GAS Properties↔Sheet, ESC/POS, DUI)
- Revisión de bugs difíciles o concurrencia de turnos
- Sesiones cortas y **acotadas** (“implementa F0.1b syncConfig solamente”)

### 2.2 Qué hacer con **Other Models** — abundante

Desviar aquí la mayor parte del volumen:

- Scaffold Vite/React/Tailwind, archivos boilerplate
- CRUD admin UI repetitivo
- Completar manuales borrador / docs
- Generar tipos TS desde schemas ya definidos
- Tests unitarios simples, formateo, renombres
- Traducir specs del doc 18 a código plantilla

### 2.3 Cómo pedirle al agente (ahorra tokens)

| Evitar | Preferir |
|--------|----------|
| “Analiza todo el sistema otra vez” | “Implementa solo F0.0: carpetas Drive listadas en doc 18” |
| Pegar PDFs/docs enteros cada turno | “Sigue `docs/18` §2; no re-analices” |
| Muchas exploraciones en paralelo | Un objetivo por sesión |
| Re-descubrir prototipos en cada chat | Abrir prototipos **solo si hace falta** para resolver la tarea (ver §2.5) |
| Chats eternos sin commit | Entregable pequeño + commit/checkpoint |

### 2.4 Ritmo de desarrollo recomendado

1. **Tú (humano):** crear en Drive las carpetas/Sheets con los nombres del doc 18 (sin IA si es posible).  
2. **Other Models:** scaffold React + Firebase config apuntando a DB `siac`.  
3. **Other Models:** GAS `getProp` / `syncConfigFromSheet` / `logAction` según docs (abrir SIGEP solo si falta un detalle).  
4. **Composer (1 sesión corta):** revisar security rules + RBAC.  
5. Alternar: UI mantenimiento (Other) ↔ puntos críticos (Composer).

### 2.5 Prototipos (STT, ATUS, CallCenter, etc.)

Son **didácticos** (doc 19): no son el código base de SIAC.

| Criterio | Acción |
|----------|--------|
| La tarea se resuelve con docs `01`–`20` | **No** abrir prototipos |
| Hace falta un detalle concreto (flujo, campo, integración DMS/Gmail, UX) | **Sí abrir** lo mínimo necesario (archivo/función puntual) |
| El usuario pide comparar o revisar un prototipo | Abrir |
| Exploración amplia “por si acaso” | Evitar (cuesta cuota) |

**Regla:** el agente **puede y debe** abrir prototipos cuando lo considere necesario para acertar; no espera permiso explícito, pero tampoco reexplora carpetas enteras sin motivo.

---

## 3. Checklist antes de abrir una sesión “cara”

- [ ] Objetivo en **una** frase (ID de tarea del plan F0.x)  
- [ ] Docs a seguir citados por número (`18`, `15`, `19`)  
- [ ] Prototipos: abrir **si es necesario** (mínimo); no exploración amplia sin motivo  
- [ ] Entregable máximo: N archivos / una feature  
- [ ] ¿Puede hacerse con Other Model? → **sí → no usar Composer**

---

## 4. Si Cursor Models llega a ~90%

1. Pausar features nuevas “de diseño”.  
2. Solo Other Models + trabajo manual (Sheets, Drive, Firebase console).  
3. Documentar pendientes en `docs/` / issues.  
4. On-demand solo si hay bloqueo de producción/piloto — no para experimentación.

---

## 5. Aprovechar el $20 API incluido

- Preferible a sorpresas on-demand si Composer está agotado.  
- Other Models primero; API on-demand como red de seguridad.  
- Monitorear el panel Included in Pro semanalmente durante F0–F0.5.

---

## 6. Ajuste al plan SIAC (sin cambiar alcance)

| Fase | Modelo sugerido |
|------|-----------------|
| F0.0 Drive/Sheets | Manual humano o Other Models (checklist) |
| F0.1 Scaffold | **Other Models** |
| F0.1b GAS Properties | Other Models + **1 pasada Composer** revisión |
| F0.2–F0.4 Listas/sync | Other Models |
| F0.5–F0.8 Mant./identidad UI | Other Models |
| Rules / seguridad / colaState | **Composer** (sesiones cortas) |
| F0.6 Hardware ESC/POS·DUI | Composer solo en integración; docs en Other |
| Manuales | **Other Models** o humano |

---

## 7. Mensaje operativo para el equipo

> Con ~77% de Cursor Models usado, **SIAC sigue**, pero el volumen diario debe ir a **Other Models**. Composer se reserva para arquitectura y puntos críticos. Los docs `01`–`19` existen precisamente para no re-analizar: **ejecutar, no redescubrir**.
