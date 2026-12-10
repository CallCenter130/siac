/**
 * Solicitudes de pausa pendientes para la campanita del header.
 * Solo roles que autorizan (ROOT, ADMIN, JEFE_CC, SUPERVISOR_CC).
 * Sin alcance por campaña/equipo: igual que Supervisión → Agente activo.
 */
import {
  resolverNombreColaborador,
  type DirectorioNombresColaboradores,
} from '../../../core/colaboradores/nombreColaboradorRegistrado'
import {
  esPausaPendienteCc,
  fmtDuracionSeg,
  puedeAutorizarPausaCc,
  type PausaRegistroCc,
} from '../../callcenter/lib/pausasCc'

/** Ruta de Supervisión en la pestaña Agente activo (Call Center). */
export const RUTA_SUPERVISION_AGENTES_CC = '/supervision?area=call-center&tab=agentes'

export function solicitudesPausaParaCampanita(
  rows: readonly PausaRegistroCc[],
  roles: readonly string[] | null | undefined
): PausaRegistroCc[] {
  if (!puedeAutorizarPausaCc(roles)) return []
  return rows
    .filter((p) => esPausaPendienteCc(p))
    .slice()
    .sort((a, b) =>
      (a.solicitadoEn || a.startedAt) < (b.solicitadoEn || b.startedAt) ? -1 : 1
    )
}

/** Badge de la campanita: alertas no leídas + solicitudes aún pendientes. */
export function conteoCampanita(noVistasAlertas: number, solicitudesPendientes: number): number {
  const a = Number.isFinite(noVistasAlertas) ? Math.max(0, Math.trunc(noVistasAlertas)) : 0
  const s = Number.isFinite(solicitudesPendientes)
    ? Math.max(0, Math.trunc(solicitudesPendientes))
    : 0
  return a + s
}

export function textoEsperaSolicitudPausa(
  solicitadoEn: string | undefined,
  nowMs = Date.now()
): string {
  const t = Date.parse(solicitadoEn || '')
  if (!Number.isFinite(t) || t <= 0) return ''
  const seg = Math.max(0, Math.floor((nowMs - t) / 1000))
  return `hace ${fmtDuracionSeg(seg)}`
}

export function nombreAgenteSolicitudPausa(
  p: Pick<PausaRegistroCc, 'agenteEmail'>,
  dir?: DirectorioNombresColaboradores | null
): string {
  return resolverNombreColaborador({ email: p.agenteEmail }, dir)
}
