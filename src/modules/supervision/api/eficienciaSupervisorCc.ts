/**
 * Carga de datos de «Eficiencia de supervisores» (solo lectura, solo jefatura, bajo demanda).
 * Lecturas acotadas: rango ≤ 14 días hábiles; QA, coaching, checklist, huddle y flash con tope
 * propio; marcas (1 doc por supervisor y día); gestiones largas (una consulta filtrada por día,
 * solo cuesta lo que devuelve).
 */
import { hasAnyRole, hasFirebaseConfig } from '@/core'
import { listarMonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { listarCoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarChecklistTurnoCc } from '@/modules/callcenter/api/checklistTurnoCc'
import { listarHuddleCc } from '@/modules/callcenter/api/huddleCc'
import { listarFlashTurnoCc } from '@/modules/callcenter/api/flashTurnoCc'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import type { PersonaSup } from '../lib/gestionSupervisionCc'
import {
  diasEficienciaSup,
  type DatosEficienciaSup,
} from '../lib/eficienciaSupervisorCc'
import { fetchGestionesLargasDiaCc } from './pendientesSupervisorCc'
import { listarMarcasSupRango } from './marcasPendientesSupCc'

export type CargaEficienciaSup = Omit<DatosEficienciaSup, 'metas' | 'hoy' | 'ahoraMs' | 'desde' | 'hasta'> & {
  avisos: string[]
}

export async function cargarEficienciaSupervisoresCc(opts: {
  desde: string
  hasta: string
  hoy: string
}): Promise<CargaEficienciaSup> {
  const vacio: CargaEficienciaSup = {
    supervisores: [], checklists: [], huddles: [], qa: [], coachings: [], flashes: [], marcas: [],
    gestionesLargasPorDia: {}, avisos: [],
  }
  if (!hasFirebaseConfig()) return vacio
  const dias = diasEficienciaSup(opts.desde, opts.hasta, opts.hoy)
  if (!dias.length) return vacio
  const desde = dias[0]
  const hasta = dias[dias.length - 1]
  const avisos: string[] = []
  async function seguro<T>(nombre: string, p: Promise<T>, v: T): Promise<T> {
    try {
      return await p
    } catch (e) {
      const m = e instanceof Error ? e.message : 'error'
      avisos.push(`${nombre}: no se pudo leer (${m}).`)
      return v
    }
  }
  const [users, qa, coachings, checklists, huddles, flashes, marcas, largas] = await Promise.all([
    seguro('Usuarios', fetchUsers(), []),
    seguro('QA / Monitoreo', listarMonitoreoCalidadCc({ desde, hasta, max: 200 }), []),
    seguro('Coaching', listarCoachingCc({ desde, hasta: opts.hoy, max: 200 }), []),
    seguro('Piso (checklist)', listarChecklistTurnoCc({ desde, hasta, max: 100 }), []),
    seguro('Piso (huddle)', listarHuddleCc({ desde, hasta, max: 80 }), []),
    seguro('Piso (flash)', listarFlashTurnoCc({ desde, hasta, max: 100 }), []),
    seguro('Marcas de pendientes', listarMarcasSupRango(desde, hasta), []),
    Promise.all(
      dias.map(async (f) => [f, (await seguro(`Gestiones largas ${f}`, fetchGestionesLargasDiaCc(f), [])).length] as const)
    ),
  ])
  for (const [n, rows, tope] of [['QA / Monitoreo', qa.length, 200], ['Coaching', coachings.length, 200], ['Piso (checklist)', checklists.length, 100]] as const) {
    if (rows >= tope) avisos.push(`${n}: se leyeron ${tope} registros (tope). Acorte el rango para ver todo.`)
  }
  const supervisores: PersonaSup[] = users
    .filter((u) => u.activo !== false && u.email && hasAnyRole(u.roles, ['SUPERVISOR_CC']))
    .map((u) => ({
      email: u.email.trim().toLowerCase(),
      nombre: [u.nombres, u.apellidos].filter(Boolean).join(' ').trim() || u.email,
    }))
  return {
    supervisores,
    checklists: checklists.map((c) => ({
      fecha: c.fecha,
      supervisorEmail: c.supervisorEmail,
      fase: c.fase,
      creadoEn: c.creadoEn,
      actualizadoEn: c.actualizadoEn,
    })),
    huddles,
    qa,
    coachings,
    flashes,
    marcas,
    gestionesLargasPorDia: Object.fromEntries(largas),
    avisos,
  }
}
