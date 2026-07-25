# 14 — Restricciones, exigencias y prioridades (análisis técnico)

**Fecha:** 2026-07-24  
**Alcance:** reglas duras de implementación para `TomaTurno`  
**Referencias:** `agdysa/website` (CMS), `academy` (medios/player), docs `08`–`13`

---

## 0. Principios duros (no negociables)

| # | Principio | Implicación |
|---|-----------|-------------|
| P1 | **Cero hardcode de información cambiable** | Textos, listas, placeholders, mensajes, logos, videos, tipologías → Mantenimiento |
| P2 | **Listas en Google Sheets** | Toda lista maestra editable vive en Sheet; espejo/estructura en Firestore |
| P3 | **Placeholders con mantenimiento** | Labels, hints, empty-states, textos de ticket → CMS; no strings fijos en JSX salvo claves i18n |
| P4 | **Medios externos** | Imágenes = URL contenedor; videos = YouTube `videoId` |
| P5 | **Manual por módulo** | Cada módulo entrega su manual + links de imágenes usadas |
| P6 | **Isomorfismo Sheet ↔ Firestore** | Misma forma de datos; Sheet = edición tabular; FS = runtime/crítico |
| P7 | **Informes por módulo** | jsPDF y/o Looker Studio (Data Studio) sobre BigQuery |
| P8 | **Ticket térmico ESC/POS** | No solo `window.print()` A4 |
| P9 | **Lector DUI en kiosco** | Captura asistida del Documento Único de Identidad |
| P10 | **Specs de hardware** | Documento de compra/integración (sección 10) |

---

## 1. Anti-hardcode — patrón `website` y aplicación MTPS

### 1.1 Cómo lo hace `agdysa/website`

| Pieza | Implementación |
|-------|----------------|
| Fuente de verdad editable | Firestore (`site/home`, `site/footer`, `services/catalog`, …) |
| Red de seguridad | JSON seed en `src/data/*.json` (solo para bootstrap / fallback técnico) |
| Panel | `/admin` + editores por sección + RBAC módulos |
| Lectura pública | Hook `useCmsDoc(col, id, fallback)` — **sin** onSnapshot |
| Escritura | `saveCmsDoc` merge + `updatedAt` / `updatedBy` |
| Medios | URLs en campos del doc (upload Storage allá; **en MTPS → solo URL externa**) |
| Manual operador | `docs/MANUAL_MANTENIMIENTO.md` |

**Gap de website a no copiar:** colores/SEO/algunos logos aún en código. En MTPS esos también van a **Mantenimiento Identidad** (doc 08).

### 1.2 Qué queda permitido en código

| Permitido | Prohibido |
|-----------|-----------|
| Claves de campo / IDs técnicos (`estado: 'ESPERA'`) | “SEDE CENTRAL”, emails, WhatsApp, textos legales |
| Lógica de negocio, rutas, validadores | Listas de servicios, sedes, canales, prioridades |
| Fallback JSON **vacío o mínimo** marcado `source: seed` | Placeholders de UI como única fuente |
| Constantes de protocolo hardware | Logos/URLs de marca |

### 1.3 Mantenimientos obligatorios (CMS TomaTurno)

| Mantenimiento | Contenido editable |
|---------------|-------------------|
| **Identidad** | Nombre, acrónimo, logos URLs, colores, tipografía, iconos URLs, video TV |
| **UI Copy / Placeholders** | Todos los `placeholder`, labels, empty states, botones, mensajes de error amigables |
| **Ticket** | Plantilla térmica: encabezado, pie, canales denuncia, QR, anchos |
| **Listas** (vía Sheet) | Servicios, sedes, colas, canales, tipos doc, características, motivos NC, etc. |
| **Dispositivos** | Kiosco/TV/impresora/lector por sede |
| **Mensajes TV / rieles player** | topEyebrow, topMessage, bottomMessage |
| **Catálogo informes** | Qué reporte existe por módulo, query BQ, plantilla jsPDF |

Patrón técnico a portar:

```text
Sheet (edición) ──sync──► Firestore (runtime)
                              │
                         useCmsDoc / useList
                              │
                         UI React (sin strings de negocio)
```

Seed controlado (owner): “Resembrar defaults” desde JSON de fábrica **solo** si el doc no existe o con confirmación explícita.

---

## 2. Listas → Google Sheets (siempre)

### 2.1 Política

- **Toda lista** (catálogo finito editable por negocio) se modela primero como **hoja** en Spreadsheet maestro `MTPS_LISTAS` (o uno por dominio).
- La app **no** edita listas hardcodeadas en TypeScript.
- Firestore guarda la **misma estructura** (colección o doc agregado) para lectura rápida / rules / offline.

### 2.2 Inventario inicial de hojas

| Hoja | Uso | Campos mínimos (shape FS) |
|------|-----|---------------------------|
| `LIST_SEDES` | 14+ central | `id`, `nombre`, `tipo`, `activo`, `lat`, `lng` |
| `LIST_COLAS` | Colas por sede | `id`, `sedeId`, `nombre`, `prefijo`, `activo` |
| `LIST_SERVICIOS` | Trámites | `id`, `nombre`, `prefijo`, `sedeIds[]`, `modulo`, `activo`, `botonKiosco` |
| `LIST_CANALES` | Presencial/remoto | `id`, `label`, `activo` |
| `LIST_TIPOS_DOC` | DUI/PAS/RES/DCA | `id`, `label`, `mascara`, `paisDefault` |
| `LIST_CARACTERISTICAS` | Prioridad/accesibilidad | `id`, `label`, `prioridad` |
| `LIST_ESTADOS_TURNO` | Máquina estados | `id`, `label`, `orden` |
| `LIST_ROLES` | RBAC | `id`, `label` |
| `LIST_MODULOS` | Menú RBAC | `id`, `label`, `ruta` |
| `LIST_PLACEHOLDERS` | UI copy | `clave`, `modulo`, `texto`, `locale` |
| `LIST_MENSAJES_TICKET` | Pie/legal ticket | `clave`, `texto` |
| `LIST_MOTIVOS_NC` | No conformes | `id`, `label` |
| `LIST_ICONOS` | Clave → URL | `clave`, `url`, `modulo` |

### 2.3 Sync Sheet → Firestore

| Opción | Cuándo |
|--------|--------|
| **A.** Apps Script `onEdit` / menú “Publicar listas” → escribe FS vía API | Cero costo, control humano |
| **B.** Admin React “Sincronizar desde Sheet” (GAS HTTPS) | Operador ROOT |
| **C.** Lectura directa Sheet en runtime | **No** para hot path (cuotas/latencia) |

Recomendado: **A+B**. Runtime siempre lee Firestore (o cache).

---

## 3. Placeholders y copy — mantenimiento dedicado

### 3.1 Problema actual (STT)

Ejemplos hardcodeados a eliminar:

- Ticket: “SEDE CENTRAL”, canales `antisoborno@…`, WhatsApp, logo URL fija (`TicketPartial.html`).
- Kiosco: labels de pasos, textos de error “pase con colaborador”.
- TV: “PANTALLA PÚBLICA”, “Esperando turnos…”.

### 3.2 Modelo

```text
uiCopy/{clave}  o  doc uiCopy/kiosco { fields: { paso1Titulo, placeholderDui, ... } }
```

Clave estable en código: `t('kiosco.placeholder.dui')` → resuelve desde FS/cache.

Mantenimiento UI: grilla filtrable por módulo; preview en vivo.

**Prohibido:** `placeholder="Ingrese su DUI"` como única fuente en JSX.  
**Permitido:** `placeholder={copy['kiosco.placeholder.dui']}` con fallback seed `""` o texto genérico marcado draft.

---

## 4. Imágenes y videos (reafirmación)

| Tipo | Almacenamiento binario | Metadato en sistema |
|------|------------------------|---------------------|
| Logos, iconos, fondos, capturas de manual | Contenedor externo | URL HTTPS en Identidad / LIST_ICONOS / manual |
| Video TV / tutoriales | YouTube unlisted | `videoId` |
| Player | Rieles + crop (doc 11) | Mensajes desde Identidad/copy |

Validar URL al guardar (https, preview). Health-check opcional.

---

## 5. Manual por módulo (obligatorio)

Cada módulo entrega **dos tipos** de documentación operativa en `TomaTurno/docs/manuales/`:

```text
manuales/
  tecnicos/     ← TI, instalación, hardware, BI, RBAC, integraciones
  usuarios/     ← operadores: cómo usar cada pantalla/módulo
```

Índice: [`manuales/README.md`](manuales/README.md).

### Plantilla mínima de manual

1. Objetivo del módulo  
2. Roles que acceden  
3. Flujos paso a paso (con **URL de capturas** en contenedor externo)  
4. Campos / listas que administra  
5. Errores frecuentes  
6. Dependencias hardware (si aplica)  
7. Informe asociado (jsPDF / Looker)

Las imágenes del manual **no** van en el repo binario: solo links (mismo criterio de medios).

---

## 6. Isomorfismo Google Sheet ↔ Firestore

### Regla

> Toda hoja usada por la app define un **schema TypeScript** = columnas Sheet = campos documento/colección FS.

Ejemplo `LIST_SERVICIOS`:

| Columna Sheet | Campo Firestore | Tipo |
|---------------|-----------------|------|
| ID | `id` | string |
| NOMBRE | `nombre` | string |
| PREFIJO | `prefijo` | string |
| SEDE_IDS | `sedeIds` | string[] (CSV en Sheet) |
| ACTIVO | `activo` | boolean (S/N en Sheet) |
| UPDATED_AT | `updatedAt` | timestamp |

Colección FS: `listas/servicios/items/{id}` **o** doc agregado `listas/servicios { items: [] }` (como website).  
Para listas grandes (>100) preferir **subcolección**; para pequeñas, doc agregado.

Documento `listas/_meta` con `version` por lista → invalidar cache clientes.

---

## 7. Informes por módulo (jsPDF + Looker / BigQuery)

### 7.1 Política dual

| Tipo | Herramienta | Uso |
|------|-------------|-----|
| Comprobante / acta / ticket histórico / cierre diario sede | **jsPDF** (o pdfmake) en cliente/admin | 1 clic, sin BI |
| Tablero gerencial, tendencias, ISO KPIs | **Looker Studio** ← **BigQuery** | Nacional / por sede |
| Ambos cuando haga falta | jsPDF exporta “foto” del día; Looker el histórico | |

### 7.2 Pipeline BigQuery (cero/casi cero)

```text
Firestore / Sheets (hechos del día)
        │  export programado (madrugada) o Cloud Function solo si Blaze
        ▼
BigQuery dataset `mtps_atencion`
  tables: fact_turnos, fact_gestiones, fact_encuestas, dim_sede, dim_servicio
        │
        ├─► Looker Studio (por módulo / página)
        └─► Consultas para jsPDF admin (opcional vía API)
```

Sandbox BQ / export CSV→BQ manual aceptable en MVP Spark.

### 7.3 Catálogo mínimo de informes

| Módulo | jsPDF | Looker/BQ |
|--------|-------|-----------|
| STT | Ticket reimpresión, cierre diario cola, productividad ventanilla | Espera, abandono, volumen por sede |
| CallCenter | Resumen gestión, productividad agente | Canales, SLA, tipologías |
| Satisfacción | — | Score NPS/CSAT por sede/canal |
| NC/AC | Acta NC, plan AC | Aging NC, eficacia |
| Identidad | — | (no aplica) |
| Auditoría | Lista hallazgos | Cumplimiento plan |

Mantenimiento: `LIST_REPORTES` con `modulo`, `tipo`, `bqView`, `pdfTemplateId`.

---

## 8. Ticket — impresora térmica

### 8.1 Estado actual (deuda)

STT usa UI HTML + `window.print()` (colaborador). No hay ESC/POS nativo → malo para rollo 80 mm en kiosco.

### 8.2 Diseño objetivo

1. Plantilla de ticket en **Mantenimiento** (campos + anchos en caracteres).  
2. Generador ESC/POS en cliente kiosco (JS) o micro-bridge local.  
3. Contenido dinámico: sede real, cola, código, nombre, fecha, QR consulta, pie legal desde listas.  
4. Fallback: diálogo de impresión del navegador solo si no hay térmica.

### 8.3 Integración software

| Entorno | Enfoque |
|---------|---------|
| Kiosco Windows dedicado | QZ Tray / WebUSB / agente local ESC/POS (USB) |
| Navegador bloqueado kiosco | Preferir **QZ Tray** (gratis open source) o print-server LAN |
| Datos | `ticketLayout` desde FS + datos del turno |

Ancho típico: **42–48 caracteres** (fuente A 80 mm) o 32 (58 mm). **Estandarizar 80 mm.**

Detalle hardware: sección 10 + `manuales/tecnicos/01-HARDWARE.md`.

---

## 9. Lector de DUI en Toma Turno

### 9.1 Objetivo

En kiosco (y opcional colaborador): el ciudadano acerca/pasa el DUI y el sistema **rellena** número de documento (y si el SDK lo permite: nombre, fecha nac., sexo) sin teclear.

### 9.2 Realidad técnica DUI El Salvador

El DUI moderno suele incluir **PDF417** (y/o elementos ópticos). No es MRZ de pasaporte ICAO en el sentido clásico de 2×44, aunque muchos lectores “ID/Passport” leen PDF417 latinoamericanos (SV incluido en varios SDK).

Estrategias (en orden de pragmatismo MVP):

| Nivel | Tecnología | Datos obtenidos | Complejidad |
|-------|------------|-----------------|-------------|
| **L1 — Recomendado MVP** | Lector 2D USB (HID teclado) que dispara PDF417 → emula tecleo del número | Número DUI (a veces payload completo parseable) | Baja |
| **L2** | SDK OCR/PDF417 del fabricante (USB + DLL/JS bridge) | Campos estructurados | Media |
| **L3** | Escáner full-page OCR kiosco | Imagen + OCR | Alta / costo |

### 9.3 Flujo UX kiosco

```text
[Paso documento]
  Mensaje mantenimiento: "Acerque su DUI al lector o digite el número"
  Input enfocado recibe HID scan → parse → normaliza 00000000-0
  Lookup ATUS/FS → si existe, avanza; si no, colaborador / alta
```

Validación: mismo algoritmo/formato ya usado en ATUS/Academy (`########-#`).

### 9.4 Mantenimiento dispositivos

`devices/{id}`: `tipo: LECTOR_DUI`, `modo: HID_KEYBOARD | SDK`, `sedeId`, `colaId`, `activo`.  
Copy: `kiosco.dui.hintLector` editable.

---

## 10. Especificaciones de hardware

### 10.1 Impresora térmica de tickets — especificación de compra/integración

| Parámetro | Requisito mínimo | Recomendado |
|-----------|------------------|-------------|
| Tipo | Térmica directa | Térmica directa |
| Ancho papel | 80 mm (79.5 ± 0.5) | 80 mm |
| Ancho impresión | ≥ 72 mm | 72 mm |
| Resolución | ≥ 203 dpi (8 dots/mm) | 203 dpi |
| Velocidad | ≥ 150 mm/s | 200–260 mm/s |
| Cortador | Automático (parcial o total) | Automático |
| Emulación | **ESC/POS** obligatoria | ESC/POS |
| Interfaces | **USB** obligatoria | USB + Ethernet (LAN) |
| Diámetro rollo | ≥ 60 mm | 80 mm |
| Códigos | Code128 + **QR** | 1D + QR |
| Alimentación | 110–240 V o adaptador incluido | — |
| SO kiosco | Windows 10/11 drivers | + QZ Tray compatible |
| Uso | Continuo atención ciudadana | Cabezal ≥ 50–100 km vida |

**Modelos de referencia de mercado (no exclusivos):** línea 80 mm ESC/POS tipo POS80 (USB/LAN), ZKTeco ZKP8012, equivalentes regionales “80 mm USB+LAN corte automático”.

**Cantidad orientativa:** 1 por kiosco + 1 por estación colaborador que imprima; spare 10 %.

**Consumibles:** rollo térmico 80 mm × 80 m (o según diámetro), almacenamiento fresco (evitar calor/luz).

### 10.2 Lector de DUI — especificación de compra/integración

| Parámetro | Requisito mínimo | Recomendado |
|-----------|------------------|-------------|
| Capacidad | Leer **PDF417** de DUI SV | PDF417 + QR + 1D |
| Modo salida MVP | **USB HID teclado** (keyboard wedge) | HID + SDK opcional |
| Interfaz | USB 2.0 | USB |
| Montaje | Escritorio / empotrado kiosco | Con soporte fijo kiosco |
| Distancia lectura | Según fabricante (típic. 5–30 cm) | Ajustable |
| Iluminación | Propia | Buena en interiores |
| SDK | Opcional fase 2 | Windows + documentación |
| Compatibilidad | Windows 10/11 kiosco | — |
| Extra útil | Pasaporte MRZ / residencia | Mismo dispositivo multi-doc |

**Referencias de categoría:** lectores 2D de presentación / “ID scanner” con PDF417 (familia tipo RT/IDE lectores de cédulas LATAM); validar **con muestra real de DUI SV** antes de compra masiva.

**Prueba de aceptación compra:**

1. Lectura DUI física SV → aparece `########-#` en Notepad.  
2. Mismo en campo kiosco sin teclado.  
3. Tiempo < 2 s.  
4. No requiere foco especial más allá del input activo.

### 10.3 Arquitectura kiosco (hardware stack)

```text
PC/Mini-PC kiosco (Windows)
  ├── Pantalla touch
  ├── Lector DUI USB (HID)
  ├── Impresora térmica USB/LAN (ESC/POS)
  ├── Navegador kiosk mode → Firebase Hosting app
  └── (opc) QZ Tray servicio local impresión
```

---

## 11. Otras consideraciones técnicas

| # | Tema | Decisión |
|---|------|----------|
| 11.1 | Accesibilidad (DISC, AMAY…) | Lista + prioridad real en cola (hoy STT no reordena) |
| 11.2 | Audio TV / ding / TTS | Textos de locución desde copy mantenimiento |
| 11.3 | Reloj y formatos fecha | Locale `es-SV` configurable |
| 11.4 | Modo kiosco (F11, sin barra) | Guía en manual hardware |
| 11.5 | Firmas/OTP agentes | Patrón CallCenter / website CMS |
| 11.6 | Privacidad DUI | No loguear PDF417 completo; solo campos necesarios; retención definida |
| 11.7 | Contingencia sin lector | Digitación manual siempre disponible |
| 11.8 | Contingencia sin térmica | Mostrar ticket en pantalla + SMS/email |
| 11.9 | Versionado listas | `listas/_meta.version` + banner “hay actualización” |
| 11.10 | Idempotencia turnos | Evitar doble ticket por doble scan DUI (debounce 3–5 s) |
| 11.11 | Certificado SSL / dominio | Hosting Firebase + dominio mtps |
| 11.12 | Backup Sheets | Version history Drive + export semanal |
| 11.13 | Separación ética | Pie ticket denuncia desde lista; canal ético módulo aparte |
| 11.14 | Pruebas con DUI reales | Laboratorio UAT con documentos de prueba institucionales |

---

## 12. Impacto en arquitectura de datos (resumen)

```text
                    ┌──────────────────────┐
                    │ Google Sheets LIST_* │  ← operadores editan
                    └──────────┬───────────┘
                               │ sync/publicar
                               ▼
┌─────────────┐      ┌──────────────────────┐
│ Contenedor  │ URL  │ Firestore            │
│ imgs/PDF    ├─────►│ identity, uiCopy,    │
└─────────────┘      │ listas/*, ticket,    │
YouTube videoId ────►│ colaState, turnos…   │
                     └──────────┬───────────┘
                                │
              ┌─────────────────┼─────────────────┐
              ▼                 ▼                 ▼
         React App         jsPDF local      Export → BigQuery
         (cache)                              → Looker Studio
```

---

## 13. Prioridades de implementación (orden)

1. Scaffold + RBAC + **CMS copy/identidad/listas** (anti-hardcode)  
2. Sync Sheets ↔ Firestore para listas  
3. Motor turnos + `colaState` + TV player  
4. **Ticket ESC/POS** + plantilla mantenible  
5. **Lector DUI HID** en kiosco  
6. Informes jsPDF módulo STT + pipeline BQ/Looker  
7. Manuales por módulo con URLs de capturas  
8. Resto omnicanal / ISO  

Detalle operativo: actualización en [13-plan-de-trabajo.md](13-plan-de-trabajo.md).
