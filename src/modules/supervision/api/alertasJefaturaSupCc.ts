/**
 * Carga (solo lectura) de las alertas de jefatura «Supervisores que requieren atención».
 *
 * Rango: desde el jueves del último ciclo cerrado hasta hoy (≤ 12 días calendario, ≤ 10 hábiles).
 * Las fuentes de hoy (checklist, huddle, QA, coaching, flash) ya las leyó «Pendientes»: aquí se
 * reutilizan y solo se leen los días ANTERIORES del rango. Además: usuarios (caché 1 h), marcas de
 * todos los supervisores del rango y gestiones largas por día (solo para las tareas de equipo).
 */
import { listarQaMetricasDiariasCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { listarCoachingCc } from '@/modules/callcenter/api/coachingCc'
import { listarChecklistTurnoCc } from '@/modules/callcenter/api/checklistTurnoCc'
import { listarHuddleCc } from '@/modules/callcenter/api/huddleCc'
import { listarFlashTurnoCc } from '@/modules/callcenter/api/flashTurnoCc'
import { diasEficienciaSup } from '../lib/eficienciaSupervisorCc'
import { INICIO_REVISION_JEFATURA, SEMANAS_REVISION_JEFATURA_MAX, periodoCerradoJueMieSup } from '../lib/alertasJefaturaSupCc'
import type { CargaPendientesSup } from './pendientesSupervisorCc'
import { fetchGestionesLargasDiaCc } from './pendientesSupervisorCc'
import { listarMarcasSupRango } from './marcasPendientesSupCc'
import { cargarEquipoUsuariosSup } from './usuariosEquipoSupCc'
import type { DatosAlertasJefaturaSup } from '../lib/alertasJefaturaSupCc'

function restarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

export type CargaAlertasJefaturaSup = Omit<DatosAlertasJefaturaSup, 'ahoraMs' | 'metas'> & { avisos: string[] }

export async function cargarAlertasJefaturaSup(opts: {
  hoy: string
  /** Datos de hoy que ya cargó «Pendientes» (se reutilizan sin leer de nuevo). */
  hoyDatos: Pick<CargaPendientesSup, 'checklists' | 'huddles' | 'qa' | 'coachings' | 'flashes' | 'gestionesLargas'>
}): Promise<CargaAlertasJefaturaSup> {
  const { hoy, hoyDatos } = opts
  const periodo = periodoCerradoJueMieSup(hoy)
  const avisos: string[] = []
  async function seguro<T>(nombre: string, p: Promise<T>, v: T): Promise<T> {
    try {
      return await p
    } catch (e) {
      avisos.push(`${nombre}: no se pudo leer (${e instanceof Error ? e.message : 'error'}).`)
      return v
    }
  }
  const ayer = restarDias(hoy, 1)
  const dias = diasEficienciaSup(periodo.desde, hoy, hoy)
  const diasPrevios = dias.filter((f) => f < hoy)
  const hayPrevios = diasPrevios.length > 0
  const desde = periodo.desde
  // Las marcas incluyen las revisiones semanales de la jefatura (hasta 8 semanas atrás).
  const desdeRevision = restarDias(hoy, 7 * SEMANAS_REVISION_JEFATURA_MAX)
  const inicioVentana = desdeRevision < INICIO_REVISION_JEFATURA ? INICIO_REVISION_JEFATURA : desdeRevision
  const desdeMarcas = inicioVentana < desde ? inicioVentana : desde

  const [equipo, qaPrev, coachPrev, chkPrev, hudPrev, flashPrev, marcas, largasPrevias] = await Promise.all([
    seguro('Usuarios', cargarEquipoUsuariosSup(), { agentes: [], supervisores: [] }),
    hayPrevios ? seguro('QA / Monitoreo', listarQaMetricasDiariasCc({ desde, hasta: ayer, max: 400 }), []) : Promise.resolve([]),
    hayPrevios ? seguro('Coaching', listarCoachingCc({ desde, hasta: ayer, max: 200 }), []) : Promise.resolve([]),
    hayPrevios ? seguro('Piso (checklist)', listarChecklistTurnoCc({ desde, hasta: ayer, max: 100 }), []) : Promise.resolve([]),
    hayPrevios ? seguro('Piso (huddle)', listarHuddleCc({ desde, hasta: ayer, max: 80 }), []) : Promise.resolve([]),
    hayPrevios ? seguro('Piso (flash)', listarFlashTurnoCc({ desde, hasta: ayer, max: 100 }), []) : Promise.resolve([]),
    seguro('Marcas de pendientes', listarMarcasSupRango(desdeMarcas, hoy), []),
    Promise.all(
      diasPrevios.map(async (f) => [f, (await seguro(`Gestiones largas ${f}`, fetchGestionesLargasDiaCc(f), [])).length] as const)
    ),
  ])

  return {
    hoy,
    supervisores: equipo.supervisores,
    checklists: [
      ...chkPrev.map((c) => ({ fecha: c.fecha, supervisorEmail: c.supervisorEmail, fase: c.fase, creadoEn: c.creadoEn, actualizadoEn: c.actualizadoEn })),
      ...hoyDatos.checklists,
    ],
    huddles: [...hudPrev, ...hoyDatos.huddles],
    qa: [...qaPrev, ...hoyDatos.qa],
    coachings: [...coachPrev, ...hoyDatos.coachings],
    flashes: [...flashPrev, ...hoyDatos.flashes],
    marcas,
    gestionesLargasPorDia: { ...Object.fromEntries(largasPrevias), [hoy]: hoyDatos.gestionesLargas.length },
    avisos,
  }
}

