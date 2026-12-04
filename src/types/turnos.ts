/**
 * Motor de turnos presencial (F05.1 / F05.2).
 *
 * Dos colecciones, dos propósitos:
 * - `turnos/{turnoId}`: registro individual e histórico del día (métricas AWT/AST, doc 23 §7).
 * - `colaState/{sedeId}_{colaId}`: **estado agregado** de la fila, lo único que escuchan las TV.
 *   Una TV mantiene 1 listener sobre su `colaState` → 1 lectura al conectar + 1 por cambio real,
 *   0 lecturas en reposo (doc 12 §2, estrategia S2).
 *
 * Correlativo **por cola** con reinicio diario (doc 23 §5, confirmado 2026-07-25): el contador vive
 * en `colaState.secuencia` y se incrementa dentro de una transacción, que es lo que garantiza que
 * dos kioscos simultáneos nunca emitan el mismo número.
 *
 * @see docs/23-modelo-sedes-colas-servicios.md · docs/12-firestore-lecturas-minimo-cero.md
 */

import type { OrigenLlegada } from './siac'

export type { OrigenLlegada }

export type TurnoEstado =
  /** Emitido, esperando ser llamado. */
  | 'ESPERA'
  /** Anunciado en TV/voz, aún no se presenta en el puesto. */
  | 'LLAMADO'
  /** En atención en un puesto. */
  | 'ATENDIENDO'
  /** Atención finalizada correctamente. */
  | 'ATENDIDO'
  /** Llamado varias veces sin presentarse. */
  | 'NO_PRESENTADO'
  /** Se retiró antes de ser llamado (cierre de día / depuración). */
  | 'ABANDONADO'
  /** Anulado por el personal (error de emisión). */
  | 'CANCELADO'

export interface Turno {
  turnoId: string
  sedeId: string
  colaId: string
  /** Servicio elegido por el ciudadano — se guarda para métricas por trámite (doc 23 §5). */
  servicioId: string
  /** Código visible: `${prefijo}-${secuencia}` (ej. `A-045`). */
  codigo: string
  prefijo: string
  secuencia: number
  /** Fecha operativa `YYYY-MM-DD` (America/El_Salvador) — define el reinicio del correlativo. */
  fecha: string
  estado: TurnoEstado
  /** Atención preferencial (adulto mayor, embarazo, discapacidad). */
  prioridad: boolean

  /** Snapshot de zona al emitir — el ticket debe indicar a dónde ir (doc 23 §9.1). */
  edificio?: string
  nivel?: string
  zonaLabel?: string

  ciudadanoNombre?: string
  /** @deprecated Preferir ciudadanoDocNorm + ciudadanoTipoDoc; se mantiene si tipo = DUI-. */
  ciudadanoDui?: string
  /** Prefijo ATUS: `DUI-` | `RES-` | `DCA-` | `PAS-` */
  ciudadanoTipoDoc?: string
  /** Número normalizado (DUI = 9 dígitos). */
  ciudadanoDocNorm?: string
  /** Llave canónica ATUS = tipo + número (ej. `DUI-001234567`) — cruce SIAC↔BQ. */
  ciudadanoKeyAtus?: string

  /**
   * El kiosco no encontró el documento en el padrón (doc 28 / 29 §14).
   * Pasa primero a registro; al terminar, ventanilla reencola a `colaDestinoId`.
   */
  requiereRegistro?: boolean
  /** Se pudo consultar ATUS / espejo. `false` en régimen temporal sin lookup. */
  duiVerificado?: boolean
  /** Cola del servicio al que debe ir tras registrarse (mismo código de turno). */
  colaDestinoId?: string
  servicioDestinoId?: string

  /** Origen cita/espontáneo (doc 24). Sin contrato DTIC vigente todo es `ESPONTANEO`. */
  origenLlegada: OrigenLlegada
  citaCodigo?: string
  citaEnVentana?: boolean
  citaDependencia?: string

  /** Marcas de tiempo ISO — base de AWT (espera) y AST (atención), doc 23 §7. */
  tomadoAt: string
  llamadoAt?: string
  inicioAtencionAt?: string
  finAtencionAt?: string
  /**
   * Duraciones cerradas (ms) — se escriben una sola vez al finalizar / no presentado.
   * Supervisión agrega AWT/AST sin escanear turnos.
   */
  esperaTrasLlamadoMs?: number
  atencionMs?: number

  atendidoPorUid?: string
  atendidoPorEmail?: string
  puestoId?: string
  puestoEtiqueta?: string

  /**
   * Preferencia suave de agente al llamar (corrección / vuelta por error).
   * `llamarSiguiente` prioriza este turno si el agente que llama coincide.
   */
  agentePreferidoUid?: string
  agentePreferidoEmail?: string
  /** Motivo del último reencolado operativo. */
  motivoReencolado?: 'CORRECCION' | 'OTRO_TRAMITE' | 'GRUPO'

  /**
   * Grupo empresa / lote (N turnos, 1 código de grupo).
   * Cada turno sigue siendo 1 ciudadano; el grupo sirve para reencolar juntos.
   */
  grupoId?: string
  /** Etiqueta legible: nombre de empresa o lote. */
  grupoEtiqueta?: string
  /** True si este turno es el representante del grupo (atención colectiva). */
  grupoEsRepresentante?: boolean

  /** Cola donde se emitió originalmente (no cambia al reencolar). */
  colaEmisionId?: string
  /** Último reencolado a otra cola — detalle para Supervisión. */
  ultimoReencoladoA?: {
    colaId: string
    ts: string
    porUid?: string
    porEmail?: string
  }
  /**
   * Historial compacto de transiciones (tope en el motor).
   * Permite reconstruir métricas y destinos sin escanear logs.
   */
  eventos?: TurnoEvento[]

  /** Cuántas veces se anunció (rellamados incluidos). */
  vecesLlamado: number
  /** Cuántas veces volvió a la fila tras no presentarse / se redirigió a otra cola. */
  reencolados: number
  /** Código del kiosco que lo emitió, si vino de un dispositivo registrado. */
  origenDeviceCode?: string
  notas?: string

  /** Expediente omnicanal (F1.1). Un turno STT abre `casos/{STT_turnoId}`. */
  casoId?: string
}

export type TurnoEventoTipo =
  | 'LLAMADO'
  | 'INICIADO'
  | 'REENCOLADO'
  | 'FINALIZADO'
  | 'NO_PRESENTADO'

/** Evento operativo mínimo — sin PII del ciudadano. */
export interface TurnoEvento {
  tipo: TurnoEventoTipo
  ts: string
  uid?: string
  email?: string
  puestoEtiqueta?: string
  colaId?: string
  colaDestinoId?: string
}

/** Contadores diarios de una cola (`metricsDaily`). */
export interface MetricasColaDia {
  emitidos: number
  iniciados: number
  finalizados: number
  reencolados: number
  noPresentados: number
  /** Suma AWT (espera tras llamado) de turnos cerrados — ms. */
  esperaMsSuma?: number
  esperaMsN?: number
  /** Suma AST (atención) de turnos finalizados — ms. */
  atencionMsSuma?: number
  atencionMsN?: number
}

/** Contadores diarios de un agente (`metricsDaily`). */
export interface MetricasAgenteDia {
  llamados: number
  iniciados: number
  finalizados: number
  reencolados: number
  noPresentados: number
  email?: string
  esperaMsSuma?: number
  esperaMsN?: number
  atencionMsSuma?: number
  atencionMsN?: number
}

/**
 * Agregado diario por sede — 1 documento, 1 listener en Supervisión.
 * Se actualiza en las mismas transacciones de `turnos`/`colaState`.
 */
export interface MetricsDaily {
  sedeId: string
  fecha: string
  porCola: Record<string, MetricasColaDia>
  porAgente: Record<string, MetricasAgenteDia>
  /** Destinos de reencolado del día: colaDestinoId → cantidad. */
  reencoladosA: Record<string, number>
  version: number
  actualizadoEn: string
}

/** Latido de presencia mientras el agente tiene Ventanilla abierta. */
export interface AgentPresence {
  uid: string
  email: string
  sedeId: string
  direccionId?: string
  colaIds: string[]
  puestoId?: string
  puestoEtiqueta?: string
  sessionId: string
  lastSeenAt: string
}

/** Disponibilidad operativa controlada por Supervisión (no confundir con online/offline). */
export type AgenteDisponibilidad = 'ACTIVO' | 'PAUSADO'

/** Asignación autoritativa de ventanilla hecha por Supervisión. */
export interface AgentAssignment {
  uid: string
  sedeId: string
  direccionId?: string
  colaId: string
  puestoId?: string
  puestoEtiqueta: string
  assignedByUid: string
  assignedByEmail?: string
  assignedAt: string
  revision: number
  /** PAUSADO: el agente no debe llamar siguientes hasta que Supervisión reactive. */
  disponibilidad?: AgenteDisponibilidad
  disponibilidadAt?: string
  disponibilidadPorUid?: string
  disponibilidadPorEmail?: string
  /** Pausa propia del agente (`pausasPresencial`) que dejó la asignación en PAUSADO. */
  pausaPresencialId?: string
}

/** Turno en anuncio / recién atendido, tal como lo muestra la TV. */
export interface ColaStateLlamado {
  turnoId: string
  codigo: string
  puestoEtiqueta?: string
  /** Marca de tiempo del anuncio vigente (ISO) — la TV la usa para resaltar / re-locutar. */
  ts: string
  /**
   * Primer llamado del turno (no se pisa en rellamada). Cronómetro de espera en
   * Ventanilla / Supervisión.
   */
  primerLlamadoAt?: string
  /** Cuando el agente inició atención — cronómetro AST en vivo. */
  inicioAtencionAt?: string
  /** Agente que opera el llamado (match Supervisión ↔ presencia). */
  agenteUid?: string
  agenteEmail?: string
  /**
   * El agente confirmó que el ciudadano llegó (`iniciarAtencion`). Mientras sea falso la TV
   * repite la locución: es la única señal que tiene para saber si el llamado surtió efecto.
   */
  atendiendo?: boolean
  /** Snapshot de zona al llamar — recepción locuta sin depender del catálogo `colas` en caliente. */
  zonaLabel?: string
  edificio?: string
  nivel?: string
}

/** Entrada de la fila de espera — solo lo mínimo para no engordar el documento. */
export interface ColaStateEnEspera {
  turnoId: string
  codigo: string
  prioridad: boolean
  /**
   * Momento en que entró a la fila (ISO). Dentro de una cola basta el orden del arreglo,
   * pero un agente que atiende varias colas necesita saber quién lleva más tiempo esperando.
   */
  desdeTs?: string
  /** Si el turno pertenece a un lote empresa. */
  grupoId?: string
  /** Representante del lote (atención colectiva). */
  grupoEsRepresentante?: boolean
}

/**
 * Estado agregado de una cola. Documento único por sede+cola (`{sedeId}_{colaId}`)
 * que concentra todo lo que la TV necesita pintar, para no leer la colección `turnos`.
 */
export interface ColaState {
  sedeId: string
  colaId: string
  /** Snapshot del `prefijoTicket` de la cola — evita que kiosco/TV lean `colas` en cada turno. */
  prefijo: string
  /** Fecha operativa vigente; si cambia, el correlativo reinicia en 1. */
  fecha: string
  /** Último correlativo emitido en `fecha`. */
  secuencia: number
  llamando: ColaStateLlamado | null
  /** Fila completa en orden de llegada (los prioritarios se eligen al llamar, no aquí). */
  espera: ColaStateEnEspera[]
  /** Últimos atendidos, tope `MAX_ATENDIDOS_RECIENTES` (solo para la TV). */
  atendidosRecientes: ColaStateLlamado[]
  totalEmitidos: number
  totalAtendidos: number
  /** Mensaje libre en la cinta inferior de la TV (opcional, editable a futuro). */
  mensajeTicker?: string
  /** Monotónico — sube en cada escritura; sirve para detectar saltos/caché obsoleta. */
  version: number
  actualizadoEn: string
}

/**
 * Proyección pública de un turno (`turnosPublicos/{turnoId}`) para la fila virtual en móvil.
 *
 * `turnos` no es legible sin sesión porque lleva PII. Esta copia mínima existe solo para que el
 * ciudadano siga su turno aunque el agente ATUS lo reencole a otra cola: sin ella, al salir de la
 * cola original su código desaparece de `colaState.espera` y no hay forma de distinguir un
 * reencolado de una atención terminada.
 *
 * Regla: acá no entra ningún dato personal. Solo lo que ya es visible en la TV.
 */
export interface TurnoPublico {
  turnoId: string
  sedeId: string
  colaId: string
  codigo: string
  estado: TurnoEstado
  prioridad: boolean
  fecha: string
  /** Snapshot de zona para indicarle a dónde dirigirse. */
  zonaLabel?: string
  edificio?: string
  nivel?: string
  /** Puesto que lo llamó, cuando aplica. */
  puestoEtiqueta?: string
  actualizadoEn: string
}

/** Estados en los que ya no hay nada que seguir: el móvil cierra el listener. */
export const TURNO_ESTADOS_TERMINALES: readonly TurnoEstado[] = [
  'ATENDIDO',
  'NO_PRESENTADO',
  'ABANDONADO',
  'CANCELADO',
]

export interface CrearTurnoInput {
  sedeId: string
  colaId: string
  servicioId: string
  /** Prefijo del ticket de la cola (ej. `A`) — se persiste en `colaState` al crear. */
  prefijo: string
  prioridad?: boolean
  edificio?: string
  nivel?: string
  zonaLabel?: string
  ciudadanoNombre?: string
  ciudadanoDui?: string
  ciudadanoTipoDoc?: string
  ciudadanoDocNorm?: string
  ciudadanoKeyAtus?: string
  requiereRegistro?: boolean
  duiVerificado?: boolean
  colaDestinoId?: string
  servicioDestinoId?: string
  origenLlegada?: OrigenLlegada
  citaCodigo?: string
  citaEnVentana?: boolean
  citaDependencia?: string
  origenDeviceCode?: string
  /** Preferencia suave de agente (corrección / vuelta por error). */
  agentePreferidoUid?: string
  agentePreferidoEmail?: string
  /** Insertar al frente de la fila (además de prioridad). */
  alFrente?: boolean
  /** Lote empresa: mismo grupoId en N turnos. */
  grupoId?: string
  grupoEtiqueta?: string
  /** Representante del lote (atención colectiva). */
  grupoEsRepresentante?: boolean
}

/** Identidad del agente que ejecuta una transición desde ventanilla. */
export interface AgenteAtencion {
  uid?: string
  email?: string
  puestoId?: string
  puestoEtiqueta?: string
}
