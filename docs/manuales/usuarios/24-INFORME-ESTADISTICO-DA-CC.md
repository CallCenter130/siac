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
| Sexo | `HOMBRE` / `MUJER`; sin dato no suma en columnas H/M del Excel (sí en total interno) |
| Asesorías multi-motivo | Si `motivos` trae `A \| B`, suma 1 en cada categoría; el total de asesorías (n°29) cuenta 1 por gestión |
| Inspección | Igual con motivos que justifican; excluye «Denuncia anónima» / «Inspección especial» del desglose de causas |
| Canal | Llamadas / Correos / Grabaciones / Conmutador según `canal` y `tipoServicio` |

## 4. Relación con Looker

El export consolidado `DB_InformeCCSIAC` (manual 19) puede seguir existiendo para analítica, pero **el entregable oficial DA es este Excel** desde Supervisión o desde el Sheet.
