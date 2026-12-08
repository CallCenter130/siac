# Manual — Informe estadístico DA Call Center (Excel)

**Tipo:** Usuario / supervisión  
**Fuente:** gestiones SIAC (`origen: CALLCENTER`) · misma estructura que `DB_DatosCCSIAC`  
**Formato:** Excel Dirección Administrativa (cuadros 1–5, Hombres/Mujeres)  
**Última actualización:** 2026-11-06  

---

## 1. Objetivo

Generar el **INFORME ESTADÍSTICO DA-CALL CENTER** desde SIAC, sin depender de Looker Studio.

## 2. Dónde generarlo

### SIAC (recomendado)

1. **Supervisión → Call Center → Informe estadístico DA**
2. Elegir **mes** y **año**
3. **Descargar Excel DA**

Lee Firestore (gestiones del mes por `fechaSv`) y descarga el `.xlsx` con membrete DA.

### Google Sheet (opcional)

En el spreadsheet de captura (`DB_DatosCCSIAC`), menú **SIAC**:

- **Informe estadístico DA ← DB_DatosCCSIAC (mes ant.)**
- **Informe estadístico DA ← DB_DatosCCSIAC (mes actual)**

Crea/actualiza la hoja `Informe_DA_YYYY-MM` en el mismo archivo.  
Requiere biblioteca **Siac** con el archivo `InformeCcEstadisticoDa.js` desplegado, y wrappers en el Code.gs del Sheet (`docs/gas-bound/DB_DatosSIAC_Code.gs`).

## 3. Condiciones de conteo

| Regla | Detalle |
|-------|---------|
| Sexo | `HOMBRE` / `MUJER`. Sin dato se reparte equitativamente entre H y M (impar → Mujeres) para que H+M = TOTAL en cada fila y columna |
| Asesorías multi-motivo | Si `motivos` trae `A \| B`, suma 1 en cada categoría; el total de asesorías (n°29) cuenta 1 por gestión |
| Inspección (cuadros 3–5) | Cada solicitud cuenta **1** en sector, **1** en tamaño y **1** en el total de solicitudes (n°62). Totales 34 = Σ30–33, 40 = Σ35–39 y 34 = 40 = 62. En Cuadro 5 (filas 41–61), si `motivos` trae `A \| B`, suma 1 en cada categoría distinta, como en asesorías; esas filas pueden sumar más que 62. Sector vacío → Servicios; clasificación vacía → Emprendedurismo. Excluye «Denuncia anónima» / «Inspección especial»; sin motivos → «Otras causas» |
| Canal | Llamadas / Correos / Grabaciones / Conmutador según `canal` y `tipoServicio` |

## 3.1 Cuadro Eficiencia (PBX)

Fuente: Sheet PBX → hoja `tbl_transacciones`.  
ID del Sheet: **Mantenimiento → CONFIG → Config operativa SIAC → «ID Sheet PBX · tbl_transacciones»** (`configOperativo/current.idFileTransaccionesCc`). El GAS lo lee de Firestore (ya no hace falta Script Property).

Fórmula por mes (y Total del año):

```
(COUNTIF(evento = "COMPLETADA") / COUNT(filas del mes) × 0,0834) × 100
```

Se escribe al final de la hoja `Informe_DA_YYYY-MM` y se muestra en **SICAP → Supervisión → Informe estadístico DA**.

## 4. Relación con Looker

El export consolidado `DB_InformeCCSIAC` (manual 19) puede seguir existiendo para analítica, pero **el entregable oficial DA es este Excel** desde Supervisión o desde el Sheet.

## 5. SICAP

**Supervisión → Informe estadístico DA** (permiso `SUP_REPORTES`). Llama a SIAC (`informeEstadisticoDaSicap`) y descarga CSV + enlace a la hoja.
