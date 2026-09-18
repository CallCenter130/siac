# Manual — Informe mensual Call Center → Looker Studio

**Tipo:** Usuario / analítica  
**Fuente Sheet:** `DB_InformeCCSIAC`  
**PDF de referencia:** `Call_Center_-_Informe_Semanal.pdf` (título: INFORME MENSUAL)  
**Última actualización:** 2026-09-17  

---

## 1. Objetivo

Replicar gráficamente el tablero **CALL CENTER INFORME MENSUAL** (tablas SEXO × categoría) en **Looker Studio** (antes Google Data Studio), alimentado por la hoja Google Sheet `DB_InformeCCSIAC`.

Secciones del PDF:

| Sección PDF | Filtro / dimensión | Filas (ejemplos) |
|-------------|--------------------|------------------|
| Gestión | `canalGrupo` + `esGestionCanal=S` | Llamadas atendidas, Correos atendidos |
| Conmutador | `esConmutador=S` | CONMUTADOR |
| Asesorías | `esAsesoria=S` + `categoriaAsesoria` | Asesoría por despido…, Otras asesorías |
| Sector económico | `esInspeccion=S` + `sectorEmpresa` | AGRICULTURA, COMERCIO… |
| Clasificación empresa | `esInspeccion=S` + `clasificacionEmpresa` | MICRO EMPRESA… |
| Solicitudes de inspección | `esInspeccion=S` + `categoriaInspeccion` | Adeudo de salarios… |
| Quejas | `esQuejas=S` | BUZON DE QUEJAS |

En todas: columnas **HOMBRE / MUJER / Total** = pivote de `sexoLabel` + métrica `SUM(ticket)` (o `COUNT`).

Filtros globales del PDF:

- Rango de fechas → `fecha_sv` (o `periodo` = `yyyy-MM`)
- **COLABORADOR** → `agenteNombre`

---

## 2. Cómo llenar `DB_InformeCCSIAC`

### 2.1 Menú del Sheet (script vinculado)

El menú **no** viene de la biblioteca sola. El proyecto **«SIAC menu DB_DatosSIAC»**
tiene un `Code.gs` local: hay que pegar la versión reducida (solo informes + triggers):

[`docs/gas-bound/DB_DatosSIAC_Code.gs`](../../gas-bound/DB_DatosSIAC_Code.gs)

1. Sheet → Extensiones → Apps Script (proyecto del Sheet, no el SIAC grande).  
2. Biblioteca **Siac** en versión **≥ 29** (o Head) → Guardar.  
3. Reemplazar todo `Code.gs` por el contenido de `DB_DatosSIAC_Code.gs`.  
4. Guardar → recargar el Sheet → menú SIAC con 7 ítems.

### 2.2 Acciones del menú

En el Spreadsheet SIAC (menú **SIAC** reducido):

1. **Export gestiones CC → Drive** — semanal → hoja `DB_DatosCCSIAC`.  
2. **Export informe mensual CC (mes ant. / mes actual)** → hoja `DB_InformeCCSIAC`.  
3. **Instalar trigger…** — productividad (jue), gestiones (jue), mensual (día 1).

Misma lógica que el semanal (`DB_DatosCCSIAC`), pero el mensual:

- Destino: hoja **`DB_InformeCCSIAC`**
- Reemplaza las filas del `periodo` exportado (no duplica el mes)
- Añade columnas Looker (`sexoLabel`, `canalGrupo`, `ticket`, flags `es*`, etc.)

CSV equivalente (opcional): `npm run export:datastudio` → `export/ds_informe_cc_mensual.csv`.

---

## 3. Conectar Looker Studio

1. [Looker Studio](https://lookerstudio.google.com) → **Crear** → **Informe**.  
2. Fuente: **Google Hojas de cálculo** → spreadsheet SIAC → hoja `DB_InformeCCSIAC`.  
3. Tipo de fecha: marcar `fecha_sv` como **Fecha**.  
4. Controles:
   - Control de fechas sobre `fecha_sv`
   - Lista desplegable **COLABORADOR** sobre `agenteNombre` (opción “todos”)

---

## 4. Condiciones / campos calculados (recomendados)

En Looker, crear campos calculados si hace falta normalizar etiquetas del PDF:

```text
sexoLabel_pdf = sexoLabel   // ya viene HOMBRE | MUJER | SIN DATO

/* Gestión */
INCLUDE_GESTION = esGestionCanal = "S"

/* Conmutador — etiqueta de fila */
FILA_CONMUTADOR = CASE
  WHEN esConmutador = "S" THEN "CONMUTADOR"
  ELSE NULL
END

/* Quejas */
FILA_QUEJAS = CASE
  WHEN esQuejas = "S" THEN "BUZON DE QUEJAS"
  ELSE NULL
END
```

Métrica única en todos los cuadros: **`ticket`** (siempre 1) → **Suma** (equivale a contar gestiones).

---

## 5. Recetas de gráficos (como el PDF)

Cada bloque = **Tabla dinámica**:

| Configuración | Valor |
|---------------|--------|
| Dimensión de fila | Ver tabla §1 |
| Columnas | `sexoLabel` (solo HOMBRE y MUJER; excluir SIN DATO o mostrar aparte) |
| Métrica | `SUM(ticket)` |
| Totales | Mostrar totales de fila y columna |
| Filtro del gráfico | Flag `es*` correspondiente |

Orden sugerido de páginas o secciones en el informe:

1. Título “CALL CENTER INFORME MENSUAL” + logo  
2. Controles fecha + colaborador  
3. Tabla Gestión  
4. Tabla Conmutador  
5. Tabla Asesorías (ordenar `categoriaAsesoria` A→Z)  
6. Tabla Sector económico  
7. Tabla Clasificación empresa  
8. Tabla Solicitudes de inspección  
9. Tabla Quejas  

---

## 6. Columnas clave en la hoja

| Columna | Uso |
|---------|-----|
| `fecha_sv` / `periodo` / `anio` / `mes` / `mesNombre` | Tiempo |
| `agenteNombre` | Filtro COLABORADOR |
| `sexo` / `sexoLabel` | H / M → HOMBRE / MUJER |
| `canal` / `canalGrupo` | Gestión |
| `tipoServicio` | Conmutador / Asesoría / Inspección / Quejas |
| `motivos` / `motivoPrincipal` / `categoriaAsesoria` / `categoriaInspeccion` | Filas de asesoría e inspección |
| `sectorEmpresa` / `clasificacionEmpresa` | Sector y clasificación |
| `esConmutador` … `esGestionCanal` | Filtros de sección |
| `ticket` | Métrica (=1) |

---

## 7. Checklist de validación

- [ ] Exportar mes de prueba (menú SIAC).  
- [ ] Verificar hoja `DB_InformeCCSIAC` con encabezados y `ticket=1`.  
- [ ] Looker: filtro colaborador reduce totales.  
- [ ] Tabla Gestión: solo “Llamadas atendidas” / “Correos atendidos”.  
- [ ] Totales HOMBRE+MUJER ≈ PDF de referencia (misma ventana y mismos agentes).  

---

## Historial

| Fecha | Cambio |
|-------|--------|
| 2026-09-17 | Alta pipeline `DB_InformeCCSIAC` + recetas Looker alineadas al PDF mensual |
