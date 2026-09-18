# Manual — Informe mensual Call Center → Looker Studio

**Tipo:** Usuario / analítica  
**Fuente Sheet:** `DB_InformeCCSIAC` (**consolidado**, no detalle)  
**PDF de referencia:** `Call_Center_-_Informe_Semanal.pdf` (título: INFORME MENSUAL)  
**Última actualización:** 2026-09-17  

---

## 1. Objetivo

Replicar el tablero **CALL CENTER INFORME MENSUAL** en Looker Studio.  
El export **ya consolida** en el servidor (GAS): pocas filas = sección × categoría × colaborador × conteos HOMBRE/MUJER.

| `seccion` | `categoria` (texto **exacto** del PDF) |
|-----------|------------------------------------------|
| `GESTION` | Llamadas atendidas, Correos atendidos |
| `CONMUTADOR` | **Excepción:** tipo de llamada (`NO CONTESTA`, …) |
| `ASESORIA` | Asesoría por despido injustificado… / Otras asesorías |
| `SECTOR_ECONOMICO` | AGRICULTURA, COMERCIO, INDUSTRIA, SERVICIO |
| `CLASIFICACION_EMPRESA` | EMPRENDEDURISMO, GRAN EMPESA, … (ortografía del PDF) |
| `SOLICITUD_INSPECCION` | Accidete de Trabajo, Acosos sexual, Otras causas, … |
| `QUEJAS` | BUZON DE QUEJAS |

Columnas de métrica: `hombre`, `mujer`, `sinDato`, `total`.  
Filtro COLABORADOR: `agenteNombre`. Tiempo: `periodo` / `fecha` implícita del mes.

El detalle fila-a-fila sigue en **`DB_DatosCCSIAC`** (export semanal), no en el mensual.

---

## 2. Cómo llenar `DB_InformeCCSIAC`

### 2.1 Menú del Sheet (script vinculado)

Pegar menú reducido: [`docs/gas-bound/DB_DatosSIAC_Code.gs`](../../gas-bound/DB_DatosSIAC_Code.gs)

1. Biblioteca **Siac** ≥ versión con consolidado (tras el fix) o **Head**.  
2. **Export informe mensual CC (mes ant. / mes actual)**.  
3. Debe crear/actualizar hoja `DB_InformeCCSIAC` con ~decenas/cientos de filas (no miles).

### 2.2 Triggers

- Productividad / gestiones semanales → `DB_DatosCCSIAC` (detalle).  
- Informe mensual (día 1) → `DB_InformeCCSIAC` (consolidado PDF).

---

## 3. Conectar Looker Studio

1. Fuente: hoja `DB_InformeCCSIAC`.  
2. Controles: `periodo` (o filtro por `anio`/`mes`) + `agenteNombre`.  
3. Por cada sección del PDF:  
   - Filtro `seccion` = GESTION / CONMUTADOR / …  
   - Dimensión fila: `categoria`  
   - Métricas: `SUM(hombre)`, `SUM(mujer)`, `SUM(total)`  
   - Si filtra un colaborador, los SUM se reducen solos.

---

## 4. Columnas de la hoja

| Columna | Uso |
|---------|-----|
| `periodo` | `yyyy-MM` |
| `anio` / `mes` / `mesNombre` | Tiempo |
| `seccion` | Bloque del PDF |
| `categoria` | Fila del cuadro (**un valor por motivo**; multi-motivo = varias filas) |
| `agenteNombre` / `agenteEmail` | Filtro COLABORADOR |
| `hombre` / `mujer` / `sinDato` / `total` | Conteos |
| `generadoEn` | Auditoría del export |

---

## 5. Checklist

- [ ] Export mensual → pocas filas consolidadas (no ~2500 de detalle).  
- [ ] Encabezados: `seccion`, `categoria`, `hombre`, `mujer`, `total`.  
- [ ] Looker: 7 tablas filtradas por `seccion`.  
- [ ] Filtro colaborador reduce totales.

---

## Historial

| Fecha | Cambio |
|-------|--------|
| 2026-09-17 | Alta pipeline |
| 2026-09-17 | Cambio a **consolidado PDF** (deja de volcar gestiones sueltas) |
