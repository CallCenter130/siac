# Manual — Solicitudes de inspección Call Center

**Tipo:** Usuario / supervisión  
**Fuente:** gestiones SIAC (`origen: CALLCENTER`, `tipoServicio` con INSPECCION)  
**Sheet continuidad:** hoja `SolicitudInspeccion` (ID en Mantenimiento → CONFIG)  
**Última actualización:** 2026-11-09  

---

## 1. Objetivo

Listar y dashboardar las **solicitudes de inspección** capturadas en SIAC (incluye anónimas y especiales), con periodo configurable y espejo en Google Sheet para continuidad / Looker.

## 2. Dónde generarlo

1. **Supervisión → Call Center → Solicitudes de inspección**
2. Periodo **Desde / Hasta** (por defecto = **hoy**)
3. **Ver vista previa** → dashboard + detalle
4. Opcional: **Descargar Excel** o **Sincronizar Sheet**

## 3. Universo

- Solo gestiones cuyo **tipo de servicio** contiene `INSPECCION` (p. ej. `SOLICITUD DE INSPECCION`).
- **No** entran asesorías ni trámites `SOL_INSPE` bajo otro tipo.
- Dentro del tipo sí entran **Denuncia anónima** y **Solicitud de inspección especial** (motivos/flags).

## 4. Sheet

- Config: **Mantenimiento → CONFIG → ID Sheet · Solicitudes de inspección**
- Default: libro DGIT / DA acordado; hoja **`SolicitudInspeccion`**
- Sync: reemplaza solo las filas del periodo elegido; conserva el resto de fechas

## 5. Notas

- Sexo vacío se reparte equitativamente H/M (impar → Mujeres) para auditoría.
- `VULNERABLE` sale de `ciudadanos.caracteristica` (a menudo vacío en CC).
- `TICKET` = `casoId` SIAC (formato puede diferir del CRM legado).
- El GAS debe tener permiso de **editor** sobre el Sheet.
