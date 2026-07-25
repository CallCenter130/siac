# 05 — Arquitectura serverless Google (cero costo)

**Restricción:** implementación bajo filosofía **cero costo** y **serverless** en el ecosistema Google.  
**Alcance:** sede central + 13 sedes regionales.

---

## 1. Principios

1. Sin servidores propios ni VMs de pago.
2. Sin licencias de software de terceros de costo recurrente (salvo servicios ya institucionales como ClickSend si aplica).
3. Reutilizar cuentas Google Workspace del dominio `@mtps.gob.sv`.
4. Preferir cuotas gratuitas: Apps Script, Sheets, Drive, Gmail, Firebase Spark (Hosting/Firestore) para encuestas.
5. Particionar datos y filtrar por sede para no saturar hojas únicas.

---

## 2. Stack objetivo

| Capa | Tecnología | Uso |
|------|------------|-----|
| Presentación operativa | Apps Script Web Apps + HTML | STT, ATUS, CallCenter, Mantenimiento |
| Presentación encuestas | Firebase Hosting (free) + React PWA | UIMEL satisfacción |
| Lógica de negocio | Apps Script V8 | APIs, RBAC, colas, triggers, Gmail |
| Datos operativos | Google Sheets | Turnos, gestiones, config, sedes |
| Identidad ciudadana | Sheet ATUS central | `dba_DATOS_USUARIO` |
| Evidencias / documentos | Google Drive + índice en Sheet | NC, procedimientos, evidencias |
| Submissions encuestas | Firestore (free tier) vía GAS | Satisfacción |
| Correo | Gmail institucional | Tickets, buzones, OTP |
| Auth | Session Google dominio + OTP | Acceso restringido |
| Telefonía | DMS intranet existente + bridge | CallCenter |
| Notificaciones | Gmail (+ SMS opcional) | Turnos / alertas |
| Reporting | Looker Studio | KPI nacionales y por sede |

---

## 3. Diagrama lógico

```text
[Kiosco/TV/Ventanilla] [Agente CC] [Admin Mant.] [Ciudadano encuesta]
         │                  │            │               │
         └────────────┬─────┴────────────┘               │
                      ▼                                  ▼
              Apps Script Web App                 Firebase Hosting
                      │                                  │
         ┌────────────┼────────────┐                     ▼
         ▼            ▼            ▼              GAS → Firestore
    Sheets STT   Sheets CRM    Sheet ATUS
    (sede/cola)  (gestiones)   (ciudadanos)
         │            │            │
         └────────────┼────────────┘
                      ▼
              CASO ÚNICO (Sheet/índice)
                      │
         ┌────────────┼────────────┐
         ▼            ▼            ▼
      Drive NC    Looker Studio   Gmail/OTP
```

---

## 4. Modelo de datos unificado (mínimo)

```text
CIUDADANO (ATUS)
    └── CASO
            ├── canal, ID_SEDE, estado, SLA, flag_NC
            ├── TURNO (STT)              [presencial]
            ├── GESTION_CRM (CallCenter) [remoto]
            ├── GESTION_ATUS             [bitácora]
            ├── ENCUESTA (UIMEL)         [satisfacción]
            └── ESCALAMIENTO / AC        [mejora]
```

**Caso único** = pegamento de trazabilidad ISO (identificación, medición, acción correctiva).

### Entidades nuevas prioritarias

| Entidad | Propósito |
|---------|-----------|
| `CASO` | Expediente transversal |
| `tbl_Sedes` / `tbl_Colas` / `tbl_Dispositivos` | Multi-sede |
| `tbl_Usuarios_Sistema` | RBAC |
| `NC` / `ACCION_CORRECTIVA` | Mejora / ISO 9001 |
| `CANAL_ETICO` | ISO 37001 MVP |
| `CAPACITACION` | Competencia |
| `DOC_INDEX` | Gestión documental liviana |

---

## 5. Estrategia multi-sede

| Fase | Enfoque | Cuándo |
|------|---------|--------|
| 1 | Multi-tenant lógico (`ID_SEDE`/`ID_COLA` en mismas hojas) | Inicio / volumen bajo-medio |
| 2 | Spreadsheet de cola por sede | Si `TURNOS` o locks se saturan |
| Siempre | ATUS + catálogos + config centrales | Una verdad ciudadana |

### URLs de dispositivos

```text
?page=kiosco&sede=CENTRAL&cola=PB_TRAMITES&device=KIOSCO-01
?page=tv&sede=CENTRAL&cola=PB_TRAMITES&device=TV-01
?page=ventanilla
?page=mantenimiento
```

---

## 6. Límites de la plataforma gratuita (gobernanza)

| Riesgo | Mitigación |
|--------|------------|
| Cuotas Apps Script (tiempo, URL Fetch) | APIs delgadas, cache, batch |
| Tamaño / lentitud de Sheets | Histórico diario fuera de hoja viva; filtros por sede |
| Contención `LockService` | Locks por cola, no globales |
| Cuotas Gmail | Triggers controlados; no poll agresivo |
| Firestore free | Solo encuestas; retención definida |
| Concurrencia kioscos | Correlativo por `ID_COLA` |

---

## 7. Seguridad

1. Solo cuentas del dominio institucional.
2. OTP para roles sensibles (patrón CallCenter).
3. Guardas servidor en **cada** `api_*` (nunca confiar solo en ocultar menú).
4. Canal ético segregado (rol `ETICA`).
5. Sin secretos hardcodeados (`ADMIN_TOKEN` → Config Sheet / Script Properties).
6. Auditoría append-only de acciones admin y cambios de estado de caso.
7. Modo mantenimiento del sistema con bypass ROOT.

---

## 8. Integraciones externas

| Sistema | Tipo | Notas |
|---------|------|-------|
| DMS telefonía | Intranet existente | Mantener bridge; no reemplazar PABX |
| ClickSend SMS | Opcional / cupo institucional | Config en Sheet, no en código |
| Meta/WhatsApp API | Diferido | Mientras, tipificación manual en CRM |
| Looker Studio | Nativo Google | Tableros gerenciales |

---

## 9. Entorno de desarrollo `TomaTurno`

Carpeta de desarrollo del sistema unificado. La documentación vive en `TomaTurno/docs/`.

Recomendación de organización futura del código (orientativa):

```text
TomaTurno/
  docs/                 ← análisis y decisiones (esta carpeta)
  appsscript.json
  Constants.js
  server/
  client/
  ...
```

El código operativo se irá consolidando aquí a partir de STT + piezas de CallCenter/ATUS, sin perder los prototipos fuente como referencia.
