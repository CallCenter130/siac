# 29 — Standby: análisis Citas MTPS, carga nacional, cuotas FS y ruta ATUS ↔ SIAC ↔ BigQuery

**Estado:** **STANDBY** · propuesta temporal oficial §14 (sin abrir ATUS) · 2026-07-28  
**Fecha:** 2026-07-28  
**Origen:** análisis datos reales Sistema de Gestión de Citas (28 may – 30 jun 2026) + proyección nacional + arquitectura de cuotas  
**Relacionado:** doc 10 · doc 12 · doc 14 §7 · doc 18 · doc 24 · doc 28 · doc 30 · `atus/Código.js` · `gas/siac/CitasLookup.js`

---

## 0. Para qué sirve este documento

Consolida en **un solo lugar**:

1. Lo aprendido del **volumen real de citas** institucionales.
2. La **proyección nacional** (~25.000 visitas / ~150.000 pulsaciones).
3. **Cuotas Firebase** (lecturas vs escrituras — no confundir).
4. **Qué va en Firestore, Sheet o BigQuery** y por qué.
5. **Checklist de entrada** cuando el equipo trabaje ATUS en profundidad (lookup, alta automática, sync, BI).

No sustituye doc 24 (citas DTIC) ni doc 28 (flujo DUI kiosco); los complementa con **dimensionamiento y decisión de plataforma**.

---

## 1. Resumen ejecutivo

| Tema | Conclusión |
|------|------------|
| Volumen citas real (33 días) | **2.617** registros (may 400 + jun 2.217) |
| Ritmo representativo | **~74 citas/día** nacional (junio); **~60 atenciones/día** (estado Finalizada) |
| Proyección anual planificación | **~20.000–29.000 citas/año** → **~25.000** es cifra redonda razonable |
| Pulsaciones (×6 por visita) | **~150.000/año** — eventos operativos, **no** lecturas Firestore 1:1 |
| Firestore SIAC a esta escala | **Viable con holgura** (~500–2.000 lecturas/día y ~400–800 escrituras/día reales) |
| Cuello de botella probable | **Lookup ATUS** (HTTP/GAS por DUI) y **Sheet citas del día** (GAS), no cuota FS |
| ATUS → BigQuery | **Sí, recomendado** para BI histórico (job nocturno) |
| ATUS → Firestore completo | **No prioritario**; opcional **caché** `ciudadanos/{dui}` para reducir llamadas |
| Citas del día en Firestore | **No** (doc 24): espejo diario en Sheet |

---

## 2. Análisis — Sistema de Citas MTPS (datos reales)

**Periodo:** 28 de mayo – 30 de junio de 2026 (**33 días calendario**)  
**Fuente:** tabla pivot institucional  

| Columna | Contenido |
|---------|-----------|
| A | MES |
| B | ESTADO |
| C | SERVICIO |
| D – Q | 14 departamentos (Ahuachapán … Usulután) |
| R | TOTAL |

### 2.1 Volumen por mes

| Mes | Citas | % del total |
|-----|------:|------------:|
| Mayo (28–30) | 400 | 15,3 % |
| Junio (completo) | 2.217 | 84,7 % |
| **Total periodo** | **2.617** | 100 % |

**Notas:**

- Mayo con ~133/día en 3 días puede incluir cierre de mes o carga puntual; **junio (~74/día) es más representativo**.
- Existe otra vista del mismo ecosistema (estados ATENDIDO / SOLICITUD CIUDADANO / REAGENDADA) con total **~4.169** — posible corte de **gestión de casos** vs **citas agendadas**. Confirmar con DTIC cuál es la fuente oficial antes de dimensionar infra.

### 2.2 Por estado (calidad del flujo)

| Estado | Total | % | Implicación SIAC |
|--------|------:|--:|------------------|
| **Finalizada** | 1.977 | 75,5 % | Atención efectiva — demanda real atendida |
| **No asistió** | 449 | 17,2 % | No-show — kiosco debe absorber espontáneos tras ventana de gracia |
| En proceso | 95 | 3,6 % | Backlog al corte |
| Cancelada | 76 | 2,9 % | — |
| Confirmada | 11 | 0,4 % | — |
| Reservada | 5 | 0,2 % | — |

**Hallazgo crítico:** **1 de cada 6 citas no se presenta (17,2 %)**. Alinear con doc 24: ventana ±10 min del voucher; fuera de ventana → `origenLlegada = ESPONTANEO`.

### 2.3 Top servicios (Finalizada)

| Servicio | Total aprox. | % finalizadas |
|----------|-------------:|--------------:|
| Asesoría Laboral Presencial | ~1.207 | ~61 % |
| Cálculo de Prestaciones Laborales | ~507 | ~26 % |
| Atención de Denuncias Laborales | ~172 | ~9 % |
| Otros (asesoría legal, visado, etc.) | ~91 | ~5 % |

**Implicación:** 3–5 colas SIAC cubren **>95 %** del volumen citado. Mapeo pendiente en `MAP_SERVICIO_CITAS` (doc 24).

### 2.4 Concentración geográfica (junio, n=2.217)

| Departamento | Citas | % |
|--------------|------:|--:|
| **San Salvador** | 1.047 | 47,2 % |
| Santa Ana | 263 | 11,9 % |
| La Libertad | 232 | 10,5 % |
| San Miguel | 197 | 8,9 % |
| Sonsonate | 147 | 6,6 % |
| Resto (9 deptos.) | ~331 | ~15 % |

**Periodo completo:** San Salvador **~1.263 (~48 %)** del total nacional.

**Implicación piloto:** Sede Central concentra ~half del tráfico; sedes periféricas mueven ~13 % combinadas (9 departamentos).

### 2.5 Proyección nacional

| Métrica | Cálculo | Resultado |
|---------|---------|-----------|
| Promedio diario (periodo) | 2.617 ÷ 33 | ~79 citas/día |
| Promedio junio | 2.217 ÷ 30 | ~74 citas/día |
| Atenciones efectivas/día | 1.977 ÷ 33 | ~60/día |
| Anual (365 días) | 79 × 365 | ~28.900 |
| Anual (días hábiles ~250) | 79 × 250 | ~19.800 |
| **Cifra redonda planificación** | — | **~25.000 visitas/año** |

---

## 3. Pulsaciones y carga operativa

### 3.1 Regla ×6

Estimación de negocio: **~6 pulsaciones (eventos operativos) por visita** a nivel nacional.

| Base | Visitas | Pulsaciones (×6) |
|------|--------:|-----------------:|
| Periodo real (33 días) | 2.617 | ~15.700 |
| Solo finalizadas | 1.977 | ~11.900 |
| Proyección anual | 25.000 | **~150.000** |

### 3.2 Qué cuenta como “pulsación”

| Tipo | Ejemplos | ¿Cuenta en cuota FS? |
|------|----------|----------------------|
| UI kiosco | Dígitos DUI, elegir servicio | No |
| Lookup ATUS | `GET ?dui=` / JSONP | No (GAS + cuota UrlFetch) |
| Lookup citas | `buscarCitaPorDui` vía GAS+Sheet | No (Sheets API / GAS) |
| Emitir turno | `crearTurno` + `colaState` | **Sí — escrituras FS** |
| Ventanilla | llamar / atender / finalizar | **Sí — escrituras FS** |
| TV | `onSnapshot(colaState)` | **Sí — lecturas FS** (1 por cambio real) |

**Conclusión:** 150.000 pulsaciones/año **≠** 150.000 lecturas Firestore. Si lo fueran: 150.000 ÷ 365 ≈ **411 lecturas/día** — insignificante frente al límite Spark.

### 3.3 Flujo integrado (visión)

```text
                    Sistema Citas (DTIC)
                    ~74 citas/día (jun 2026)
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
   ~60 finalizadas       ~13 no-show/día      ~3 en proceso
   (turno + ventanilla)  (espontáneo kiosco)  (cola activa)
         │                    │
         └──────────┬─────────┘
                    ▼
              Kiosco SIAC
         DUI → ATUS → CITAS_HOY → turno
                    │
                    ▼
              Firestore `siac`
         turnos + colaState (hot)
```

---

## 4. Cuotas Firebase Spark — lecturas y escrituras por separado

### 4.1 Límites diarios (plan Spark, orden de magnitud)

| Operación | Límite aprox. / día |
|-----------|---------------------:|
| **Lecturas** | 50.000 |
| **Escrituras** | 20.000 |
| **Borrados** | 20.000 |

Son **contadores independientes**. Superar lecturas no “gasta” escrituras ni viceversa.

### 4.2 Estimación doc 12 (escenario pesado — no es el real de citas)

Supuesto: 14 sedes, 200 llamados/día/sede, diseño `colaState` (S2):

| Concepto | Lecturas/día |
|----------|-------------:|
| TV snapshot + updates | ~2.814 |
| Identidad (cache TTL) | ~770 (0 con `identity.json`) |
| Kiosco catálogo | ~280 |
| Lookups ciudadano | ~2.800 |
| Ventanilla perfil | ~56 |
| **Total orientativo** | **~6.700** (≪ 50.000) |

### 4.3 Estimación ajustada a datos reales de citas (~79 visitas/día nacional)

| Concepto | Orden de magnitud / día |
|----------|------------------------:|
| Lecturas FS | **500 – 2.000** |
| Escrituras FS | **400 – 800** |
| Margen vs Spark | **>95 % libre** |

Por visita completa (emitir → llamar → atender → finalizar): **~6–8 escrituras** (turno + `colaState` en cada transición).

**Riesgo real de cuota FS:** reintroducir **poll** de colección `turnos` o listeners masivos — no el volumen nacional de citas.

---

## 5. Arquitectura de datos — Firestore vs Sheet vs BigQuery

### 5.1 Principio acordado (docs 10, 14, 18, 24)

```text
┌─────────────────────────────────────────────────────────────┐
│  HOT PATH (tiempo real, kiosco / TV / ventanilla)           │
│  Firestore DB `siac` — turnos, colaState, catálogo, RBAC    │
└─────────────────────────────────────────────────────────────┘
         │                              │
         │ export nocturno              │ lookup vía GAS
         ▼                              ▼
┌─────────────────┐            ┌─────────────────┐
│  BigQuery       │            │  Google Sheets  │
│  BI / Looker    │            │  Citas día      │
│  KPIs / ISO     │            │  ATUS legacy    │
└─────────────────┘            │  Config / listas│
         ▲                     └─────────────────┘
         │                              │
         └──────── staging CSV ─────────┘
              (07_EXPORT_BQ/ · jobs madrugada)
```

### 5.2 Matriz de decisión

| Dato | Runtime | ¿Migrar a FS? | ¿Export a BQ? | Motivo |
|------|---------|:-------------:|:-------------:|--------|
| Turnos del día | **Firestore** | Ya está | Sí (noche) | Concurrencia, TV en vivo, correlativo atómico |
| `colaState` | **Firestore** | Ya está | Agregados | 1 doc/cola; mínimas lecturas TV |
| Catálogo sedes/colas/servicios | **Firestore** | Ya está | dim_* | Editable en Mantenimiento |
| Listas maestras | Sheet → FS (publish) | No invertir | Sí | Edición tabular por no-devs |
| **Citas del día (DTIC)** | **Sheet `CITAS_HOY`** | **No** | Sí | Batch diario; PII efímera; doc 24 |
| **Padrón ATUS (visitantes)** | **Sheet ATUS + GAS** | Solo caché opcional | **Sí** | Fuente legacy; no duplicar hot path |
| Histórico turnos/gestiones | Sheet `SIAC_HIST_*` | No | **Sí** | Archivo; no inflar FS |
| Identidad / uiCopy | Firestore (+ `identity.json` opcional) | — | No urgente | Cache 5 min en cliente |

### 5.3 ATUS → BigQuery (viable y recomendado a mediano plazo)

```text
Sheet ATUS (fuente operativa)
    │  job nocturno: GAS export o CSV → Drive 07_EXPORT_BQ/
    ▼
BigQuery · dataset `mtps_atencion` (propuesto)
    ├── dim_ciudadano_atus
    ├── fact_visitas_atus
    ├── fact_turnos_siac      ← export FS / SIAC_HIST_TURNOS
    ├── fact_citas_dtic       ← histórico CITAS_HOY archivado
    └── dim_sede · dim_servicio
            │
            └──► Looker Studio (gerencia, ISO, no-show, demoras)
```

**BigQuery no reemplaza** lookup en vivo del kiosco. Es para **análisis, cruce nacional y tendencias**.

### 5.4 ATUS → Firestore (qué sí y qué no)

| Enfoque | Veredicto |
|---------|-----------|
| Replicar todo el padrón ATUS en FS | **No prioritario** — costo migración, duplicidad, PII |
| Caché `ciudadanos/{duiNorm}` post-lookup | **Opcional F1+** — `{ registrado, nombre, verificadoEn }`, TTL 24 h |
| Escribir en FS solo resultado en turno | **Sí (ya)** — `ciudadanoDui`, `ciudadanoNombre`, flags ATUS en doc turno |
| Alta automática ATUS desde kiosco | **Sí (diseño doc 28)** — POST GAS; no persistir PDF417 completo en FS |

---

## 6. Integración ATUS — estado actual (SIAC)

### 6.1 Implementado en código

| Pieza | Ubicación | Notas |
|-------|-----------|-------|
| Lookup + JSONP | `src/modules/presencial/api/atusLookup.ts` | Proxy Vite `/api/atus` o JSONP directo |
| Flujo kiosco DUI | `src/modules/presencial/pages/KioscoPage.tsx` | Bloqueo si ATUS no verifica; ticket registro si no registrado |
| API ATUS | `atus/Código.js` | `GET ?dui=` · POST registrar · callback JSONP |
| Cola registro | `resolverColaRegistro` · seed `COLA-SS-REG` | Botón «Asegurar cola» en Config |
| Env | `.env` · `VITE_ATUS_*` · `ATUS_UPSTREAM_URL` | Requiere redeploy Web App **Anyone** |

### 6.2 Pendiente operativo (antes de producción)

- [ ] `clasp push` + **redeploy** Web App ATUS (Execute as: Me, Access: **Anyone**)
- [ ] URL en SIAC `.env` (`VITE_ATUS_LOOKUP_ENABLED=S`)
- [ ] Cola «Registro de Usuario» en Firestore (Config o Mantenimiento)
- [ ] Validar campos «suficientes para ATUS» con dueño de ATUS (doc 28 §4)
- [ ] Token/auth si ATUS lo exige en producción

### 6.3 Pendiente profundo (activar este doc)

Ver **§8 Checklist entrada profunda ATUS**.

---

## 7. Integración Citas DTIC — resumen (doc 24)

| Elemento | Valor |
|----------|-------|
| Espejo operativo | Sheet `SIAC_CITAS_DIA` · hoja `CITAS_HOY` |
| Flag activación | Hoy **`N`** (TRACKING); valor al activar = `S` (doc 24) |
| Clave cruce | `documento_norm` + `fecha_cita` (+ opcional `citaCodigo`) |
| Ventana admisión | `hora_inicio − 10 min` … `hora_inicio + 10 min` |
| Firestore | Solo en **turno**: `origenLlegada`, `citaCodigo` — no el padrón de citas |
| Plantilla | `infra/drive-templates/SIAC_CITAS_DIA.csv` |
| GAS | `gas/siac/CitasLookup.js` |

**Con datos reales:** ~74 citas/día → carga batch diaria trivial; lookup GAS cacheable en memoria del script.

---

## 8. Checklist — entrada profunda con ATUS

Usar esta sección como **plan de trabajo** cuando se retome ATUS con el dueño del sistema.

### 8.1 Descubrimiento con dueño ATUS

- [ ] Confirmar **fuente de verdad**: ¿Sheet único? ¿Varias hojas/sedes?
- [ ] Esquema de columnas actual vs campos requeridos para alta automática (doc 28)
- [ ] Volumen ATUS: visitas/día, altas/día, duplicados DUI
- [ ] Política PII: retención, quién edita Sheet, auditoría
- [ ] ¿ATUS debe recibir turnos SIAC de vuelta? (bitácora cruzada)
- [ ] Ambiente prod vs prueba; URL Web App definitiva dominio `mtps.gob.sv`

### 8.2 Contrato API ATUS ↔ SIAC

- [ ] Documentar request/response definitivos `GET ?dui=` y `POST registrar`
- [ ] Códigos error estables (`NO_ENCONTRADO`, `DUPLICADO`, `CAMPOS_INSUFICIENTES`, …)
- [ ] Normalización DUI (con/sin guión, 9 dígitos)
- [ ] Rate limit / token si aplica
- [ ] JSONP vs CORS vs proxy SIAC en producción (Hosting, no solo Vite dev)
- [ ] SLA y comportamiento kiosco si ATUS caído (hoy: **bloqueo** — revalidar con negocio)

### 8.3 Datos PDF417 → formulario ATUS

- [ ] Lista oficial campos obligatorios ATUS
- [ ] Ajustar heurística `suficientesParaAtus` en `duiPdf417.ts`
- [ ] Qué se guarda en FS vs solo memoria vs POST ATUS (doc 28 §3)
- [ ] Pruebas con lectores reales (HID + Enter)

### 8.4 Caché y rendimiento

- [ ] Evaluar `ciudadanos/{duiNorm}` en FS (TTL, invalidación en alta)
- [ ] Cache GAS en ATUS (`CacheService`) para DUI frecuente
- [ ] Medir latencia p95 lookup en piloto Central
- [ ] Proyección: 25k visitas/año ≈ 68 DUI/día nacional — bajo; picos en SS ~35/día

### 8.5 BigQuery / histórico ATUS

- [ ] Definir tablas `dim_ciudadano_atus`, `fact_visitas_atus`
- [ ] Job export nocturno Sheet → CSV → `07_EXPORT_BQ/` → BQ
- [ ] Vincular GCP proyecto Firebase SIAC (doc 18 §5)
- [ ] Looker: cruce no-show citas (17 %) vs espontáneos SIAC vs registrados ATUS
- [ ] Política acceso PII en BQ (IAM, vistas anonimizadas)

### 8.6 Seguridad y cumplimiento

- [ ] Web App ATUS: ¿Anyone vs domain-only? (kiosco sin login → suele requerir Anyone + validación server-side)
- [ ] No loguear PDF417 crudo ni PII en consola SIAC
- [ ] Rules FS: ciudadano solo en turno; no colección masiva PII sin rules estrictas
- [ ] Acuerdo con DTIC/ATUS sobre transferencia DUI entre sistemas

### 8.7 Pruebas end-to-end

- [ ] DUI registrado → menú servicios → turno
- [ ] DUI no registrado + PDF417 OK → alta ATUS → menú
- [ ] DUI no registrado + PDF417 insuficiente → ticket `COLA-SS-REG` sin menú
- [ ] ATUS caído → mensaje bloqueo (comportamiento acordado)
- [ ] Cita DTIC + ATUS mismo día (cuando `CITAS_LOOKUP_ENABLED=S`)
- [ ] Reencolar mismo código post-registro (doc 28 §2)

---

## 9. Dimensionamiento sedes (referencia rápida)

Basado en citas jun 2026 y modelo 14 sedes SIAC:

| Sede / zona | Citas/mes (jun) | Turnos SIAC esperados/mes* |
|-------------|----------------:|---------------------------:|
| San Salvador / Central | ~1.047 | ~800–1.000 |
| Santa Ana | ~263 | ~200 |
| La Libertad | ~232 | ~180 |
| San Miguel | ~197 | ~150 |
| Otras 10 sedes | ~478 combined | ~50–80 c/u |

\*Incluye espontáneos no capturados en reporte citas; factor real puede ser **1,2–1,5×** citas finalizadas.

---

## 10. Decisiones abiertas (registrar al entrar con ATUS)

| # | Pregunta | Opciones | Decisión |
|---|----------|----------|----------|
| D1 | ¿Kiosco bloqueado si ATUS cae? | Bloqueo / espontáneo degradado | **Implementado: bloqueo** (doc 28 + código); reabrir solo si negocio pide degradar |
| D2 | ¿Caché DUI en Firestore? | Sí TTL 24h / No | _Pendiente_ |
| D3 | ¿ATUS export a BQ quién lo opera? | GAS nocturno / Cloud Function | _Pendiente_ |
| D4 | ¿Alta automática sin agente? | Solo PDF417 completo / nunca | _Parcial (doc 28)_ |
| D5 | ¿Vista 4.169 vs 2.617 citas? | Casos vs citas agendadas | _Confirmar DTIC_ |
| D6 | ¿Proxy ATUS en prod? | Firebase rewrite / Cloud Run / JSONP directo | _Pendiente_ |

---

## 11. Referencias cruzadas

| Documento | Contenido |
|-----------|-----------|
| [10-viabilidad-react-firebase-cero-costo.md](10-viabilidad-react-firebase-cero-costo.md) | Stack híbrido FS + Sheets + BQ |
| [12-firestore-lecturas-minimo-cero.md](12-firestore-lecturas-minimo-cero.md) | `colaState`, estimación lecturas |
| [14-restricciones-exigencias-prioridades.md](14-restricciones-exigencias-prioridades.md) | Pipeline BQ §7 |
| [18-infraestructura-siac.md](18-infraestructura-siac.md) | Drive, `07_EXPORT_BQ/` |
| [24-integracion-citas-dtic.md](24-integracion-citas-dtic.md) | Sheet citas del día |
| [28-flujo-dui-registro-atus.md](28-flujo-dui-registro-atus.md) | Flujo kiosco DUI + ATUS |
| [TRACKING-F0.md](TRACKING-F0.md) | Estado implementación |
| `atus/Código.js` | API Web App ATUS |
| `src/modules/presencial/api/atusLookup.ts` | Cliente SIAC |

---

## 12. Historial (resumen)

Ver §15. Entrada profunda ATUS: tras régimen temporal §14 y auditoría doc 30.

---

## 13. Relación con auditoría (doc 30)

Antes de ejecutar §8, leer [30-auditoria-estado-sistema.md](30-auditoria-estado-sistema.md): separa lo que el código **ya hace** de lo que los docs/agentes **afirmaban por error** (`colaDestinoId`, stub ATUS, citas “integradas”, fetch doble colas).

---

## 14. Propuesta temporal oficial — sin abrir ATUS al público

**Nombre:** *SIAC Temporal — Registro en ventanilla + BI por BigQuery*  
**Principio de seguridad:** ATUS Web App permanece **solo dominio** (Gobierno de El Salvador). El kiosco ciudadano **nunca** llama a ATUS.  
**Duración:** hasta reestructuración ATUS↔SIAC (proxy autenticado o API controlada).  
**Estado:** propuesta lista para aprobación · pendiente implementación en kiosco.

### 14.1 Qué se garantiza

| Garantía | Cómo |
|----------|------|
| ATUS no es público | Web App: acceso dominio; sin Anyone; sin JSONP desde kiosco |
| Padrón no se consulta desde internet abierto | Lookup kiosco **apagado** (`VITE_ATUS_LOOKUP_ENABLED=N`) |
| Ciudadano obtiene turno | Flujo Registro → reencolar (SIAC/Firestore) |
| Información histórica segura | Sheet ATUS → BigQuery (IAM, no Web App pública) |
| Un solo número de ticket | `reencolarTurno` (ya existe) |

### 14.2 Arquitectura temporal

```text
┌──────────────── ATUS (seguro) ────────────────┐
│  UI Web App — solo usuarios dominio MTPS      │
│  Sheet padrón — solo editores autorizados     │
│  Export nocturno → BigQuery (IAM restringido) │
└───────────────────────────────────────────────┘
              ▲ alta manual (operador)
              │
┌──────────────── SIAC kiosco / ventanilla ─────┐
│  DUI → menú servicio → ticket REG (Firestore)    │
│  Ventanilla REG: registra en ATUS + reencola  │
│  TV / colas: solo Firestore (sin ATUS)        │
└───────────────────────────────────────────────┘
```

### 14.3 Flujo ciudadano (propuesto)

```text
1. Kiosco: identificar DUI (lector o teclado) — obligatorio
2. Kiosco: elegir el SERVICIO que necesita
3. Kiosco: emite ticket a cola «Registro de Usuario»
      · requiereRegistro = true
      · colaDestinoId / servicioDestinoId = servicio elegido
      · mismo código (ej. R-012)
4. Ciudadano espera en Registro
5. Operador (logueado dominio):
      a. Llama R-012
      b. Abre ATUS (UI dominio) → alta / verifica padrón
      c. En SIAC: Reencolar → destino sugerido (servicio del paso 2)
6. Ciudadano mantiene R-012 en la cola del trámite
7. Ventanilla del servicio atiende con el mismo código
```

**Política mientras no hay lookup:** todo ciudadano identificado pasa por Registro (no se distingue “ya en ATUS” vs “nuevo”). Es el precio de no abrir ATUS. Volumen real (~60–80/día nacional; ~35–40 en SS) lo hace viable.

### 14.4 Qué NO hace esta propuesta

- No pone ATUS en Anyone.
- No usa BigQuery en el kiosco (solo BI).
- No alta automática desde el kiosco.
- No consulta el Sheet ATUS desde el navegador ciudadano.

### 14.5 Cambios técnicos mínimos (SIAC)

| # | Cambio | Esfuerzo |
|---|--------|----------|
| 1 | `VITE_ATUS_LOOKUP_ENABLED=N` en prod / piloto | Config |
| 2 | Kiosco: sin bloqueo por ATUS; tras DUI → **menú servicios** | Código |
| 3 | Al elegir servicio → `crearTurno` a cola REG con `requiereRegistro` + `colaDestinoId` + `servicioDestinoId` | Código |
| 4 | Asegurar cola `COLA-SS-REG` (y equivalentes) en sedes piloto | Ops / Config |
| 5 | Ventanilla: reencolar con destino sugerido (ya parcialmente listo) | Capacitación + UI menor si hace falta |
| 6 | Sheet ATUS → BigQuery (job nocturno / Data Transfer) | Ops GCP — paralelo |

### 14.6 Sheet → BigQuery (`mtpssv.mtps_atencion`)

**Sheet ATUS:** `1INJafuqtJoE0YvEP_2jUTUMyeThIEFoAlANAl9PZTa0` · pestaña `dba_DATOS_USUARIO`  
**Patrón:** EXTERNAL TABLE + Scheduled Query (materializa `dim_ciudadano_atus`)  
**Tel:** `TEL_USUARIO` = tel1 · `TELEFONO_USUARIO` = tel2  
**Ops:** [`infra/bigquery/README.md`](../infra/bigquery/README.md) · SQL [`schema.sql`](../infra/bigquery/schema.sql)

Turnos SIAC siguen en Firestore; el cruce `qry_turnos_con_atus` es fase 2 (cuando haya histórico/export de turnos).

### 14.7 Operación en ventanilla (checklist)

1. Llamar turno con `requiereRegistro`.
2. Abrir ATUS (sesión dominio) → buscar DUI → alta si no existe.
3. En SIAC → Reencolar → aceptar destino sugerido (o corregir).
4. Confirmar que el código aparece en espera de la cola destino.
5. No emitir un segundo ticket.

### 14.8 Criterios de salida del temporal

Se abandona este modo cuando exista **una** de:

- Proxy SIAC autenticado (GAS/CF) que consulta ATUS sin Anyone, o  
- API ATUS con token server-side (kiosco → SIAC backend → ATUS), o  
- Caché controlada en Firestore alimentada por job interno (no desde el navegador).

### 14.9 Resumen ejecutivo para aprobación

| Pregunta | Respuesta |
|----------|-----------|
| ¿Se debilita la seguridad de ATUS? | **No** |
| ¿El ciudadano saca turno? | **Sí** — vía Registro + reencolar |
| ¿Queda amarrado al servicio? | **Sí** — `colaDestinoId` desde el menú |
| ¿BigQuery reemplaza ATUS en kiosco? | **No** — solo informes |
| ¿Qué hay que construir ya? | Ajuste kiosco (§14.5 ítems 1–5) + BQ en paralelo |

**Aprobación pedida:** implementar §14.5 ítems 1–5 en el siguiente ciclo de desarrollo.

---

## 16. Análisis de proceso — documento multi-tipo + llave ATUS↔SIAC↔BQ (2026-07-28)

**Origen:** descripción de negocio del flujo kiosco (nomenclatura, tipos ATUS, identificado vs no, REG→reencolar) + llave `tipo+número`.

### 16.1 Proceso narrado (negocio)

```text
Usuario llega al kiosco
  → Ingresa documento
  → SIAC verifica NOMENCLATURA
        ├── Parece DUI (9 dígitos / máscara SV)
        │     → tipo = DUI- (sin pedir botón)
        └── No parece DUI
              → Botones de tipos ATUS: DUI | RES | DCA | PAS
              → Usuario elige tipo + confirma número
  → ¿Documento IDENTIFICADO? (existe en padrón / espejo)
        ├── SÍ → Menú servicios → elige servicio → imprime turno (cola del servicio)
        └── NO → Imprime turno cola «Registro de Usuario»
                  (ideal: ya eligió servicio → colaDestinoId)
                    → Agente llama
                    → Alta / completa en ATUS (UI dominio)
                    → Reencola al servicio solicitado (mismo código)
```

### 16.2 Llave canónica (ATUS = SIAC = BigQuery)

En ATUS la búsqueda real es:

```text
KEY_ATUS = tipoId + idUsuario
ejemplos:  DUI-001234567   RES-A123456   PAS-AB1234567   DCA-…
```

Código ATUS: `buscarUsuario(tipoId, idUsuario)` → `keyAtusParaBuscar = tipoId + idUsuario`  
UI ATUS (`atuSist.html`): `DUI-` | `RES-` | `DCA-` | `PAS-`.

| Sistema | Campo propuesto | Valor ejemplo |
|---------|-----------------|---------------|
| ATUS Sheet | `KEY_ATUS` | `DUI-001234567` |
| SIAC turno (Firestore) | `ciudadanoKeyAtus` (+ desglose) | mismo |
| SIAC turno | `ciudadanoTipoDoc` | `DUI-` |
| SIAC turno | `ciudadanoDocNorm` | `001234567` |
| BigQuery | `key_atus` / `tipo_doc` + `doc_norm` | mismo |

**Cruce BQ↔SIAC:** `JOIN ON key_atus` (o `tipo_doc || doc_norm`).  
Listas SIAC ya prevén tipos en `TIPOS_DOC` (DUI, PAS, RES, DCA) — alinear códigos a prefijos ATUS con guion (`DUI-` vs `DUI`).

### 16.3 Nomenclatura (paso local, sin ATUS)

| Entrada | Heurística sugerida | Acción UI |
|---------|---------------------|-----------|
| 9 dígitos (con/sin guion) o PDF417 DUI SV | Tipo **DUI-** | No mostrar botones; ir a identificación |
| Menos/más dígitos, letras, pasaporte… | No DUI | Mostrar botones **DUI / Residencia / DCA / Pasaporte** |
| Usuario corrige | Puede forzar otro tipo aunque parezca DUI | Botón «Otro documento» |

Esto **no requiere** abrir ATUS: es validación de formato en el kiosco.

### 16.4 Qué significa «identificado» (crítico)

| Interpretación | ¿Factible sin ATUS público? | Notas |
|----------------|:---------------------------:|-------|
| A) Encontrado en padrón ATUS en vivo | Solo con proxy/API segura | No con Web App dominio + llamada desde navegador |
| B) Encontrado en **espejo** SIAC (Sheet keys / BQ export / caché FS) | **Sí** | Job nocturno o GAS SIAC lee solo `KEY_ATUS`+nombre |
| C) Solo “tipo+número bien formados” | Sí, pero **no** es padrón | Todos pasarían como “identificados” → saltan REG (malo) |

**Recomendación:** en temporal, «identificado» = hit en **espejo de llaves** (no Web App ATUS pública). Si no hay espejo aún → tratar **todos como no identificados** → REG + reencolar (propuesta §14), hasta tener espejo.

### 16.5 Dos ramas — diseño objetivo vs huecos actuales

| Paso | Objetivo (tu proceso) | SIAC hoy | Gap |
|------|----------------------|----------|-----|
| Multi-tipo doc | Botones RES/DCA/PAS | Solo DUI | UI + tipos en turno |
| Llave tipo+número | `ciudadanoKeyAtus` | Solo `ciudadanoDui` | Modelo turno + UI ventanilla |
| Identificado → menú → turno servicio | Directo a cola servicio | Requiere lookup ATUS (bloqueado dominio) | Espejo o proxy |
| No identificado → REG → ATUS → reencolar servicio | Mismo código + destino | REG sin `colaDestinoId`; menú no previo | Menú servicio **antes** de REG **o** captura destino |
| BQ vínculo | `key_atus` | No modelado | Schema BQ + campos SIAC |

**Orden UX recomendado (une tu proceso + destino claro):**

```text
DUI/tipo+número → (opcional: check espejo)
  → Menú SERVICIO siempre
  → Si identificado: turno en cola del servicio
  → Si no: turno en REG con colaDestinoId = ese servicio
```

Así “el servicio solicitado” **siempre** está en el ticket para el agente.

### 16.6 Compatibilidad con seguridad ATUS (sin Anyone)

```text
                    ┌─ ATUS UI (dominio) — alta manual REG
Sheet ATUS ─────────┤
                    └─ Export llaves (noche) → BQ y/o espejo SIAC
                                              │
Kiosco ──formato──► ¿hit espejo KEY_ATUS? ────┤
                    sí → turno servicio        │
                    no → turno REG + destino ──┘
```

- El kiosco **no** llama a `script.google.com` ATUS.
- El operador **sí** usa ATUS dominio para el alta.
- BQ recibe la misma llave para cruzar turnos SIAC ↔ visitas ATUS.

### 16.7 Campos en SIAC (implementados 2026-07-28)

| Campo | Tipo | Uso |
|-------|------|-----|
| `ciudadanoTipoDoc` | `DUI-` \| `RES-` \| `DCA-` \| `PAS-` | Nomenclatura |
| `ciudadanoDocNorm` | string | Número normalizado |
| `ciudadanoKeyAtus` | string | `tipo+número` — **llave de cruce** |
| `ciudadanoDui` | opcional | Compat si tipo=`DUI-` |
| `colaDestinoId` / `servicioDestinoId` | ya existían | Rellenados en rama REG desde el menú |

### 16.8 Veredicto

| Aspecto | Evaluación |
|---------|------------|
| Proceso de negocio | **Sólido** y alineado a ATUS real (`KEY_ATUS`) |
| Multi-documento | **Implementado** en kiosco (botones DUI/RES/DCA/PAS + nomenclatura) |
| REG → reencolar | **Implementado** con `colaDestinoId` desde menú |
| Llave compartida SIAC/BQ | **Campos en turno + pipeline BQ listos** (`infra/bigquery` · `ExportBq.js`) |
| Identificación en vivo vía Web App ATUS | **No** mientras sea dominio-only |
| Espejo KEY_ATUS (`atusEspejo` Firestore) | **Implementado** — GAS `SyncEspejoAtus.js` + `VITE_ATUS_ESPEJO_ENABLED=S` |
| Camino sin espejo | Todos a REG + reencolar (`VITE_ATUS_ESPEJO_ENABLED=N`) |

**BQ = BI** (`dim_ciudadano_atus`). **Espejo FS = identificación kiosko.** No son el mismo canal.

**No contradice** la propuesta §14: la extiende con tipos de documento y llave canónica para BigQuery.

**Ops BQ:** ver [`infra/bigquery/README.md`](../infra/bigquery/README.md) y §14.6.  
**Ops espejo:** `gas/atus/SyncEspejoAtus.js` · menú SIAC · trigger 03:00 · `firebase deploy --only firestore:rules`.
