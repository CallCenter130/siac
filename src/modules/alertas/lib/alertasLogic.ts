import type { SiacUserProfile } from '@/types/siac'
import type { SystemStatusDoc } from '@/types/ops'
import {
  fichaPersonalPendiente,
  showFichaPersonalHeaderAlert,
} from '@/core/auth/fichaPersonal'
import { ALERTA_SECCIONES, type SiacAlertaManual, type SiacAlertaVista } from '../types'
import { loadAlertasVistas } from './cintilloAlertas'

export {
  alertasParaCintillo,
  clavesAcuseLectura,
  loadAcusesLocales,
  loadAlertasVistas,
  markAcuseLocal,
  markAlertasVistas,
  saveAcusesLocales,
} from './cintilloAlertas'

function seccionLabel(id: string): string {
  return ALERTA_SECCIONES.find((s) => s.id === id)?.label || id
}

function audienceOk(rolesAudience: string[], userRoles: string[] | undefined): boolean {
  if (!rolesAudience.length) return true
  if (!userRoles?.length) return false
  return rolesAudience.some((r) => userRoles.includes(r))
}

/** Mensajes CC: todos (por rol) o UIDs concretos. */
export function mensajeCcAudienceOk(
  alerta: SiacAlertaManual,
  profile: SiacUserProfile | null | undefined
): boolean {
  if (!alerta.requireAck) return true
  const mode = alerta.audienceMode || 'todos'
  if (mode === 'uids') {
    const uids = alerta.audienceUids || []
    if (!uids.length) return false
    const uid = profile?.uid || ''
    return Boolean(uid && uids.includes(uid))
  }
  return audienceOk(alerta.rolesAudience, profile?.roles)
}

function listIntersect(filterIds: string[], userIds: string[]): boolean {
  if (!filterIds.length) return true
  if (!userIds.length) return false
  return filterIds.some((id) => userIds.includes(id))
}

/** Alcance por sede / dirección / jefatura (vacío = todos). */
export function scopeOk(alerta: SiacAlertaManual, profile: SiacUserProfile | null | undefined): boolean {
  const sedeUser = [
    ...(profile?.sedeFichaId ? [profile.sedeFichaId] : []),
    ...(profile?.sedeIds || []),
  ]
  const dirUser = profile?.direccionId ? [profile.direccionId] : []
  const jefUser = profile?.jefaturaId ? [profile.jefaturaId] : []

  return (
    listIntersect(alerta.sedeIds || [], sedeUser) &&
    listIntersect(alerta.direccionIds || [], dirUser) &&
    listIntersect(alerta.jefaturaIds || [], jefUser)
  )
}

/** Alertas derivadas del estado del sistema / perfil (no Firestore). */
export function buildAlertasAutomaticas(opts: {
  profile: SiacUserProfile | null | undefined
  systemStatus: SystemStatusDoc
  fichaConfigEnabled?: boolean
}): SiacAlertaVista[] {
  const out: SiacAlertaVista[] = []
  const fichaConfigEnabled = opts.fichaConfigEnabled !== false

  if (opts.systemStatus.enabled) {
    out.push({
      id: 'auto:mantenimiento',
      origen: 'automatica',
      titulo: 'Modo mantenimiento',
      mensaje: opts.systemStatus.mensaje || 'El sistema está en modo mantenimiento.',
      seccion: seccionLabel('SISTEMA'),
      mostrarCintillo: true,
      accion: { tipo: 'ruta', to: '/mantenimiento' },
      prioridad: 10,
    })
  }

  if (showFichaPersonalHeaderAlert(opts.profile, fichaConfigEnabled)) {
    out.push({
      id: 'auto:ficha',
      origen: 'automatica',
      titulo: 'Ficha personal pendiente',
      mensaje: 'Complete su ficha personal. Puede hacerlo ahora o más tarde.',
      seccion: seccionLabel('FICHA'),
      mostrarCintillo: true,
      accion: { tipo: 'ficha' },
      prioridad: 20,
    })
  } else if (fichaPersonalPendiente(opts.profile, fichaConfigEnabled)) {
    out.push({
      id: 'auto:ficha',
      origen: 'automatica',
      titulo: 'Ficha personal pendiente',
      mensaje: 'Debe completar su ficha personal para continuar.',
      seccion: seccionLabel('FICHA'),
      mostrarCintillo: false,
      accion: { tipo: 'ficha' },
      prioridad: 20,
    })
  }

  return out
}

export function manualesAVista(
  rows: SiacAlertaManual[],
  profile: SiacUserProfile | null | undefined
): SiacAlertaVista[] {
  return rows
    .filter(
      (a) =>
        a.activa &&
        (a.requireAck
          ? mensajeCcAudienceOk(a, profile)
          : audienceOk(a.rolesAudience, profile?.roles)) &&
        scopeOk(a, profile)
    )
    .map((a) => ({
      id: `manual:${a.alertaId}`,
      origen: 'manual' as const,
      titulo: a.titulo,
      mensaje: a.mensaje,
      seccion: seccionLabel(a.seccion),
      mostrarCintillo: a.mostrarCintillo,
      accion: a.requireAck
        ? ({ tipo: 'confirmar_lectura' } as const)
        : a.linkTo
          ? ({ tipo: 'ruta', to: a.linkTo } as const)
          : ({ tipo: 'ninguna' } as const),
      prioridad: a.prioridad,
      updatedAt: a.updatedAt,
      requireAck: a.requireAck === true,
      alertaId: a.alertaId,
    }))
}

export function mergeAlertas(
  automaticas: SiacAlertaVista[],
  manuales: SiacAlertaVista[]
): SiacAlertaVista[] {
  return [...automaticas, ...manuales].sort(
    (a, b) => a.prioridad - b.prioridad || a.titulo.localeCompare(b.titulo)
  )
}

/**
 * No vistas: mensajes requireAck usan acuses Firestore;
 * el resto usa localStorage.
 */
export function countAlertasNoVistas(
  alertas: SiacAlertaVista[],
  acksConfirmados: Set<string>
): number {
  const vistas = loadAlertasVistas()
  return alertas.filter((a) => {
    if (a.requireAck && a.alertaId) {
      return !acksConfirmados.has(a.alertaId)
    }
    return !vistas.has(a.id)
  }).length
}

export function alertasPendientesAck(
  alertas: SiacAlertaVista[],
  acksConfirmados: Set<string>
): SiacAlertaVista[] {
  return alertas
    .filter((a) => a.requireAck && a.alertaId && !acksConfirmados.has(a.alertaId))
    .sort((a, b) => a.prioridad - b.prioridad)
}
