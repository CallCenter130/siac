/**
 * Persistencia: crear LIST_MOTIV + desactivar LIST_TRAM origen.
 * Un solo bump de listasMeta (evita 2× getDoc+setDoc de meta).
 */
import type { ListaMaestraDoc } from '../../../types/siac'
import { bumpListasMeta, upsertListaMaestra } from './catalog'
import {
  planearMoverListTramAMotivo,
  type MoverListTramAMotivoPlan,
} from '../lib/moverListTramAMotivoCc'

export type MoverListTramAMotivoResult = MoverListTramAMotivoPlan & {
  ok: true
}

export async function moverListTramAMotivoCc(opts: {
  origen: ListaMaestraDoc
  padreCod: string
  listas: ListaMaestraDoc[]
  servicioIdKb?: string
  actorEmail?: string
}): Promise<MoverListTramAMotivoResult> {
  const plan = planearMoverListTramAMotivo({
    origen: opts.origen,
    padreCod: opts.padreCod,
    listas: opts.listas,
    servicioIdKb: opts.servicioIdKb,
  })

  await upsertListaMaestra(plan.motivoNuevo, opts.actorEmail, { skipBump: true })
  await upsertListaMaestra(plan.origenDesactivar, opts.actorEmail, { skipBump: true })
  await bumpListasMeta(opts.actorEmail || 'siac-mant')

  return { ok: true, ...plan }
}
