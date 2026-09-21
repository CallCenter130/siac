/**
 * Roadmap del proyecto SIAC — fuente única para el tab "Roadmap" en Mantenimiento.
 *
 * Por qué existe: para que cualquiera (ROOT/ADMIN o el propio equipo) vea el estado real
 * del sistema sin tener que preguntar. Refleja el plan de `docs/13-plan-de-trabajo.md` y el
 * detalle/evidencia de `docs/TRACKING-F0.md`.
 *
 * Mantenimiento: al cerrar o avanzar una tarea, actualizar aquí Y en `docs/TRACKING-F0.md`
 * (este archivo es el resumen visual; TRACKING-F0.md conserva IDs/evidencia técnica detallada).
 */

export type RoadmapEstado = 'hecho' | 'en-progreso' | 'pendiente' | 'diferido' | 'opcional'

export interface RoadmapTarea {
  id: string
  tarea: string
  estado: RoadmapEstado
  detalle?: string
}

export interface RoadmapFase {
  id: string
  nombre: string
  resumen: string
  tareas: RoadmapTarea[]
}

export const ROADMAP_ACTUALIZADO = '2026-08-18'

export const ROADMAP: RoadmapFase[] = [
  {
    id: 'F0',
    nombre: 'Fase 0 — Cimientos CMS',
    resumen: 'Auth, RBAC, Identidad, UI Copy, Listas Sheet↔Firestore, sync. Nada de negocio hardcodeado.',
    tareas: [
      { id: 'F0.0', tarea: 'Estructura Drive SIAC + libros CONFIG/LISTAS/LOGS/HIST', estado: 'hecho' },
      { id: 'F0.1', tarea: 'Scaffold Vite+React+TS · Firebase Hosting · Auth · Firestore `siac`', estado: 'hecho' },
      { id: 'F0.1b', tarea: 'GAS Properties↔CONFIG + logAction', estado: 'hecho', detalle: 'Stub listo — falta pegar en proyecto GAS real' },
      { id: 'F0.2', tarea: 'Modelo Firestore + rules mínimas', estado: 'hecho' },
      { id: 'F0.3–F0.4', tarea: 'Sync listas Sheet→Firestore + "Publicar listas"', estado: 'hecho' },
      {
        id: 'F0.5',
        tarea: 'UI Mantenimiento: sedes/listas/organización/colas/usuarios/dispositivos',
        estado: 'hecho',
        detalle: 'Patrón form+FAB unificado en todos los CRUD',
      },
      {
        id: 'F0.6',
        tarea: 'Mantenimiento Identidad (logos/colores/tipografía/iconos/medios)',
        estado: 'hecho',
        detalle: 'Borrador→publicar→historial · theming en vivo · márgenes/placa de fondo/invertir por logo',
      },
      {
        id: 'F0.7',
        tarea: 'Mantenimiento UI Copy / placeholders',
        estado: 'hecho',
        detalle: 'Alcance inicial: login/home/footer · ampliar conforme se creen más módulos',
      },
      { id: 'F0.8', tarea: 'Mantenimiento plantilla Ticket (campos, pie, QR)', estado: 'hecho', detalle: 'Layout/contenido — impresión ESC/POS real es F0.6/F06' },
      { id: 'F0.9', tarea: 'Hooks `useCmsDoc`/`useList` + caché', estado: 'hecho' },
      { id: 'F0.10', tarea: 'Seed mínimo + botón "Resembrar" (solo propietario)', estado: 'hecho' },
      { id: 'F0.11', tarea: 'RBAC módulos + modo mantenimiento + auditoría', estado: 'hecho' },
      {
        id: 'F0.12',
        tarea: '`identity.json` estático opcional al publicar (0 lecturas Firestore)',
        estado: 'hecho',
        detalle:
          'Prod: `/identity.json` + soft-refresh · fallback `identity/current` · export en Deploy Hosting + Action Sync · descarga al publicar',
      },
      {
        id: 'F0.13',
        tarea: 'Biblioteca de manuales en la app (Mantenimiento + /manuales)',
        estado: 'hecho',
        detalle:
          'Documentación + usuario + técnico (propietario) · usuario por módulo (resto) · capturas siguen en F05.13',
      },
    ],
  },
  {
    id: 'F0.5F',
    nombre: 'Fase 0.5 — Motor presencial',
    resumen: 'Turnos, colaState, TV con marca, kiosco/ventanilla — sin hardcode de sede/textos.',
    tareas: [
      {
        id: 'F05.1',
        tarea: '`turnos` + transacción de correlativo por cola',
        estado: 'hecho',
        detalle:
          'Motor en `presencial/api/turnos.ts`: emitir, llamar siguiente (prioritarios primero), rellamar, iniciar/finalizar, reencolar, no presentado, cancelar · reinicio diario del correlativo · reglas y índices desplegables',
      },
      {
        id: 'F05.2',
        tarea: '`colaState/{sede}_{cola}` en cada transición',
        estado: 'hecho',
        detalle:
          'Cada transición escribe el agregado en la misma transacción · `useColaState()` con `onSnapshot` (1 lectura por cambio real, 0 en reposo)',
      },
      {
        id: 'F05.3',
        tarea: 'Kiosco con copy desde `uiCopy` + listas Firestore',
        estado: 'hecho',
        detalle:
          'DUI tras sede (lector PDF417/digitación) · ATUS lookup/alta (bandera N) · auto-registro si PDF417 cubre formulario · si no → cola Registro de Usuario + reencolar mismo código · doc 28',
      },
      {
        id: 'F05.4',
        tarea: 'Ventanilla / colaborador',
        estado: 'hecho',
        detalle:
          'Sede → Dirección → cola o mixto (dirección) · turno en mano bloquea llamar · reencolar · ATUS embebido · Supervisión asigna puesto. Pendiente de producto (doc 23 §6): alcance cola/unidad/integral sede + pausas tipificadas',
      },
      {
        id: 'F05.5',
        tarea: 'TV de sala + player con marca',
        estado: 'hecho',
        detalle:
          'Zona · locución FIFO · ducking · playlist · rieles marca (logo/acrónimo/sede + mensaje) · fade al cambiar video',
      },
      {
        id: 'F05.6',
        tarea: 'ATUS nativo en SIAC',
        estado: 'hecho',
        detalle: 'Formulario en Ventanilla · ciudadanos/gestiones · botonera emite turno · listas ATUS',
      },
      {
        id: 'F05.7',
        tarea: 'Fila virtual móvil `/consulta`',
        estado: 'hecho',
        detalle: 'QR → turnosPublicos + colaState · sin PII · listeners se cierran al terminar',
      },
      {
        id: 'F05.8',
        tarea: 'Supervisión (dashboard + agentes)',
        estado: 'hecho',
        detalle: 'metricsDaily · presencia · asignación remota de ventanilla',
      },
      {
        id: 'F05.9',
        tarea: 'Locución TV: cola de anuncios y balance de audio',
        estado: 'hecho',
      },
      {
        id: 'F05.10',
        tarea: 'Device binding por URL (`?d=` + DEVICE_GATE)',
        estado: 'hecho',
        detalle:
          'Gate opcional · bind con ?d= aunque gate off · código recordado en localStorage · Copiar link en Dispositivos',
      },
      {
        id: 'F05.11',
        tarea: 'Prueba de cuota de lecturas Firestore (piloto)',
        estado: 'hecho',
        detalle:
          'Checklist en Config + infra/billing §7 · se mide en Firebase Console Usage (no es pantalla SIAC)',
      },
      {
        id: 'F05.12',
        tarea: 'Fin de día → archivo Sheet/Drive',
        estado: 'hecho',
        detalle:
          'GAS FinDeDia.js en prod (clasp 2026-08-07) · SIAC_HIST_TURNOS + CSV · trigger 23:20 · purga opcional',
      },
      {
        id: 'F05.13',
        tarea: 'Manuales STT (Kiosco / TV / Ventanilla) con capturas',
        estado: 'pendiente',
        detalle: 'Diferido al final (cambios de producto). Borradores vigentes; faltan URLs UAT',
      },
      {
        id: 'F05.14',
        tarea: 'Alcance de agente: cola / unidad / integral sede (doc 23 §6)',
        estado: 'hecho',
        detalle:
          'Usuarios: modo Integral/Dirección/Cola · Ventanilla filtra dirs/colas + mixto sede. Mismo VENTANILLA (2026-07-31)',
      },
      {
        id: 'F05.15',
        tarea: 'Cruzar modo de cola (directo / integral / mixto) con alcance del agente',
        estado: 'hecho',
        detalle:
          'Ventanilla: integral de sede no llama VENTANILLA. Mant. Colas: etiquetas humanas. alcance.ts F05.15 (2026-08-18)',
      },
    ],
  },
  {
    id: 'F0.6F',
    nombre: 'Fase 0.6 — Hardware kiosco (térmica + DUI)',
    resumen: 'Impresión ESC/POS real + lector DUI. Depende de compra de hardware.',
    tareas: [
      { id: 'F06.1', tarea: 'Spec de compra + POC impresora ESC/POS 80mm', estado: 'pendiente' },
      { id: 'F06.2', tarea: 'Integración QZ Tray / bridge + plantilla ticket', estado: 'pendiente' },
      { id: 'F06.3', tarea: 'Fallback pantalla + email/SMS si falla térmica', estado: 'pendiente' },
      {
        id: 'F06.4',
        tarea: 'POC lector DUI PDF417 HID → input kiosco',
        estado: 'hecho',
        detalle: 'Kiosco: input HID + parse PDF417 (código; UAT con DUI físico = F06.9)',
      },
      {
        id: 'F06.5',
        tarea: 'Parse/normalización DUI + anti doble-ticket',
        estado: 'hecho',
        detalle: 'duiPdf417 + debounce en KioscoPage',
      },
      {
        id: 'F06.6',
        tarea: 'Digitación manual siempre disponible',
        estado: 'hecho',
        detalle: 'TecladoNumerico + digitación en kiosco',
      },
      { id: 'F06.7', tarea: 'Registro dispositivos LECTOR_DUI/IMPRESORA en Mantenimiento', estado: 'pendiente' },
      {
        id: 'F06.8',
        tarea: 'Manual HARDWARE.md',
        estado: 'pendiente',
        detalle: 'Diferido al final (manuales)',
      },
      { id: 'F06.9', tarea: 'UAT con DUI físicos antes de compra masiva', estado: 'pendiente' },
    ],
  },
  {
    id: 'F1',
    nombre: 'Fase 1 — Caso único + informes STT',
    resumen: 'Entidad casos, timeline ciudadano, histórico, reportes jsPDF.',
    tareas: [
      {
        id: 'F1.1',
        tarea: 'Entidad `casos`',
        estado: 'hecho',
        detalle:
          'tipos + API · crearTurno abre caso STT · gestiones vinculan/abren ATUS · rules casos (2026-07-31)',
      },
      {
        id: 'F1.2',
        tarea: 'Catálogo de servicios unificado (Sheet)',
        estado: 'hecho',
        detalle:
          'Puente operativo STT↔ATUS: servicios.tramiteCod ↔ LIST_TRAM. No es la ficha §18 (eso es F8). GAS publicarServicios · Mant. (2026-07-31)',
      },
      {
        id: 'F1.3',
        tarea: 'Timeline ciudadano / bridge ATUS',
        estado: 'hecho',
        detalle:
          'fetchTimelineCiudadano (turnos+gestiones+casos) · pestaña Historial en ATUS · índices FS (2026-07-31)',
      },
      {
        id: 'F1.4',
        tarea: 'Histórico persistente',
        estado: 'hecho',
        detalle:
          'HistoricoPersistente.js en prod (clasp 2026-08-07) · HIST gestiones/casos · orquesta fin de día',
      },
      {
        id: 'F1.5',
        tarea: 'jsPDF: reimpresión ticket, cierre diario, productividad',
        estado: 'hecho',
        detalle:
          'pdfInformes.ts · PDF ticket/cierre en Ventanilla · PDF productividad en Supervisión (2026-07-31)',
      },
      {
        id: 'F1.6',
        tarea: 'Manual ATUS (si aplica)',
        estado: 'pendiente',
        detalle: 'Diferido al final (manuales)',
      },
    ],
  },
  {
    id: 'F2',
    nombre: 'Fase 2 — CallCenter',
    resumen: 'Port/bridge CRM, gestiones, SLA, informes de productividad.',
    tareas: [
      {
        id: 'F2.1',
        tarea: 'Port/bridge CRM + RBAC',
        estado: 'hecho',
        detalle:
          'Módulo CALLCENTER · roles AGENTE_CC/SUPERVISOR_CC · bridge iframe VITE_CALLCENTER_CRM_URL (2026-07-31)',
      },
      {
        id: 'F2.2',
        tarea: 'Gestiones Firestore + archivo',
        estado: 'hecho',
        detalle:
          'origen CALLCENTER en gestiones · caso CC_* · form/lista UI · HIST ampliado (2026-07-31)',
      },
      {
        id: 'F2.2b',
        tarea: 'Escritorio nativo 3 columnas + captura rica',
        estado: 'hecho',
        detalle:
          'Prod Hosting · Anónimo Sí/No · doc 32/manual 08 (2026-08-07)',
      },
      {
        id: 'F2.2c',
        tarea: 'Lookup teléfono ATUS + distrito de llamada',
        estado: 'hecho',
        detalle:
          'atusTelIndex desde Sheet · modal multi-hit · distrito obligatorio · BQ telefono_1/2 · manual 08 v1.3 (2026-08-07)',
      },
      {
        id: 'F2.2d',
        tarea: 'Captura Colson: canal/subcanal, trámites, conmutador',
        estado: 'hecho',
        detalle:
          'Tipos muertos fuera · ANI→ENTRANTE · buzón subcanal · LIST_TRAM searchable · extensión transferencia · centros select (2026-08-07)',
      },
      {
        id: 'F2.3',
        tarea: 'Bridges Gmail/DMS',
        estado: 'en-progreso',
        detalle:
          'F2.3a DMS prod. F2.3b: tab Buzones iframe + postMessage MTPS_CC_ATTEND_EMAIL → captura SIAC (2026-08-07). Reply/list siguen en GAS. UAT planta DMS en hold.',
      },
      { id: 'F2.4', tarea: 'SLA', estado: 'pendiente' },
      { id: 'F2.5', tarea: 'jsPDF productividad agente / ficha gestión', estado: 'pendiente' },
      {
        id: 'F2.6',
        tarea: 'Manual CallCenter',
        estado: 'hecho',
        detalle:
          'usuarios/08 v1.4 · tecnicos/07 v1.3 · F2.2d + buzones (2026-08-07)',
      },
      {
        id: 'F2.7',
        tarea: 'Go-live piloto Hosting + Firestore + GAS',
        estado: 'hecho',
        detalle:
          'commit 0cdaafb · rules/indexes siac · clasp · doc 34 (2026-08-07)',
      },
      {
        id: 'F2.8',
        tarea: 'Consulta de ficha de conocimiento en el escritorio 130 y buzones',
        estado: 'pendiente',
        detalle:
          'Depende F8.8. El agente/correo busca el servicio publicado y ve la ficha completa (no el kiosco). Doc 35',
      },
      {
        id: 'F2.9',
        tarea: 'KPI semanal CC vs umbrales (ISO KPI-001)',
        estado: 'hecho',
        detalle:
          'Supervisión → KPI semanal · configOperativo.kpiUmbralesCc · CSV · doc 36',
      },
      {
        id: 'F2.10',
        tarea: 'Monitoreo calidad CC checklist (ISO MON-001)',
        estado: 'hecho',
        detalle: 'ccMonitoreoCalidad · banderas rojas · Supervisión → Monitoreo · doc 36',
      },
      {
        id: 'F2.11',
        tarea: 'Registro coaching CC (ISO RET-001)',
        estado: 'hecho',
        detalle: 'ccCoaching · Supervisión → Coaching · vínculo opcional a monitoreo · doc 36',
      },
      {
        id: 'F2.12',
        tarea: 'Manuales calidad / requisitos servicio CC',
        estado: 'hecho',
        detalle: '20-CC-MAN-CAL · 21-CC-REQUISITOS-SERVICIO · ACL Manuales',
      },
      {
        id: 'F2.13',
        tarea: 'Kit supervisor piso CC (checklist, huddle, incidentes)',
        estado: 'hecho',
        detalle:
          'Pestañas Piso/Incidentes · ccChecklistTurno/ccHuddle/ccIncidentes · manuals 22/23 · coaching formal/informal',
      },
      {
        id: 'F2.14',
        tarea: 'Go-live supervisor CC: PIP + flash + eval. supervisor',
        estado: 'hecho',
        detalle:
          'ccPip / ccFlashTurno / ccEvalSupervisor · Piso flash · pestañas PIP y Eval. supervisor · rules/indexes',
      },
      {
        id: 'F2.15',
        tarea: 'QA ponderado + cumplimiento + AC piso (formularios formales)',
        estado: 'hecho',
        detalle:
          'Monitoreo 8 criterios 100% · coaching §11 · ccCumplimiento/ccAccionCorrectiva · manual 20',
      },
      {
        id: 'F2.16',
        tarea: 'SGCO V2: evaluación conductual, incidentes ciclo, evidencia',
        estado: 'hecho',
        detalle:
          'QA V2 rubricas+folio+crítico · coaching causa/área · incidentes P1–P4+timeline · piso cobertura · msgs permiso',
      },
    ],
  },
  {
    id: 'F3',
    nombre: 'Fase 3 — Satisfacción + BigQuery + Looker',
    resumen: 'UIMEL post-atención, export a BigQuery, tableros Looker Studio.',
    tareas: [
      { id: 'F3.1', tarea: 'UIMEL post-atención', estado: 'pendiente' },
      { id: 'F3.2', tarea: 'Disparo QR/email al cierre', estado: 'pendiente' },
      { id: 'F3.3', tarea: 'Dataset BigQuery `mtps_atencion`', estado: 'pendiente' },
      { id: 'F3.4', tarea: 'Export lote diario Firestore/Sheets → BigQuery', estado: 'pendiente' },
      { id: 'F3.5', tarea: 'Looker Studio: STT, CallCenter, Satisfacción', estado: 'pendiente' },
      { id: 'F3.6', tarea: '`LIST_REPORTES` mantenimiento', estado: 'pendiente' },
    ],
  },
  {
    id: 'F4',
    nombre: 'Fase 4 — NC/AC + ética',
    resumen: 'No conformidades, acciones correctivas, canal ético, actas PDF.',
    tareas: [
      { id: 'F4.1', tarea: 'NC/AC + evidencia Drive URL', estado: 'pendiente' },
      { id: 'F4.2', tarea: 'Canal ético segregado', estado: 'pendiente' },
      {
        id: 'F4.2b',
        tarea: 'Escalar bandera roja monitoreo → ticket ético',
        estado: 'pendiente',
        detalle: 'Precursor: banderas en ccMonitoreoCalidad (Fase A ISO). Depende F4.2',
      },
      { id: 'F4.3', tarea: 'jsPDF actas NC/AC', estado: 'pendiente' },
      { id: 'F4.4', tarea: 'Looker aging NC', estado: 'pendiente' },
      { id: 'F4.5', tarea: 'Manuales NC_AC + CANAL_ETICO', estado: 'pendiente' },
    ],
  },
  {
    id: 'F5',
    nombre: 'Fase 5 — Soporte ISO',
    resumen: 'Capacitaciones, índice documental, auditoría interna.',
    tareas: [
      { id: 'F5.1', tarea: 'Registro de capacitaciones', estado: 'pendiente' },
      { id: 'F5.2', tarea: 'Índice documental', estado: 'pendiente' },
      { id: 'F5.3', tarea: 'Auditoría interna liviana + PDF', estado: 'pendiente' },
    ],
  },
  {
    id: 'F8',
    nombre: 'Fase 8 — Catálogo de conocimiento (punto 18 capacitación CC)',
    resumen:
      'Ficha institucional por Dirección dueña: requisitos, ley, proceso, tiempos, FAQ, sistemas, contactos. 130/correo ven todo; kiosco solo el nombre. No es un sistema GAS+Sheets aparte.',
    tareas: [
      {
        id: 'F8.0',
        tarea: 'Plan, prompt SIAC, manuales usuario/técnico',
        estado: 'hecho',
        detalle:
          'docs/35 · usuarios/16 · tecnicos/10 · PDF capacitación 2026-08-17 §18 (2026-08-18)',
      },
      {
        id: 'F8.1',
        tarea: 'Diccionario Firestore (ficha, hijos, ofertaSede, enlaceSedeDir, kbPublicado)',
        estado: 'hecho',
        detalle: 'src/types/conocimiento.ts · colecciones en rules (2026-08-18)',
      },
      {
        id: 'F8.2',
        tarea: 'Roles EDITOR_DG / REVISOR_DG + rules por Dirección',
        estado: 'hecho',
        detalle: 'ADMIN_SEDE no edita la ficha nacional; oferta local sí (rules)',
      },
      {
        id: 'F8.3',
        tarea: 'CRUD ficha: identidad, dueña, unidad y enlace en Sede Central',
        estado: 'hecho',
        detalle: '/conocimiento · borrador; cuerpo §18 en la misma ficha',
      },
      {
        id: 'F8.4',
        tarea: 'Requisitos, base legal, proceso, tiempos, documentos',
        estado: 'hecho',
        detalle: 'Arrays en kbFichas; tiempo estimado ≠ plazo legal. Alta de área desde la ficha (2026-08-18)',
      },
      {
        id: 'F8.5',
        tarea: 'FAQ dual, sistemas can/cannot, escalamiento',
        estado: 'hecho',
        detalle: 'Misma pantalla /conocimiento. Restricciones telefónicas quedan en F8.10',
      },
      {
        id: 'F8.6',
        tarea: 'Oferta regional + enlace por Dirección; kiosco sigue sedeServicios',
        estado: 'hecho',
        detalle:
          'Org → Oferta / enlace: ADMIN_SEDE marca servicios de su sede y un contacto por Dirección. No crea colas (2026-08-18)',
      },
      {
        id: 'F8.7',
        tarea: 'Workflow BORRADOR→VIGENTE, versiones y matriz de completitud §19',
        estado: 'hecho',
        detalle:
          'EDITOR envía a revisión; REVISOR observa/aprueba/publica kbPublicado + kbVersiones. Completitud en /conocimiento (2026-08-18)',
      },
      {
        id: 'F8.8',
        tarea: 'Búsqueda y ficha vigente en Call Center y correos',
        estado: 'pendiente',
        detalle: 'Misma pantalla que F2.8',
      },
      {
        id: 'F8.9',
        tarea: 'Import plantilla Sheet de las 4 DG + Drive legal + notify GAS',
        estado: 'pendiente',
        detalle: 'Sheet no es la BD; validar y confirmar antes de publicar',
      },
      {
        id: 'F8.10',
        tarea: 'Marca de campos público vs interno (sin portal)',
        estado: 'pendiente',
      },
      {
        id: 'F8.11',
        tarea: 'Puente servicioId ficha ↔ STT ↔ LIST_TRAM',
        estado: 'pendiente',
        detalle: 'Unifica F1.2: el catálogo DG es el padre',
      },
      {
        id: 'F8.12',
        tarea: 'UAT ficha piloto + capturas en manuales 16 y 10',
        estado: 'pendiente',
        detalle: 'Candidata: aguinaldo (DGT) + vínculo a Calculadora',
      },
    ],
  },
  {
    id: 'PILOTO',
    nombre: 'Piloto / rollout',
    resumen: 'Del laboratorio a las 14 sedes.',
    tareas: [
      { id: 'P0', tarea: 'Compra 1 impresora + 1 lector para lab', estado: 'pendiente' },
      { id: 'P1', tarea: 'Piloto Central: 1 cola, 1 TV, 1 kiosco con hardware', estado: 'pendiente' },
      { id: 'P2', tarea: 'Ajuste crop player + identidad Comunicación', estado: 'pendiente' },
      { id: 'P3', tarea: '2–3 sedes regionales', estado: 'pendiente' },
      { id: 'P4', tarea: 'Rollout 14 sedes con checklist de dispositivo', estado: 'pendiente' },
    ],
  },
  {
    id: 'OTROS',
    nombre: 'Otros pendientes explícitos',
    resumen: 'Fuera del árbol de fases pero con fecha/dueño.',
    tareas: [
      { id: 'DTIC', tarea: 'Enviar a DTIC §3 doc 24 (integración citas)', estado: 'diferido', detalle: 'Diferido → semana del 2026-07-28' },
      { id: 'GATE', tarea: 'Activar gate TV/Kiosco en preproducción', estado: 'pendiente', detalle: '`VITE_DEVICE_GATE_ENABLED=S` + secret en Actions; devices activos con ?d=' },
    ],
  },
]
