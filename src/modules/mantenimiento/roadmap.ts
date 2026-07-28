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

export const ROADMAP_ACTUALIZADO = '2026-07-27'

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
      { id: 'F0.10', tarea: 'Seed mínimo + botón "Resembrar" (solo ROOT)', estado: 'hecho' },
      { id: 'F0.11', tarea: 'RBAC módulos + modo mantenimiento + auditoría', estado: 'hecho' },
      {
        id: 'F0.12',
        tarea: '`identity.json` estático opcional al publicar (0 lecturas Firestore)',
        estado: 'pendiente',
        detalle:
          'Optimización de costo, no bloquea nada · decisión 2026-07-27: se hace DESPUÉS de F0.5F/F0.6F, con tráfico real de piloto para medir si hace falta',
      },
      {
        id: 'F0.13',
        tarea: 'Manuales de usuario/técnico de Mantenimiento',
        estado: 'pendiente',
        detalle: 'Hilo continuo (M) — se arma en paralelo con capturas reales de cada módulo',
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
          'Sede → Dirección → cola o **mixto** · "Llamar siguiente" bloqueado hasta cerrar el turno · Reencolar con **cola destino** (mismo código, ATUS→servicio) · rellamar/iniciar/finalizar/no presentado · puesto automático · textos `ventanilla.*`. Pendiente: pausas tipificadas y formulario',
      },
      {
        id: 'F05.5',
        tarea: '`BrandedYouTubePlayer` + layout TV',
        estado: 'en-progreso',
        detalle:
          'Pantalla de sala por **zona**: llamando ahora (placa blanca), anunciados/espera/atendidos, fecha/hora, player YT con **crop Academy** (tapa chrome), locución + audio de video **separados**, voz/ding/velocidad en Identidad→Medios · falta rieles de marca y lista de videos',
      },
      { id: 'F05.6', tarea: 'Device binding por URL', estado: 'pendiente' },
      { id: 'F05.7', tarea: 'Prueba de cuota de lecturas Firestore', estado: 'pendiente' },
      { id: 'F05.8', tarea: 'Fin de día → archivo Sheet/Drive', estado: 'pendiente' },
      { id: 'F05.9', tarea: 'Manuales STT_KIOSCO / STT_TV / STT_VENTANILLA', estado: 'pendiente' },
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
      { id: 'F06.4', tarea: 'POC lector DUI PDF417 HID → input kiosco', estado: 'pendiente' },
      { id: 'F06.5', tarea: 'Parse/normalización DUI + anti doble-ticket', estado: 'pendiente' },
      { id: 'F06.6', tarea: 'Digitación manual siempre disponible', estado: 'pendiente' },
      { id: 'F06.7', tarea: 'Registro dispositivos LECTOR_DUI/IMPRESORA en Mantenimiento', estado: 'pendiente' },
      { id: 'F06.8', tarea: 'Manual HARDWARE.md', estado: 'pendiente' },
      { id: 'F06.9', tarea: 'UAT con DUI físicos antes de compra masiva', estado: 'pendiente' },
    ],
  },
  {
    id: 'F1',
    nombre: 'Fase 1 — Caso único + informes STT',
    resumen: 'Entidad casos, timeline ciudadano, histórico, reportes jsPDF.',
    tareas: [
      { id: 'F1.1', tarea: 'Entidad `casos`', estado: 'pendiente' },
      { id: 'F1.2', tarea: 'Catálogo de servicios unificado (Sheet)', estado: 'pendiente' },
      { id: 'F1.3', tarea: 'Timeline ciudadano / bridge ATUS', estado: 'pendiente' },
      { id: 'F1.4', tarea: 'Histórico persistente', estado: 'pendiente' },
      { id: 'F1.5', tarea: 'jsPDF: reimpresión ticket, cierre diario, productividad', estado: 'pendiente' },
      { id: 'F1.6', tarea: 'Manual ATUS (si aplica)', estado: 'pendiente' },
    ],
  },
  {
    id: 'F2',
    nombre: 'Fase 2 — CallCenter',
    resumen: 'Port/bridge CRM, gestiones, SLA, informes de productividad.',
    tareas: [
      { id: 'F2.1', tarea: 'Port/bridge CRM + RBAC', estado: 'pendiente' },
      { id: 'F2.2', tarea: 'Gestiones Firestore + archivo', estado: 'pendiente' },
      { id: 'F2.3', tarea: 'Bridges Gmail/DMS', estado: 'pendiente' },
      { id: 'F2.4', tarea: 'SLA', estado: 'pendiente' },
      { id: 'F2.5', tarea: 'jsPDF productividad agente / ficha gestión', estado: 'pendiente' },
      { id: 'F2.6', tarea: 'Manual CallCenter', estado: 'pendiente' },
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
