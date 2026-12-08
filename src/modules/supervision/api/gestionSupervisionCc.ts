/**
 * Carga de datos para Supervisión → Gestión de supervisión (solo lectura).
 * Reutiliza las consultas de cada pestaña; no escribe nada ni requiere reglas nuevas.
 */
import { collection, getDocs, query, where } from 'firebase/firestore'
import { getSiacFirestore, hasAnyRole, hasFirebaseConfig } from '@/core'
import { fetchPausasRangoEquipoCc } from '@/modules/callcenter/api/pausasCc'
import { listarMonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { listarCoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarPipCc } from '@/modules/callcenter/api/pipCc'
import { listarChecklistTurnoCc } from '@/modules/callcenter/api/checklistTurnoCc'
import { listarHuddleCc } from '@/modules/callcenter/api/huddleCc'
import { listarFlashTurnoCc } from '@/modules/callcenter/api/flashTurnoCc'
import { listarIncidentesCc } from '@/modules/callcenter/api/incidentesCc'
import { listarCumplimientoCc } from '@/modules/callcenter/api/cumplimientoCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import {
  fechasRangoSup,
  type CapturaSupIn,
  type CoachingSupIn,
  type DatosGestionSupervisionCc,
  type PersonaSup,
} from '../lib/gestionSupervisionCc'

function restarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

async function capturasConAutor(desde: string, hasta: string): Promise<CapturaSupIn[]> {
  const q = query(
    collection(getSiacFirestore(), 'ccDesempenoCapturas'),
    where('fecha', '>=', desde),
    where('fecha', '<=', hasta)
  )
  const snap = await getDocs(q)
  const out: CapturaSupIn[] = []
  for (const d of snap.docs) {
    const x = d.data() as {
      fecha?: string
      bucket?: string
      estado?: string
      capturadoPor?: string
      metricas?: { noContestadas?: number }
    }
    if (x.estado !== 'ok' || !x.fecha || !x.bucket || !x.metricas) continue
    out.push({
      fecha: x.fecha,
      bucket: x.bucket,
      capturadoPor: String(x.capturadoPor || '').toLowerCase(),
      noContestadas: Number(x.metricas.noContestadas) || 0,
    })
  }
  return out
}

function nombreUsuario(u: { nombres?: string; apellidos?: string; email: string }): string {
  return [u.nombres, u.apellidos].filter(Boolean).join(' ').trim() || u.email
}

export type CargaGestionSupervisionCc = {
  datos: DatosGestionSupervisionCc
  coachingHastaHoy: CoachingSupIn[]
  supervisores: PersonaSup[]
  agentes: PersonaSup[]
  /** Fuentes que fallaron o llegaron al tope de lectura (se muestran como aviso, no se inventan). */
  avisos: string[]
}

export async function cargarGestionSupervisionCc(opts: {
  desde: string
  hasta: string
  hoy: string
}): Promise<CargaGestionSupervisionCc> {
  const vacio: CargaGestionSupervisionCc = {
    datos: {
      pausas: [], qa: [], coaching: [], pip: [], checklists: [], huddles: [],
      flashes: [], incidentes: [], cumplimientos: [], capturas: [],
    },
    coachingHastaHoy: [],
    supervisores: [],
    agentes: [],
    avisos: [],
  }
  if (!hasFirebaseConfig()) return vacio
  const { desde, hasta, hoy } = opts
  const tope = hasta < hoy ? hasta : hoy
  const avisos: string[] = []

  async function seguro<T>(nombre: string, p: Promise<T[]>, max?: number): Promise<T[]> {
    try {
      const r = await p
      if (max && r.length >= max) {
        avisos.push(`${nombre}: se leyeron ${max} registros (tope). Reduzca el rango para ver todo.`)
      }
      return r
    } catch (e) {
      avisos.push(`${nombre}: no se pudo leer (${e instanceof Error ? e.message : 'error'}).`)
      return []
    }
  }

  const [pausas, qa, coaching, coachingHastaHoy, pip, checklists, huddles, flashes, incidentes, cumplimientos, capturas, users] =
    await Promise.all([
      seguro('Pausas', fetchPausasRangoEquipoCc(fechasRangoSup(desde, tope))),
      seguro('QA / Monitoreo', listarMonitoreoCalidadCc({ desde, hasta, max: 200 }), 200),
      seguro('Coaching', listarCoachingCc({ desde, hasta, max: 200 }), 200),
      seguro('Coaching (retro)', listarCoachingCc({ desde, hasta: hoy > hasta ? hoy : hasta, max: 200 }), 200),
      seguro('PIP', listarPipCc({ desde: restarDias(desde, 120), hasta, max: 100 }), 100),
      seguro('Piso (checklist)', listarChecklistTurnoCc({ desde, hasta, max: 100 }), 100),
      seguro('Piso (huddle)', listarHuddleCc({ desde, hasta, max: 80 }), 80),
      seguro('Piso (flash)', listarFlashTurnoCc({ desde, hasta, max: 100 }), 100),
      seguro('Incidentes', listarIncidentesCc({ desde, hasta, max: 150 }), 150),
      seguro('Cumplimiento', listarCumplimientoCc({ desde, hasta, max: 100 }), 100),
      seguro('Capturas de planta', capturasConAutor(desde, hasta)),
      seguro('Usuarios', fetchUsers()),
    ])

  const activos = users.filter((u) => u.activo !== false && u.email)
  const supervisores: PersonaSup[] = activos
    .filter((u) => hasAnyRole(u.roles, ['SUPERVISOR_CC', 'JEFE_CC']))
    .map((u) => ({ email: u.email.trim().toLowerCase(), nombre: nombreUsuario(u) }))
  const agentes: PersonaSup[] = activos
    .filter(
      (u) =>
        hasAnyRole(u.roles, ['AGENTE_CC', 'CORREO_CC']) &&
        !hasAnyRole(u.roles, ['SUPERVISOR_CC', 'JEFE_CC', 'ADMIN', 'ROOT'])
    )
    .map((u) => ({ email: u.email.trim().toLowerCase(), nombre: nombreUsuario(u) }))

  return {
    datos: {
      pausas,
      qa,
      coaching,
      pip,
      checklists: checklists.map((c) => ({
        fecha: c.fecha,
        turno: c.turno,
        supervisorEmail: c.supervisorEmail,
        fase: c.fase,
      })),
      huddles,
      flashes,
      incidentes,
      cumplimientos,
      capturas,
    },
    coachingHastaHoy,
    supervisores,
    agentes,
    avisos,
  }
}
