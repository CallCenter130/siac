# Manual — Mantenimiento general

**Módulo:** Mantenimiento general  
**Audiencia:** ADMINISTRADOR, SEDE ADMINISTRADOR  
**Versión:** 0.6  
**Estado:** Borrador  
**Última actualización:** 2026-12-10  

> Completar siguiendo [`_PLANTILLA.md`](_PLANTILLA.md).  
> Capturas: pegar solo URLs del contenedor externo.

---

## 1. Objetivo

Sedes, colas, usuarios, dispositivos, modo sistema.

## 2. Roles que acceden

| Rol | Puede |
|-----|-------|
| Ver audiencia arriba | Operar según RBAC del módulo |

## 3. Acceso

1. Ingresar a la aplicación SIAC (Firebase Hosting).  
2. Autenticarse con cuenta del dominio institucional.  
3. Verificar que el usuario tenga el módulo habilitado en Mantenimiento.
4. **Manuales** — pestaña al final de Mantenimiento, o menú **Manuales**.

## 4. Flujos paso a paso

**Usuarios y roles** — pestaña **Usuarios** (altas) y subpestaña **Roles** (consulta). Lectura completa: [17 — Roles, funciones y usuarios](17-ROLES-Y-USUARIOS.md). Biblioteca: **Manuales** → Manual de usuario → ese artículo.

Organización (Mantenimiento):

1. **Árbol** — matriz nacional por defecto (**Todas**). Solo se listan direcciones que ya tienen servicios. El combo de sede muestra únicamente sedes con oferta. Para crear cola o disposición hay que elegir una sede. La cola nueva nace en modo **Mixto** y pide zona (edificio/nivel) si la sede ya usa zonas, para que la TV de piso la anuncie.  
2. **Catálogo** — igual: solo direcciones con servicios; unidades nuevas nacen en Sede Central.  
3. **Oferta / enlace** — el encargado marca qué servicios se brindan en **su** sede y carga un contacto por Dirección. No abre kiosco.  
4. **Colas** / **Disposición** — listados (con **Todas** se ve el inventario nacional y una columna Sede). El combo solo incluye sedes que ya tienen colas o disposición, según la pestaña.

_(Capturas UAT pendientes.)_

**Capturas (URLs):**

- [ ] Pantalla principal — `https://…`  
- [ ] Flujo completo — `https://…`  

### Pausas (ROOT / ADMIN)

Pestaña **Pausas**: tiempo, cantidad y modo de cada tipo de pausa (Call Center, Ventanilla, Toma Turno).

1. Elija el área y abra **Catálogo**.
2. Por tipo: **Modo** (*Por pausa* o *Bolsa diaria*), **Tiempo (min)** (vacío = sin límite), **Cantidad por día** (vacío = sin límite de veces) y **Al superar la cantidad** (*No permitir* o *Permitir y marcar exceso*).
3. Escriba el motivo (mín. 5 caracteres) y guarde. Queda en la bitácora (Auditoría).
4. Valores de fábrica: Baño 7 min sin cantidad; Alimentación 1 al día de 40 min; Descanso bolsa de 30 min.

Aplica a las pausas iniciadas después de guardar. JEFE_CC edita Call Center desde Supervisión → Admin. de pausas.

## 5. Campos y listas que administra

| Campo / lista | Origen | Editable |
|---------------|--------|----------|
| Sedes | Firestore `sedes` | Sí (admin) |
| Colas — modo de atención | `colas.modoAtencion` | Personal directo / Solo integral / Mixto (F05.15) |
| Usuarios — alcance | `unidadIds` / `colaIds` | Por cola, por dirección, o integral de sede |
| Usuarios — catálogo F8 | `EDITOR_DG` / `REVISOR_DG` + `unidadIds` | Dirección dueña de las fichas |

El kiosco no muestra el modo: solo el nombre del servicio. El modo limita quién llama la fila en Ventanilla.

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| Acceso denegado | Sin módulo o sede | Solicitar a un administrador |
| Al guardar agente: «requieren al menos una sede» | Rol AGENTE/SUPERVISOR/SEDE ADMIN sin sede marcada | Marcar ≥ 1 sede en el formulario y guardar |
| Al guardar EDITOR/REVISOR: falta Dirección | Rol de catálogo sin `unidadIds` | Marcar ≥ 1 Dirección dueña |
| El agente ve selector de sede vacío en Ventanilla | Perfil sin `sedeIds` | Editar el usuario, asignar sede(s), pedir que cierre sesión y vuelva a entrar |

## 7. Dependencias

- Ver plan de trabajo `docs/13-plan-de-trabajo.md`.  
- Listas: `docs/15-listas-maestras-y-aclaracion-hardware.md`.  

## 8. Informe asociado

- jsPDF: _(definir al implementar)_  
- Looker: _(definir al implementar)_  

## 9. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador estructura | Equipo |
| 2026-08-18 | 0.2 | Modo de cola (directo / integral / mixto) F05.15 | Equipo |
| 2026-08-18 | 0.3 | Alta EDITOR/REVISOR de Dirección (catálogo F8) | Equipo |
| 2026-12-10 | 0.4 | Pestaña Pausas: modo, tiempo, cantidad y exceso por cantidad | Equipo |

## Respaldos en Google Sheets: capacidad y rotación (2026-12-16)

Google Sheets admite como máximo **10 000 000 de celdas por archivo** (suma de filas × columnas de todas las hojas, incluidas las vacías). El módulo `gas/siac/RespaldoSheetsCapacidad.js` mide cada archivo de respaldo después de cada corrida y publica el estado en Firestore `ccRespaldoSheetsEstado/{dominio}`.

| Dominio | Archivo | Rotación |
|---|---|---|
| GESTIONES_CC | DB_DatosCCSIAC (`ID_FILE_GESTIONES_CC_DRIVE`) | **No rota**: archivo único (mismo id y hoja). Solo se mide y alerta |
| TURNOS | SIAC_HIST_TURNOS (`ID_FILE_HIST_TURNOS`) | Sí: `SIAC_HIST_TURNOS_<año>_parteN` |
| HIST_GESTIONES | `ID_FILE_HIST_GESTIONES` | Sí |
| HIST_CASOS | `ID_FILE_HIST_CASOS` | Sí |
| KPI_META | SIAC_HIST_KPI_META (se crea si no existe) | Sí |
| PRODUCTIVIDAD | `ID_FILE_PRODUCTIVIDAD_DRIVE` | Sí |

- **Umbral:** 85 % por defecto (configurable 50–90 %). Orden de lectura: Firestore `ccRespaldoSheetsConfig/umbrales` (lo ajusta ADMIN/ROOT/JEFE_CC desde la sección «Respaldos en Google Sheets · capacidad»), luego la Script Property `RESPALDO_SHEETS_UMBRAL_PCT`, luego 85 %.
- **Rotación:** cuando el archivo activo alcanza el umbral, la siguiente escritura crea la parte siguiente en `08_BACKUP` (`ID_FOLDER_BACKUP`; se crea la carpeta si falta), copia los encabezados y recorta filas/columnas vacías. Los archivos anteriores se conservan; no se borra nada. El registro de partes vive en `RESPALDO_SHEETS_REGISTRO_<DOMINIO>`. Las lecturas del histórico de turnos y el control de duplicados de productividad recorren todas las partes.
- **Validación del umbral:** la holgura entre lo usado por el archivo activo y el umbral debe cubrir la mayor corrida esperada (Gestiones CC semanal: 15 000 filas × 43 columnas = 645 000 celdas). Si no alcanza, el panel bloquea el guardado. Cada cambio queda auditado con quién y cuándo en `ccRespaldoSheetsConfig/umbrales/historial`.
- **Vista gráfica:** barra horizontal por archivo con marca del umbral; verde, ámbar (a 10 puntos o menos del umbral) y rojo (≥ umbral), más el historial de % por corrida (últimas 60). Está en Mantenimiento → Configuración y en Supervisión → Call Center → Respaldos Sheets (esta última para JEFE_CC, que no entra a Mantenimiento).
- **Meta KPI diaria:** el cierre nocturno copia a SIAC_HIST_KPI_META una fila por colaborador por día cerrado (también los días cerrados por el respaldo al consultar). Solo agrega filas; los días ya copiados se controlan con el índice `KPI_META_SHEETS_DIAS_COPIADOS`.
- **Gestiones CC:** la deduplicación lee solo la columna gestionId y el mantenimiento de encabezados no relee la hoja completa si el esquema no cambió. Si llega al umbral, la alerta indica archivar años cerrados con la función manual.

**Capacidad proyectada de DB_DatosCCSIAC:** años restantes ≈ (10 000 000 × umbral/100 − celdas usadas) ÷ (filas por año × 43). Ejemplo: con umbral 85 %, 2 000 000 celdas usadas y 60 000 gestiones al año: (8 500 000 − 2 000 000) ÷ (60 000 × 43) ≈ 2,5 años.

**Funciones de ejecución única o manual (Apps Script):**

| Función | Archivo | Uso |
|---|---|---|
| `revisarCapacidadRespaldosSheets` | `gas/siac/RespaldoSheetsCapacidad.js` | Manual: mide todos los dominios y actualiza el panel |
| `archivarGestionesCcAniosCerradosManual` | `gas/siac/GestionesCcDriveAuto.js` | Manual: mueve años cerrados de DB_DatosCCSIAC a SIAC_GESTIONES_CC_ARCHIVO en 08_BACKUP |
| `exportarKpiMetaCerradaSheets` | `gas/siac/KpiMetaDiariaCc.js` | Primera copia de la meta KPI a Sheets; luego la llama el cierre nocturno |
| `instalarTriggerCierreKpiMetaDiariaCc` | `gas/siac/KpiMetaDiariaCc.js` | Una vez: disparador diario 00:15 SV |

No se envían correos por capacidad.
| 2026-12-16 | 0.5 | Sección «Respaldos en Google Sheets · capacidad»: archivos, umbrales y vista gráfica | Equipo |

## Secretos del sistema (solo ROOT)

Pestaña **Secretos del sistema**. Sirve para cargar, rotar o borrar los tokens, claves y el webhook que usa SIAC. Los valores se guardan cifrados y **nunca se muestran**, ni siquiera a ROOT.

1. Pulse **Confirmar con Google** (o con contraseña). Tiene 5 minutos para hacer cambios.
2. Elija el secreto, pegue el valor nuevo y pulse **Guardar cifrado**. En los tokens con versión anterior puede marcar **Rotar**: el valor vigente se sigue aceptando como «anterior» mientras los otros sistemas se actualizan.
3. Compare la **huella** que aparece (8 caracteres) con la de quien le entregó el valor, si la tiene.
4. **Borrar** quita el secreto; lo que dependa de él deja de funcionar hasta cargar otro. Los tokens estáticos de la Web API (`SIAC_API_TOKEN`, `SIAC_BUZONES_TOKEN`, `SIAC_API_TOKEN_ANTERIOR`) ya no los usa la app y se pueden borrar.

La tabla muestra si cada secreto está configurado, dónde (Cifrado o «Propiedades del script (migrar)»), el último cambio, quién lo hizo y la huella. Abajo está la bitácora de los últimos 50 cambios, sin valores. Tras varios intentos fallidos la sección se bloquea 15 minutos. Detalle técnico y migración: «Secretos cifrados» en `docs/manuales/tecnicos/04-INSTALACION-DESPLIEGUE.md`.

| 2026-12-16 | 0.6 | Sección «Secretos del sistema» (solo ROOT) | Equipo |
