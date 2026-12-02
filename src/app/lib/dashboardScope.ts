import {
  canAccessBuzonesCc,
  canAccessModule,
  canAccessTableroCc,
  hasAnyRole,
  veTodasLasSedes,
} from '../../core/auth/roles'
import {
  colasOperacionDesdeDirecciones,
  etiquetaAlcanceAgente,
  filtrarDireccionesPorAlcance,
  modoAlcanceAgente,
  type AlcanceAgenteModo,
} from '../../core/auth/alcance'
import { esColaRegistro } from '../../modules/presencial/lib/colaRegistro'
import type { Cola } from '../../types/siac'
import type { ColaState, MetricsDaily } from '../../types/turnos'

export type ProfileScopeLike = {
  roles?: string[]
  unidadIds?: string[]
  colaIds?: string[]
}

export type DireccionScopeLike = {
  unidadId: string
  nombre: string
  colaIds: string[]
  colas: { colaId: string; modoAtencion?: string }[]
  aliasUnidadIds?: string[]
}

export type DashboardAmbito = {
  /** Puede ver datos del módulo Call Center 130. */
  verCallCenter: boolean
  /** Puede ver estado en vivo y ranking de todo el equipo CC (Jefe/Supervisor CC/Admin). */
  verEquipoCcCompleto: boolean
  /** Puede ver métricas de buzones Gmail (Correo CC / Supervisor CC / Jefe CC / Admin). */
  verBuzonesCc: boolean
  /** Puede ver datos presenciales de Ventanilla / Toma Turno. */
  verVentanilla: boolean
  /** Puede ver sección ATUS (Registro de Usuario) si está dentro de sus colas permitidas. */
  verAtus: boolean
  /** Supervisión de sede (ve todas las colas de su sede si no está restringido por cola/unidad). */
  esSupervisorSede: boolean
  /** Alcance nacional (ROOT / ADMIN). */
  esNacional: boolean
  /** Modo de alcance presencial: COLA | UNIDAD | INTEGRAL. */
  modoPresencial: AlcanceAgenteModo
  /** Etiqueta legible del alcance presencial. */
  etiquetaPresencial: string
}

export function resolverAmbitoDashboard(
  profile: ProfileScopeLike | null | undefined
): DashboardAmbito {
  const roles = profile?.roles
  const esNacional = veTodasLasSedes(roles)
  const verEquipoCcCompleto = canAccessTableroCc(roles)
  const verCallCenter =
    canAccessModule(roles, 'CALLCENTER') || verEquipoCcCompleto
  const verBuzonesCc = canAccessBuzonesCc(roles)
  const verVentanilla = hasAnyRole(roles, [
    'ROOT',
    'ADMIN',
    'ADMIN_SEDE',
    'SUPERVISOR',
    'VENTANILLA',
  ])
  const verAtus = verVentanilla && canAccessModule(roles, 'ATUS')
  const esSupervisorSede =
    esNacional || hasAnyRole(roles, ['ADMIN_SEDE', 'SUPERVISOR'])
  const modoPresencial = modoAlcanceAgente(profile?.unidadIds, profile?.colaIds)

  return {
    verCallCenter,
    verEquipoCcCompleto,
    verBuzonesCc,
    verVentanilla,
    verAtus,
    esSupervisorSede,
    esNacional,
    modoPresencial,
    etiquetaPresencial: esNacional
      ? 'Nacional (todas las sedes y colas)'
      : esSupervisorSede && modoPresencial === 'INTEGRAL'
        ? 'Sede completa'
        : etiquetaAlcanceAgente(modoPresencial),
  }
}

/**
 * Filtra las colas activas de una sede estrictamente según el perfil del colaborador:
 * - ROOT / ADMIN: todas las colas activas de la sede.
 * - Perfil con `colaIds`: únicamente esas colas (Ventanilla según Cola).
 * - Perfil con `unidadIds`: únicamente las colas pertenecientes a sus direcciones permitidas.
 * - Supervisor / Admin Sede sin restricción de cola/unidad: todas las colas activas de la sede.
 * - Ventanilla Integral: únicamente colas en modo COLAB_INTEGRAL o MIXTO (excluye dedicación directa).
 */
export function resolverColasVisiblesDashboard(opts: {
  colasSede: Cola[]
  direccionesSede: DireccionScopeLike[]
  profile: ProfileScopeLike | null | undefined
}): Cola[] {
  const { colasSede, direccionesSede, profile } = opts
  const activas = colasSede.filter((c) => c.activo !== false)
  const roles = profile?.roles
  const ambito = resolverAmbitoDashboard(profile)

  if (!ambito.verVentanilla) return []
  if (ambito.esNacional) return activas

  if (ambito.modoPresencial === 'COLA') {
    const permitidas = new Set(profile?.colaIds || [])
    return activas.filter((c) => permitidas.has(c.colaId))
  }

  if (ambito.modoPresencial === 'UNIDAD') {
    const dirs = filtrarDireccionesPorAlcance(
      direccionesSede,
      roles,
      profile?.unidadIds,
      undefined
    )
    const ids = new Set(
      colasOperacionDesdeDirecciones(dirs, roles, undefined, 'UNIDAD')
    )
    return activas.filter((c) => ids.has(c.colaId))
  }

  // Modo INTEGRAL
  if (ambito.esSupervisorSede) {
    return activas
  }

  const dirsVisibles = filtrarDireccionesPorAlcance(
    direccionesSede,
    roles,
    profile?.unidadIds,
    profile?.colaIds
  )
  const idsIntegral = new Set(
    colasOperacionDesdeDirecciones(dirsVisibles, roles, undefined, 'INTEGRAL')
  )
  return activas.filter((c) => idsIntegral.has(c.colaId))
}

export type FilaColaDashboard = {
  colaId: string
  nombre: string
  codigo: string
  esAtus: boolean
  enEspera: number
  emitidos: number
  finalizados: number
  pendientes: number
}

export function construirResumenColasDashboard(opts: {
  colasVisibles: Cola[]
  metricsSede: MetricsDaily | null
  estadosCola: ColaState[]
  permitirAtus: boolean
}): {
  filasAtus: FilaColaDashboard[]
  filasVentanilla: FilaColaDashboard[]
  totales: { emitidos: number; finalizados: number; enEspera: number; pendientes: number }
} {
  const { colasVisibles, metricsSede, estadosCola, permitirAtus } = opts
  const estadoPorCola = new Map(estadosCola.map((e) => [e.colaId, e]))

  const filasAtus: FilaColaDashboard[] = []
  const filasVentanilla: FilaColaDashboard[] = []

  let emitidos = 0
  let finalizados = 0
  let enEspera = 0
  let pendientes = 0

  for (const cola of colasVisibles) {
    const esAtus = esColaRegistro(cola)
    if (esAtus && !permitirAtus) continue

    const m = metricsSede?.porCola?.[cola.colaId]
    const st = estadoPorCola.get(cola.colaId)
    const esperaReal = st ? st.espera.length : 0
    const em = Math.max(st?.totalEmitidos || 0, m?.emitidos || 0)
    const fin = m?.finalizados || 0
    const noPres = m?.noPresentados || 0
    const pend = st ? esperaReal + (st.llamando ? 1 : 0) : Math.max(0, em - fin - noPres)

    const fila: FilaColaDashboard = {
      colaId: cola.colaId,
      nombre: cola.nombre || cola.colaId,
      codigo: cola.codigo || '',
      esAtus,
      enEspera: esperaReal,
      emitidos: em,
      finalizados: fin,
      pendientes: pend,
    }

    if (esAtus) filasAtus.push(fila)
    else filasVentanilla.push(fila)

    emitidos += em
    finalizados += fin
    enEspera += esperaReal
    pendientes += pend
  }

  return {
    filasAtus,
    filasVentanilla,
    totales: { emitidos, finalizados, enEspera, pendientes },
  }
}
