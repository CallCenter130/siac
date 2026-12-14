/**
 * Alertas quitadas por la jefatura (ROOT, ADMIN, JEFE_CC) — lógica pura.
 *
 * Una alerta vencida que ya no se puede corregir (p. ej. la apertura de Piso de un día pasado, que
 * solo se llena en tiempo real) puede ser quitada por la jefatura con un motivo obligatorio.
 * Quitarla solo la saca de «Pendientes», de la franja y de los contadores. En «Eficiencia
 * supervisores» la tarea conserva su resultado (no cumplida / tarde) y muestra
 * «Alerta quitada por <jefe> el <fecha hora>: <motivo>».
 */

import { resolverNombreColaborador } from '../../../core/colaboradores/nombreColaboradorRegistrado'
import { ETIQUETA_CUMPLIMIENTO_SUP, type FilaEficienciaSup } from './eficienciaSupervisorCc'
import { hhmmSvDeMs } from './pendientesSupervisorCc'

/** Colección `ccAlertasQuitadasSup`. */
export const COL_ALERTAS_QUITADAS_SUP = 'ccAlertasQuitadasSup'

export const MOTIVOS_QUITAR_ALERTA_SUP = [
  { id: 'no_registrado', label: 'No se registró en la fecha y ya no se puede corregir' },
  { id: 'ausencia', label: 'Ausencia, permiso, incapacidad o vacaciones del supervisor' },
  { id: 'falla', label: 'Falla de planta, Bridge o SIAC' },
  { id: 'turno', label: 'Turno u horario distinto al supuesto' },
  { id: 'otro', label: 'Otro (explique en el comentario)' },
] as const
export type MotivoQuitarAlertaSup = (typeof MOTIVOS_QUITAR_ALERTA_SUP)[number]['id']

export const MAX_COMENTARIO_QUITAR = 500

export type TipoAlertaQuitadaSup = 'tarea' | 'periodo'

export type AlertaQuitadaSup = {
  /** Fecha de la tarea (YYYY-MM-DD) o jueves de inicio del ciclo cerrado. */
  fecha: string
  /** Id de la tarea (`apertura`, `huddle`, `cortes-planta`, `revision-jefatura:AAAA-MM-DD`…) o `periodo`. */
  tareaId: string
  /** Supervisor al que corresponde; '' para tareas del equipo. */
  supervisorEmail: string
  tipo: TipoAlertaQuitadaSup
  motivo: MotivoQuitarAlertaSup
  comentario: string
  quitadaPorEmail: string
  quitadaEn: string
  /** false = la jefatura la reactivó (queda el rastro). */
  activa: boolean
}

const claveEmail = (e: string) => e.trim().toLowerCase().replace(/[.@]/g, '_')
const seguro = (s: string) => s.replace(/[^A-Za-z0-9:._-]/g, '_')

/** Id del documento: `{fecha}_{tareaId}_{supervisor|equipo}`. */
export function idAlertaQuitadaSup(fecha: string, tareaId: string, supervisorEmail: string): string {
  return `${fecha}_${seguro(tareaId)}_${supervisorEmail ? claveEmail(supervisorEmail) : 'equipo'}`
}

/** Clave en memoria para buscar si una alerta está quitada. */
export function claveAlertaQuitadaSup(fecha: string, tareaId: string, supervisorEmail: string): string {
  return `${fecha}|${tareaId}|${supervisorEmail.trim().toLowerCase()}`
}

export function etiquetaMotivoQuitarSup(m: string): string {
  return MOTIVOS_QUITAR_ALERTA_SUP.find((x) => x.id === m)?.label ?? m
}

/** Mapa clave → alerta quitada activa. */
export function mapaAlertasQuitadasSup(lista: AlertaQuitadaSup[]): Map<string, AlertaQuitadaSup> {
  const m = new Map<string, AlertaQuitadaSup>()
  for (const a of lista) if (a.activa) m.set(claveAlertaQuitadaSup(a.fecha, a.tareaId, a.supervisorEmail), a)
  return m
}

/** Busca la alerta quitada de una tarea: primero la del supervisor, luego la del equipo. */
export function buscarAlertaQuitadaSup(
  mapa: Map<string, AlertaQuitadaSup>,
  fecha: string,
  tareaId: string,
  supervisorEmail: string
): AlertaQuitadaSup | undefined {
  return (
    mapa.get(claveAlertaQuitadaSup(fecha, tareaId, supervisorEmail)) ??
    (supervisorEmail ? mapa.get(claveAlertaQuitadaSup(fecha, tareaId, '')) : undefined)
  )
}

/** «09/12/2026 15:40» en hora SV. */
export function fechaHoraLegibleSup(iso: string): string {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms - 6 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

/** «Alerta quitada por x el 09/12/2026 15:40: motivo · comentario». */
export function textoAlertaQuitadaSup(
  a: AlertaQuitadaSup,
  /** Nombre de quien quitó la alerta según registro; sin él se usa el usuario del correo. */
  nombrePor?: (email: string) => string
): string {
  const motivo = [etiquetaMotivoQuitarSup(a.motivo), a.comentario.trim()].filter(Boolean).join(' · ')
  const quien = a.quitadaPorEmail
    ? nombrePor
      ? nombrePor(a.quitadaPorEmail)
      : resolverNombreColaborador({ email: a.quitadaPorEmail })
    : ''
  return `Alerta quitada por ${quien} el ${fechaHoraLegibleSup(a.quitadaEn)}: ${motivo}`
}


/** Tareas que son del equipo (o de la jefatura), no de un supervisor concreto. */
export const TAREAS_EQUIPO_SUP = [
  'cortes-planta',
  'pausas-pendientes',
  'alertas-planta',
  'gestiones-largas',
  'incidentes-abiertos',
  'informe-semanal',
  'kpi-semana-cerrada',
] as const

export function esTareaEquipoSup(tareaId: string): boolean {
  return (TAREAS_EQUIPO_SUP as readonly string[]).includes(tareaId) || tareaId.startsWith('revision-jefatura:')
}

/** Objetivo para quitar una tarea de la lista «Pendientes» de hoy. Las revisiones de jefatura se guardan con el jueves del ciclo y como equipo. */
export function objetivoTareaListaSup(t: { id: string; titulo: string; horaLimite: string | null }, hoy: string, yoEmail: string) {
  // Tareas del equipo (cortes de planta, pausas, alertas de planta, gestiones largas, incidentes, informe y KPI
  // del jueves) y la revisión de jefatura se guardan como equipo ('') para que desaparezcan para todos.
  const equipo = esTareaEquipoSup(t.id)
  return {
    fecha: t.id.startsWith('revision-jefatura:') ? t.id.slice(t.id.indexOf(':') + 1) : hoy,
    tareaId: t.id,
    supervisorEmail: equipo ? '' : yoEmail.trim().toLowerCase(),
    tipo: 'tarea' as const,
    descripcion: `${t.titulo}${t.horaLimite ? ` (límite ${t.horaLimite})` : ''}${t.id.startsWith('revision-jefatura:') ? '' : ` · ${hoy}`}`,
  }
}

function csvEscape(v: string | number): string {
  const s = String(v)
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV de «Eficiencia supervisores»: una fila por tarea y día, con la marca de alerta quitada. */
export function csvEficienciaSup(filas: FilaEficienciaSup[], quitadas: Map<string, AlertaQuitadaSup>): string {
  const lineas = [
    ['supervisor', 'correo', 'dia', 'tarea', 'hora_limite', 'registrada', 'resultado', 'atraso_min', 'alerta_quitada', 'quitada_por', 'quitada_el', 'motivo', 'comentario']
      .map(csvEscape)
      .join(','),
  ]
  for (const f of filas) {
    for (const r of [...f.registros].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horaLimite.localeCompare(b.horaLimite))) {
      const q = buscarAlertaQuitadaSup(quitadas, r.fecha, r.tareaId, f.email)
      lineas.push(
        [
          f.nombre,
          f.email,
          r.fecha,
          r.titulo,
          r.horaLimite,
          r.hechaMs ? hhmmSvDeMs(r.hechaMs) : '',
          ETIQUETA_CUMPLIMIENTO_SUP[r.estado],
          r.atrasoMin ?? '',
          q ? 'Sí' : 'No',
          q?.quitadaPorEmail ?? '',
          q ? fechaHoraLegibleSup(q.quitadaEn) : '',
          q ? etiquetaMotivoQuitarSup(q.motivo) : '',
          q?.comentario ?? '',
        ]
          .map(csvEscape)
          .join(',')
      )
    }
  }
  return '\ufeff' + lineas.join('\r\n')
}

/** Tareas del rango cuya alerta fue quitada por la jefatura. */
export function contarQuitadasFilaSup(f: FilaEficienciaSup, quitadas: Map<string, AlertaQuitadaSup>): number {
  return f.registros.filter((r) => buscarAlertaQuitadaSup(quitadas, r.fecha, r.tareaId, f.email)).length
}
