# Manuales de Usuario

**Audiencia:** personal que **opera** el sistema día a día (ventanilla, colaborador, agente 130, administrador, Comunicación).  
**No es** instalación de impresoras ni Firebase (eso va en `../tecnicos/`).

En la app: menú **Manuales**.

**Enlaces del sistema:** [`../00-enlaces-sistema.md`](../00-enlaces-sistema.md) (TV, kiosco, normativa, calculadora).

## Índice

| # | Archivo | Módulo | Estado |
|---|---------|--------|--------|
| — | [**Enlaces SIAC**](../00-enlaces-sistema.md) | Referencia rápida de URLs | **Vigente** |
| 01 | [Mantenimiento](01-MANTENIMIENTO.md) | Sedes, colas, usuarios, dispositivos (uso del panel) | Borrador |
| 02 | [Identidad institucional](02-IDENTIDAD.md) | Publicar logos, colores, video TV | Borrador |
| 03 | [Kiosco](03-STT-KIOSCO.md) | Atención presencial / toma de turno | Borrador |
| 04 | [Pantalla TV](04-STT-TV.md) | Encendido y verificación display | Borrador |
| 05 | [Ventanilla](05-STT-VENTANILLA.md) | Llamar / atender / finalizar | **Vigente** |
| 06 | [Colaborador](06-STT-COLABORADOR.md) | Alta asistida | Borrador |
| 07 | [ATUS](07-ATUS.md) | Registro del visitante y bitácora (dentro de Ventanilla) | **Vigente** |
| 08 | [Call Center](08-CALLCENTER.md) | Canal 130 · escritorio 3 cols · DMS checklist · sin OTP | **Vigente** (prod 2026-08-07) |
| 09 | [Satisfacción](09-SATISFACCION.md) | Encuestas | Borrador |
| 10 | [No conformes / AC](10-NC-AC.md) | Escalamiento y cierre | Borrador |
| 11 | [Canal ético](11-CANAL-ETICO.md) | Denuncias integridad | Borrador |
| 12 | [Consultar e imprimir informes](12-INFORMES-USUARIO.md) | Generar PDF / abrir tableros | Borrador |
| 13 | [Supervisión](13-SUPERVISION.md) | Toma Turno (4 pestañas) y Call Center 130 (15 pestañas) | **Vigente** |
| 14 | [Fila virtual en el móvil](14-FILA-VIRTUAL.md) | Seguimiento del turno por QR (ciudadano) | **Vigente** |
| 15 | [Normativa](15-NORMATIVA.md) | Calculadora laboral (asesoría 130 / ventanilla) | **Vigente** |
| 16 | [Catálogo de conocimiento](16-CATALOGO-CONOCIMIENTO.md) | Fichas DG para 130/correo; kiosco solo nombre (F8) | En construcción (F8.3) |
| 17 | [Roles, funciones y usuarios](17-ROLES-Y-USUARIOS.md) | Catálogo de roles, alcances y alta en Mantenimiento → Usuarios | **Vigente** |
| 18 | [Datos DataStudio](18-DATOS-DATASTUDIO.md) | Export CSV Call Center + buzones → Excel / Sheets / Looker Studio | **Vigente** |
| 19 | [Informe mensual Looker](19-INFORME-MENSUAL-LOOKER.md) | `DB_InformeCCSIAC` consolidado PDF → Looker Studio | **Vigente** |
| 24 | [Informe estadístico DA CC](24-INFORME-ESTADISTICO-DA-CC.md) | Excel DA cuadros 1–5 desde SIAC / `DB_DatosCCSIAC` | **Vigente** |
| 25 | [Solicitudes de inspección CC](25-SOLICITUDES-INSPECCION-CC.md) | Detalle + dashboard periodo → Sheet `SolicitudInspeccion` | **Vigente** |
| 26 | [Operación detallada CC (7 módulos)](26-SUPERVISION-OPERACION-CC-DETALLE.md) | QA/Monitoreo, Coaching, Cumplimiento, PIP, Piso, Incidentes y Eval. Supervisor | **Vigente** |
| 27 | [**Manual del Supervisor de Call Center 130**](27-MANUAL-SUPERVISOR-CC.md) | Supervisor novato: rutina diaria/semanal/mensual, cada pestaña paso a paso, Gestión de supervisión, checklist imprimible | **Vigente** |
| 28 | [**Manual del Jefe de Call Center: evaluación de supervisores**](28-MANUAL-JEFE-EVALUACION-SUPERVISORES-CC.md) | JEFE_CC: alertas de supervisores, revisión semanal del jueves, lectura de eficiencia y cómo documentar la evaluación | **Vigente** |
| 20 | [Manual de calidad CC](20-CC-MAN-CAL.md) | KPI / monitoreo / coaching ISO 9001·37001 (canal 130) | **Vigente** |
| 21 | [Requisitos del servicio CC](21-CC-REQUISITOS-SERVICIO.md) | Criterios ISO 8.2 asesoría, inspección, buzón | **Vigente** |
| 22 | [Kit supervisor piso CC](22-SUP-PISO-CC.md) | Checklist, huddle, semáforo intradía, empoderamiento MTPS | **Vigente** |
| 23 | [Manual operación base CC](23-OPS-MAN-CC.md) | OPS-MAN-009 tropicalizado 130 | **Vigente** |

## Criterio de un Manual de Usuario

Incluye: acceso, pantallas, pasos con capturas URL, errores frecuentes de uso, qué hacer si falla el lector/impresora **desde la UX**.  
Excluye: drivers, QZ Tray, rules Firestore, datasets BQ (van a Técnico).

Plantilla: [`_PLANTILLA.md`](_PLANTILLA.md).
