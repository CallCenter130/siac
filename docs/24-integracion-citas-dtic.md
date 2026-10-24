# 24 — Integración citas DTIC → SIAC (contrato + diseño)

**Fecha:** 2026-07-25  
**Estado:** Condiciones listas · kiosco permanece **espontáneo** hasta flag de activación  
**Origen comprobante:** Sistema de Gestión de Citas (MTPS / DTIC)  
**Decisión de almacenamiento SIAC:** temporal diario en **Google Sheet** (no Firestore caliente)

---

## 1. Objetivo

1. Entregar a **DTIC** la estructura de consulta / extracto diario que SIAC necesita.  
2. En SIAC, tener **lista** la lógica: cuando lleguen datos, el kiosco pase de “solo espontáneo” a “detecta cita”.  
3. Evitar lecturas/escrituras innecesarias a Firestore: el espejo operativo del día vive en Sheet.

---

## 2. Análisis del comprobante (campos observados)

Ejemplo de voucher ciudadano (Sistema de Gestión de Citas):

### 2.1 Datos generales (persona)

| Campo en voucher | Uso en SIAC | Obligatorio lookup |
|------------------|-------------|-------------------|
| Nombre completo | Mostrar / auditar (no clave) | No |
| Documento (DUI) | **Clave de búsqueda** en kiosco | **Sí** |
| Otra característica | Accesibilidad / prioridad (futuro) | No |
| Género | Opcional / demografía | No |

### 2.2 Datos de la cita

| Campo en voucher | Ejemplo | Uso en SIAC |
|------------------|---------|-------------|
| Código | `CITA-EJEMPLO-0001` | `citaCodigo` — id externo único |
| Fecha de la cita | `15/01/2026` | Filtro día (`fechaCita`) |
| Hora (rango) | `09:00 a. m. - 09:30 a. m.` | Ventana programada |
| Tu cita inicia a | `09:00:00` | **Inicio** para gracia y orden |
| Detalle / Servicio | Texto trámite | Mapear → `servicioId` SIAC |
| Dependencia | `DGPS` | Mapear → unidad / dirección |
| Sección | Depto. Seguridad e Higiene… | Apoyo mapeo fino |
| Departamento | `SAN SALVADOR` | Apoyo sede |
| Distrito | `SAN SALVADOR` | Apoyo sede |
| Dirección física | Alameda Juan Pablo II… | Validar sede / mostrar |

### 2.3 Reglas de negocio del voucher (impresas)

| Regla | Interpretación SIAC |
|-------|---------------------|
| Presentarse **10 min antes** | Ventana de admisión temprana: `iniciaAt - 10 min` |
| Tolerancia **10 min después** de la hora; luego el espacio se libera | Ventana tardía: `iniciaAt + 10 min` → fuera de ventana puede caer a espontáneo u otro flujo |
| Código de barras / QR en voucher | Ideal: kiosco lee `citaCodigo` además de DUI (fase 2) |

---

## 3. Contrato para DTIC (qué deben poner a disposición)

### 3.1 Preferencia de entrega (en orden)

| Prioridad | Mecanismo | Por qué |
|-----------|-----------|---------|
| **1** | Extracto / vista SQL o API **por fecha** → job SIAC carga Sheet del día | Una carga batch; kiosco no pega a DB DTIC |
| **2** | Archivo CSV/JSON diario en carpeta acordada (SFTP/Drive DTIC) | Mismo patrón, sin API |
| **3** | API consulta puntual `dui + fecha` | Más acoplamiento y latencia; solo si (1)(2) no existen |

**No** se pide a DTIC escribir en Firestore SIAC.

### 3.2 Columnas mínimas del extracto diario

Nombre sugerido del dataset: `VW_SIAC_CITAS_DIA` o archivo `citas_YYYY-MM-DD.csv`.

| Columna | Tipo | Ejemplo | Notas |
|---------|------|---------|-------|
| `cita_codigo` | string | `CITA-EJEMPLO-0001` | PK lógica externa |
| `documento` | string | `00000000-0` | DUI normalizado (con guión) |
| `documento_norm` | string | `000000000` | Solo dígitos (facilita match) |
| `nombre_completo` | string | … | |
| `genero` | string | `HOMBRE` | Nullable |
| `otra_caracteristica` | string | `NINGUNA` | Nullable |
| `fecha_cita` | date | `2026-01-15` | ISO `YYYY-MM-DD` |
| `hora_inicio` | time/datetime | `09:00:00` | Preferir datetime TZ El Salvador |
| `hora_fin` | time/datetime | `09:30:00` | Nullable si no hay slot |
| `servicio_texto` | string | RECEPCIÓN DE DOCUMENTOS… | Texto origen |
| `detalle_texto` | string | igual o matiz | Nullable |
| `dependencia_codigo` | string | `DGPS` | |
| `seccion_texto` | string | DEPTO. DE SEGURIDAD… | |
| `departamento_geo` | string | `SAN SALVADOR` | |
| `distrito_geo` | string | `SAN SALVADOR` | |
| `direccion_sede` | string | Alameda… | |
| `estado_cita` | string | `PROGRAMADA` / `CANCELADA` / `REPROGRAMADA` / `CUMPLIDA` | Solo filas vigentes del día |
| `actualizado_en` | datetime | | Para idempotencia de carga |

**Filtro del extracto:** `fecha_cita = :hoy` (o rango D-1..D+1 si DTIC prefiere) **y** `estado_cita IN ('PROGRAMADA','REPROGRAMADA')`.

### 3.3 Volumen y SLA estimados (para DTIC)

| Tema | Condición SIAC |
|------|----------------|
| Frecuencia de refresco | Ideal: **1 vez antes de apertura** + opcional cada 30–60 min |
| Ventana de datos | Día operativo America/El_Salvador |
| Latencia aceptable | Carga batch ≤ 5 min; no consulta por ticket en caliente a DTIC |
| PII | DUI + nombre: acceso restringido Sheet SIAC (misma política Drive SIAC) |

### 3.4 Texto corto para enviar a DTIC

> **Estado (2026-07-25):** envío a DTIC **diferido a la semana del 2026-07-28** — ver `TRACKING-F0.md` recordatorios. No bloquea F0.4.

> SIAC requiere un extracto diario (vista o CSV) de citas vigentes del día con las columnas de la §3.2, filtrado por fecha y estado PROGRAMADA/REPROGRAMADA. SIAC cargará ese extracto a un Google Sheet operativo y no consultará la BD de citas en cada atención de kiosco. Clave de cruce: documento (DUI) + fecha + (opcional) código de cita.

---

## 4. Diseño SIAC — Sheet temporal (viable y aplicado)

### 4.1 Por qué Sheet y no Firestore para el temporal

| | Sheet diario | Firestore `citas/{id}` |
|--|--------------|-------------------------|
| Carga batch DTIC | Natural (CSV → Sheet / GAS) | Miles de writes/día |
| Lookup kiosco | GAS `buscarCitaPorDui` 1 lectura Sheet cacheable | Lecturas FS por cada DUI |
| PII / retención | Borrar/archivar hoja del día a `08_BACKUP` | Más reglas y retención FS |
| Costo / cuota | Alineado a arquitectura SIAC (docs 12, 18) | Innecesario para dato “del día” |

Firestore solo guarda en el **turno** el resultado: `origenLlegada`, `citaCodigo`, timestamps — no el padrón completo de citas.

### 4.2 Libro / hoja

| Elemento | Valor |
|----------|--------|
| Libro | `SIAC_CITAS_DIA` (carpeta `02_LISTAS` o `03_HISTORICOS`) |
| Hoja activa | `CITAS_HOY` |
| Hoja mapa | `MAP_DEPENDENCIA_SEDE` (dependencia/sección → `sedeId` SIAC) |
| Hoja mapa | `MAP_SERVICIO_CITAS` (texto/código DTIC → `servicioId` SIAC) |
| Property | `ID_FILE_CITAS_DIA` en CONFIG |
| Flag | `CITAS_LOOKUP_ENABLED` = `N` hasta primera carga real |

Plantilla CSV: [`../infra/drive-templates/SIAC_CITAS_DIA.csv`](../infra/drive-templates/SIAC_CITAS_DIA.csv)

### 4.3 Columnas hoja `CITAS_HOY` (espejo SIAC)

Misma §3.2 + columnas SIAC:

| Columna extra | Uso |
|--------------|-----|
| `sedeId` | Resuelto por mapa (ej. `SS-CENTRAL`) |
| `servicioId` | Resuelto por mapa (nullable hasta mapear) |
| `ventanaInicio` | `hora_inicio - 10 min` (calculado al cargar) |
| `ventanaFin` | `hora_inicio + 10 min` (gracia del voucher) |
| `matchKey` | `documento_norm` + `|` + `fecha_cita` |
| `cargadoEn` | Timestamp carga SIAC |

### 4.4 Flag de activación (“espontáneo” → “tiene cita”)

```text
CITAS_LOOKUP_ENABLED != 'S'
  → kiosco siempre origenLlegada = ESPONTANEO
  → no lee CITAS_HOY

CITAS_LOOKUP_ENABLED = 'S'  (y hay filas del día)
  → tras DUI: buscarCitaPorDui(dui, sedeId, now)
  → hit en ventana → origenLlegada = CITA + citaCodigo
  → miss / fuera de ventana / cancelada → ESPONTANEO
```

Así el código de match puede existir **antes** de que DTIC entregue datos; el comportamiento ciudadano no cambia hasta el flag.

---

## 5. Algoritmo de match (kiosco / ventanilla)

```text
entrada: duiRaw, sedeId, now (TZ El Salvador)

1. Si CITAS_LOOKUP_ENABLED != S → return { origen: ESPONTANEO }

2. duiNorm = solo dígitos(duiRaw)
3. Filas = CITAS_HOY where documento_norm == duiNorm
                 AND fecha_cita == hoy
                 AND estado_cita in (PROGRAMADA, REPROGRAMADA)
                 AND (sedeId vacío o sedeId == sede del kiosco)

4. Si 0 filas → ESPONTANEO

5. Elegir mejor fila:
   - Preferir now ∈ [ventanaInicio, ventanaFin]
   - Si varias: la de hora_inicio más cercana a now
   - Si ninguna en ventana pero hay cita hoy: 
       política A (default): ESPONTANEO + aviso “fuera de hora de cita”
       política B (configurable): aún CITA con flag fueraDeVentana=true

6. return {
     origen: CITA,
     citaCodigo,
     servicioId (si mapeado),
     dependenciaCodigo,
     horaInicio,
     enVentana: boolean
   }
```

**QR del voucher (fase 2):** si el kiosco lee `cita_codigo`, match directo por código + validar DUI coincide (anti fraude).

---

## 6. Campos en turno Firestore (solo resultado)

Al crear turno (F05):

```ts
origenLlegada: 'CITA' | 'ESPONTANEO'
citaCodigo?: string          // CITA-EJEMPLO-0001
citaEnVentana?: boolean
citaDependencia?: string     // DGPS
// NO copiar padrón completo ni nombre si no hace falta
```

No hay colección `citas` caliente en F0.

---

## 7. Jobs / responsabilidades

| Quién | Qué |
|-------|-----|
| DTIC | Publica vista/CSV del día |
| GAS SIAC `cargarCitasDiaDesdeDtic()` | Descarga/parsea → limpia `CITAS_HOY` → escribe filas → calcula ventanas → set `CITAS_LOOKUP_ENABLED=S` si filas>0 |
| GAS `buscarCitaPorDui` | Lookup para kiosco (vía webapp o bridge) |
| Operación | Mapeos dependencia/servicio en hojas MAP_* |
| Backup | Archivar hoja del día a `08_BACKUP/citas/YYYY-MM-DD` |

---

## 8. Seguridad y privacidad

- Sheet solo en Drive SIAC; editores = rol catálogo / ROOT.  
- Kiosco no descarga la hoja completa al navegador: lookup **server-side** (GAS).  
- Logs: registrar `citaCodigo` + DUI enmascarado (`****0000-0`), no nombre completo innecesario.  
- Retención: no acumular meses de PII en `CITAS_HOY`; archivar y vaciar.

---

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|--------|------------|
| Textos de servicio DTIC ≠ catálogo SIAC | Hoja `MAP_SERVICIO_CITAS`; si no hay mapa, cita válida pero menú manual |
| Misma persona con 2 citas el mismo día | Regla “más cercana a now” |
| Sede mal mapeada (DGPS siempre SS) | `MAP_DEPENDENCIA_SEDE` + override por dirección física |
| DTIC retrasa el extracto | Flag off → espontáneo; alerta en LOGS |
| Gracia 10 min mal interpretada | Documentar: ventana = ±10 min desde `hora_inicio` (no desde hora_fin) |

---

## 10. Viabilidad — veredicto

| Pregunta | Respuesta |
|----------|-----------|
| ¿Es viable Sheet diario? | **Sí** — alineado a SIAC |
| ¿Se puede dejar listo sin DTIC? | **Sí** — tipos + plantilla + stub + flag `N` |
| ¿Firestore para el padrón del día? | **No recomendado** |
| ¿Kiosco cambia solo? | Cuando `CITAS_LOOKUP_ENABLED=S` y hay carga |

**Aplicado en repo:** este doc, plantilla CSV, types TS, stub GAS `CitasLookup.js`, flag en semillas CONFIG.

---

## 11. Checklist entrega a DTIC

- [ ] Enviar §3 (columnas + filtro + SLA)  
- [ ] Acordar canal (vista / CSV / API)  
- [ ] Acordar horario primera carga del día  
- [ ] Probar 1 día con datos reales en `CITAS_HOY`  
- [ ] Completar mapas dependencia → `sedeId` y servicio  
- [ ] Poner `CITAS_LOOKUP_ENABLED=S`  
- [ ] UAT kiosco: DUI con cita en ventana → turno CITA; sin cita → ESPONTANEO  

---

## 12. Relacionado

- [23-modelo-sedes-colas-servicios.md](23-modelo-sedes-colas-servicios.md) §7.1  
- [18-infraestructura-siac.md](18-infraestructura-siac.md)  
- [12-firestore-lecturas-minimo-cero.md](12-firestore-lecturas-minimo-cero.md)  
- Plantilla: `infra/drive-templates/SIAC_CITAS_DIA.csv`  
- GAS: `gas/siac/CitasLookup.js`
