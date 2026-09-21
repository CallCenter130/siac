# Manual de Usuario — Datos DataStudio

**Tipo:** Usuario  
**Módulo:** Call Center · Buzones · Informes  
**Audiencia:** SUPERVISOR_CC, ADMINISTRADOR, analítica / TI operativa  
**Versión:** 1.0  
**Estado:** Vigente  
**Última actualización:** 2026-09-03  

> Exporta gestiones de Call Center y movimiento de buzones a CSV para Excel / Google Sheets / **Looker Studio** (antes Google Data Studio).

**Tablero en vivo (SIAC):** menú **Supervisión → Call Center → Tablero** (`SUPERVISOR_CC` / `JEFE_CC` / `ADMIN` / `ROOT`). También **Agente activo** y **Productividad** CC. Looker Studio queda para informes históricos. **No** use el HTML «HERRAMIENTAS CC-130» con refresh Looker cada 50 s.

---

## 1. ¿Para qué sirve?

Generar los archivos que alimentan los tableros gerenciales del canal 130, por ejemplo:

| Tablero / gráfico | Fuente CSV |
|-------------------|------------|
| Gestión por día | `ds_gestiones_cc.csv` → `fecha_sv` |
| Gestión por hora | `ds_gestiones_cc.csv` → `hora_entero` |
| Gestión por tipo de asesoría | `ds_gestiones_cc.csv` → `tipoServicio` |
| Gestión por sexo | `ds_gestiones_cc.csv` → `sexo` |
| Gestión por canal de contacto | `ds_gestiones_cc.csv` → `canal` |
| Productividad por colaborador y día | `ds_productividad.csv` |
| Carga / gestionados / pendientes de buzón | `ds_buzones_dia.csv` |

**Flujo resumido (no es un comando de PowerShell):**

```text
Firestore  →  export-datastudio.mjs  →  CSV  →  Excel / Sheets  →  Looker Studio
```

---

## 2. Quién puede usarla

| Rol | Qué puede hacer |
|-----|-----------------|
| SUPERVISOR_CC / ADMIN | Pedir o ejecutar el export del rango de fechas del informe |
| TI / analítica | Ejecutar el script, subir CSV a Sheets y actualizar Looker Studio |
| AGENTE_CC / CORREO_CC | No ejecuta el export; solo genera los datos al registrar gestiones |

**Requisito técnico:** cuenta de servicio Firebase del proyecto `mtpssv` (JSON de Admin SDK) y Node.js en la carpeta del proyecto `TomaTurno`.

---

## 3. Requisitos previos

### 3.1 Credenciales

1. Abrir [Firebase Console](https://console.firebase.google.com) → proyecto **mtpssv**.  
2. ⚙ Configuración del proyecto → **Cuentas de servicio** → **Generar nueva clave privada**.  
3. Guardar el JSON, por ejemplo:

```text
D:\secrets\mtpssv-firebase-adminsdk-fbsvc-….json
```

> No suba este archivo a Git ni lo comparta por correo.

### 3.2 Carpeta del proyecto

Abrir PowerShell en:

```text
D:\2026\Clientes\mtps\TomaTurno
```

---

## 4. Cómo generar los CSV

Ejecute **un comando por línea** (en PowerShell las variables llevan `$`):

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "D:\secrets\mtpssv-firebase-adminsdk-fbsvc-….json"
$env:DESDE = "2026-08-27"
$env:HASTA = "2026-09-02"
npm run export:datastudio
```

| Variable | Obligatorio | Descripción |
|----------|-------------|-------------|
| `GOOGLE_APPLICATION_CREDENTIALS` | Sí | Ruta absoluta al JSON de la cuenta de servicio |
| `DESDE` | No | Fecha inicio `yyyy-mm-dd` (zona El Salvador). Default: `2026-01-01` |
| `HASTA` | No | Fecha fin inclusiva. Default: hoy |
| `LIMIT` | No | Máximo de gestiones (default `10000`) |

**Salida esperada:**

```text
✓ ds_gestiones_cc.csv
✓ ds_buzones_dia.csv
✓ ds_productividad.csv
```

Archivos en:

```text
D:\2026\Clientes\mtps\TomaTurno\export\
```

Los CSV van en **UTF-8 con BOM** para que Excel abra bien tildes y ñ.

**Script:** `scripts/export-datastudio.mjs` · comando npm: `export:datastudio`.

---

## 5. Archivos generados

### 5.1 `ds_gestiones_cc.csv` — una fila por gestión Call Center

Incluye gestiones con `origen = CALLCENTER` en el rango de fechas.

| Columna | Uso en Looker Studio |
|---------|----------------------|
| `gestionId` | Identificador único |
| `fecha_sv` | Dimensión de fecha (día SV) |
| `hora_sv` | Hora `HH:MM` |
| `hora_entero` | Hora 0–23 (gráfico por hora) |
| `dia_semana` | Lunes…Domingo |
| `agenteEmail` / `agenteNombre` | Colaborador |
| `canal` | LLAMADA ENTRANTE, MEDIOS DIGITALES, etc. |
| `subcanal` | Detalle (buzón / asesoría) |
| `tipoServicio` | ASESORIA, CONMUTADOR, SOLICITUD DE INSPECCION, BUZON DE QUEJAS… |
| `tramiteNombre` / `tramitesCod` | Trámite(s) |
| `motivos` / `motivosCod` | Motivo(s) de consulta 130 |
| `estado` | CERRADA, ABIERTA, EN_PROCESO, DERIVADA_PRESENCIAL… |
| `keyAtus` | Ciudadano |
| `distrito` / `geoId` | Geografía |
| `tieneEmailThread` / `emailThreadId` | Gestión desde buzón Gmail |
| `sexo` | **HOMBRE** / **MUJER** (ver §7) |

### 5.2 `ds_buzones_dia.csv` — una fila por día de buzón

Colección Firestore `ccBuzonDia/{yyyy-mm-dd}`.

| Columna | Significado |
|---------|-------------|
| `fecha` | Día SV |
| `carga_*` | Carga del día (acarreo + nuevos) |
| `acarreo_*` | Pendientes del día anterior |
| `nuevos_*` | Entrada nueva del día |
| `gestionados_*` | Atendidos en SIAC ese día |
| `pendientes_*` | Carga − gestionados |
| `tasa_resolucion_pct` | `% gestionados / carga` |
| `*_asesoria` / `*_buzon` | Desglose Asesoría laboral vs Buzón de sugerencias |

### 5.3 `ds_productividad.csv` — una fila por agente y día

Sirve para la **matriz colaborador × fecha** (totales por persona y por día).

| Columna | Significado |
|---------|-------------|
| `fecha` / `agenteNombre` | Ejes de la matriz |
| `total` | Gestiones del agente ese día |
| `canal_*` | Desglose por canal |
| `estado_*` | Desglose por estado al registrar |

---

## 6. De CSV a Looker Studio

1. Abrir cada CSV en **Excel** (o importar directo a **Google Sheets**).  
2. En Sheets: Archivo → Importar → Subir → reemplazar o crear hoja.  
3. En [Looker Studio](https://lookerstudio.google.com): **Crear** → **Fuente de datos** → **Google Sheets** (o Excel subido a Drive).  
4. Usar `fecha_sv` (o `fecha`) como **dimensión de fecha** para el control de rango.  
5. Ejemplos de gráficos:

| Gráfico | Dimensión | Métrica |
|---------|-----------|---------|
| Gestión por día | `fecha_sv` | Recuento de registros |
| Gestión por hora | `hora_entero` | Recuento |
| Tipo de asesoría | `tipoServicio` | Recuento |
| Sexo | `sexo` | Recuento |
| Canal | `canal` | Recuento |
| Matriz colaboradores | Filas: `agenteNombre` · Columnas: `fecha` · Valores: `total` (tabla dinámica o gráfico de tablas) |

Actualice el rango `DESDE` / `HASTA`, vuelva a exportar y reemplace la hoja o el archivo vinculado.

---

## 7. Columna sexo

El sexo **no se guarda en el documento de la gestión**. Vive en la ficha del ciudadano (`ciudadanos/{keyAtus}`, valores `H` / `M`).

El script:

1. Lee cada gestión y toma su `keyAtus`.  
2. Consulta la ficha del ciudadano.  
3. Escribe **HOMBRE** o **MUJER** en la columna `sexo`.

Al exportar verá un mensaje del tipo:

```text
Fichas con sexo: X de Y ciudadanos
```

Si `X < Y`, algunas gestiones quedan sin sexo (anónimo, TEL-/MAIL- sin ficha completa, o padrón sin el campo). Esas filas salen en blanco.

---

## 8. Qué hacer si algo falla

| Problema | Qué intentar |
|----------|--------------|
| `El término 'Firestore'… no se reconoce` | No pegue el diagrama de flujo; use solo los comandos de la §4 |
| `Falta GOOGLE_APPLICATION_CREDENTIALS` | Asigne `$env:GOOGLE_APPLICATION_CREDENTIALS = "ruta\al.json"` en la misma sesión |
| `Archivo de credenciales no encontrado` | Verifique la ruta real del JSON (no use un nombre de ejemplo `xxxxx`) |
| `sexo` vacío | Regenere con la versión actual del script; revise si el ciudadano tiene `H`/`M` en padrón |
| Pocos días en `ds_buzones_dia.csv` | Solo existen días en que alguien abrió Buzones en SIAC (`ccBuzonDia`) |
| Error de índice Firestore | Avisar a TI; puede faltar un índice compuesto `origen` + `registradoEn` |
| Excel muestra caracteres raros | Abrir el CSV generado (ya tiene BOM); o Datos → Desde texto/CSV → UTF-8 |

---

## 9. Buenas prácticas

- Exporte el mismo rango que usará el tablero (semana, mes).  
- No deje la clave de servicio en Escritorio ni en carpetas sincronizadas públicas.  
- Tras cada export, reemplace o actualice la hoja vinculada a Looker Studio.  
- Para buzones, interprete `pendientes` junto con el inbox de Gmail; el contador SIAC se congela al abrir el día.  
- Cruce productividad (`ds_productividad`) con gestiones detalle si necesita auditar una celda de la matriz.

---

## 10. Relacionados

| Documento | Contenido |
|-----------|-----------|
| [08 — Call Center](08-CALLCENTER.md) | Uso diario del escritorio 130 y buzones |
| [12 — Informes usuario](12-INFORMES-USUARIO.md) | PDF y tableros generales |
| [Técnico 03 — Informes BI](../tecnicos/03-INFORMES-BI.md) | Pipeline BigQuery / Looker a nivel TI |
| Script | `scripts/export-datastudio.mjs` |

---

## 11. Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-09-03 | 1.0 | Manual Datos DataStudio: export CSV CC + buzones, columnas, sexo vía ciudadanos, flujo Looker Studio | Equipo |
| 2026-09-21 | 1.1 | Tablero híbrido SIAC: Looker cada 15 min; no usar HTML legado a 50 s | Equipo |
