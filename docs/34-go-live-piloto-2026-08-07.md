# 34 — Go-live piloto SIAC (2026-08-07)

**Estado:** Hosting + Firestore + GAS publicados · UAT operativo pendiente  
**Relacionado:** docs 21 · 32 · 33 · TRACKING-F0 · `manuales/tecnicos/04-INSTALACION-DESPLIEGUE.md`  
**Commit:** `0cdaafb` · repo `CallCenter130/siac` · branch `main`

---

## 1. Qué se publicó

| Pieza | Destino | Evidencia |
|-------|---------|-----------|
| Frontend SIAC (CallCenter nativo, F1 ops, DMS UI) | Hosting `siac-mtps` | Push `main` → Action Deploy Hosting · https://siac-mtps.web.app |
| Rules + indexes | Firestore DB **`siac`** · proyecto **`mtpssv`** | `firebase.cmd deploy --only firestore --project mtpssv` (2026-08-07) |
| Apps Script SIAC | scriptId en `.clasp.json` local | `clasp.cmd push --force` · 12 archivos (incl. `HistoricoPersistente.js`) · 2026-08-07 ~19:40 |

**No se versionó:** `InformacionAgente.md` (export de chat local).

---

## 2. Alcance funcional en este corte

- **F2.2b** Escritorio CallCenter 3 columnas (sin OTP, TEL-/anónimo, captura por tipo).
- **F2.3a** Receptor DMS (`useDmsBridge`) + checklist en panel de llamada.
- **F1.4 / F05.12** Histórico gestiones/casos + fin de día en GAS (código en prod Apps Script).
- Rules CC (`canOperarCC`) + índice `gestiones` (`origen`, `keyAtus`, `registradoEn`).

---

## 3. Fuera de este go-live (sigue pendiente)

| Ítem | Notas |
|------|--------|
| F2.3b Gmail / buzones | No en este corte |
| F2.4 SLA / alertas | Stub UI |
| Extensión en cada PC agente | Instalar `MTPS-Chrome-Bridge` v1.2+ (fuera del repo SIAC) |
| **UAT planta telefónica (ANI real)** | **Hold 2026-08-07** — DMS en IP LAN; retomar en sitio con `agente.php` |
| Triggers GAS FinDeDía / espejo | Confirmar en editor si ya existen; reinstalar si falta |
| Usuarios piloto AGENTE_CC | Alta en Mantenimiento → Usuarios |
| Presupuesto GCP $25 + App Check | Doc 31 |
| UAT presencial completo | ESC/POS + DUI físico = F06 |
| Device gate ON | Opcional `VITE_DEVICE_GATE_ENABLED=S` |

---

## 4. Checklist post-deploy (humano)

1. Abrir https://siac-mtps.web.app → login `@mtps.gob.sv`.
2. Verificar menú **Call Center** con usuario `AGENTE_CC` / `SUPERVISOR_CC`.
3. UAT escritorio: alta TEL- + finalizar ASESORIA → doc en `gestiones` + caso `CC_*`.
4. ~~En PC de planta: extensión Bridge + `agente.php` → badge ANI~~ — **HOLD** hasta estar en LAN de planta (doc 33). Contingencia UAT: **Simular ANI**.
5. Apps Script → menú **SIAC**: confirmar Fin de día / sync espejo; trigger 23:20 si aplica.
6. Consola Firebase Usage: primera semana piloto (doc 31 / F05.11).

---

## 5. Cuentas usadas en el deploy

| Herramienta | Cuenta |
|-------------|--------|
| GitHub (GCM) | `CallCenter130` |
| Firebase CLI | `callcenter@mtps.gob.sv` |
| clasp | `callcenter@mtps.gob.sv` |

Usar `firebase.cmd` / `clasp.cmd` en PowerShell si la política bloquea `*.ps1`.

---

## 6. Manuales y roadmap

| Artefacto | Actualización |
|-----------|----------------|
| Usuario CC | `manuales/usuarios/08-CALLCENTER.md` v1.1 |
| Técnico integraciones | `manuales/tecnicos/07-INTEGRACIONES.md` v1.1 |
| Técnico instalación | `manuales/tecnicos/04-INSTALACION-DESPLIEGUE.md` v1.1 |
| Roadmap UI | `src/modules/mantenimiento/roadmap.ts` |
| Tracking | `docs/TRACKING-F0.md` |

---

## Historial

| Fecha | Nota |
|-------|------|
| 2026-08-07 | Primer go-live piloto CallCenter nativo + DMS receptor + GAS histórico |
| 2026-08-07 | UAT planta telefónica en **hold** (sin acceso LAN a DMS) |
