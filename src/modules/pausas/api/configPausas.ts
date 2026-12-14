/**
 * Lectura en vivo y guardado auditado de `configPausas/{area}`.
 * Guardar escribe el documento + `auditLog` en el mismo lote (upsertAuditado) y deja además
 * un evento legible por Supervisión en `pausasAuditoria`.
 */
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore'
import { getSiacFirestore, hasFirebaseConfig, upsertAuditado } from '@/core'
import { siguienteTicketSiac } from '@/core/ticketSecuencia'
import {
  configPausasParaGuardar,
  defaultsConfigPausas,
  modoLimitePausa,
  normalizarConfigPausas,
  tiposConAutorizacion,
  validarConfigPausas,
  type AreaPausa,
  type ConfigPausasArea,
} from '../lib/configPausas'
import { registrarEventoPausa } from './auditoriaPausas'

export const COL_CONFIG_PAUSAS = 'configPausas'

export function subscribeConfigPausas(
  area: AreaPausa,
  onData: (cfg: ConfigPausasArea, existe: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!hasFirebaseConfig()) {
    onData(defaultsConfigPausas(area), false)
    return () => undefined
  }
  return onSnapshot(
    doc(getSiacFirestore(), COL_CONFIG_PAUSAS, area),
    (snap) => {
      onData(normalizarConfigPausas(area, snap.exists() ? snap.data() : null), snap.exists())
    },
    (err) => {
      // Sin permiso o reglas aún sin desplegar: se sigue con los valores de fábrica.
      onData(defaultsConfigPausas(area), false)
      onError?.(err)
    }
  )
}

function resumenCambios(antes: ConfigPausasArea, despues: ConfigPausasArea): string {
  const cambios: string[] = []
  const previos = new Map(antes.tipos.map((t) => [t.codigo, t]))
  for (const t of despues.tipos) {
    const a = previos.get(t.codigo)
    if (!a) {
      cambios.push(`+${t.codigo}`)
      continue
    }
    const d: string[] = []
    if (a.label !== t.label) d.push(`nombre «${t.label}»`)
    if (a.duracionMaxMin !== t.duracionMaxMin) d.push(`${a.duracionMaxMin ?? '∞'}→${t.duracionMaxMin ?? '∞'} min`)
    if (a.maxPorDia !== t.maxPorDia) d.push(`cantidad ${a.maxPorDia ?? '∞'}→${t.maxPorDia ?? '∞'}/día`)
    if (a.alSuperarCantidad !== t.alSuperarCantidad) {
      d.push(t.alSuperarCantidad === 'EXCESO' ? 'al superar la cantidad: marca exceso' : 'al superar la cantidad: no permite')
    }
    if (modoLimitePausa(a) !== modoLimitePausa(t)) {
      d.push(t.bolsaDiariaMin != null ? 'modo bolsa diaria' : 'modo por pausa')
    }
    if ((a.bolsaDiariaMin ?? null) !== (t.bolsaDiariaMin ?? null)) {
      d.push(`bolsa ${a.bolsaDiariaMin ?? 'sin bolsa'}→${t.bolsaDiariaMin ?? 'sin bolsa'} min/día`)
    }
    if (a.requiereAutorizacion !== t.requiereAutorizacion) {
      d.push(t.requiereAutorizacion ? 'pide autorización' : 'sin autorización')
    }
    if (a.activo !== t.activo) d.push(t.activo ? 'activada' : 'desactivada')
    if (a.requiereDetalle !== t.requiereDetalle) d.push(t.requiereDetalle ? 'exige detalle' : 'detalle opcional')
    if (a.cuentaComoProductiva !== t.cuentaComoProductiva) {
      d.push(t.cuentaComoProductiva ? 'productiva' : 'no productiva')
    }
    if (d.length) cambios.push(`${t.codigo}: ${d.join(', ')}`)
  }
  if (antes.autorizanRoles.join(',') !== despues.autorizanRoles.join(',')) {
    cambios.push(`autorizan: ${despues.autorizanRoles.join(', ')}`)
  }
  if (antes.alertaExcesoMin !== despues.alertaExcesoMin) {
    cambios.push(`alerta +${despues.alertaExcesoMin} min`)
  }
  return cambios.join(' · ').slice(0, 900) || 'Sin cambios de valores'
}

export async function guardarConfigPausas(input: {
  antes: ConfigPausasArea
  cfg: ConfigPausasArea
  motivo: string
}): Promise<{ rev: number }> {
  const motivo = input.motivo.trim()
  if (motivo.length < 5) throw new Error('Escriba el motivo del cambio (mínimo 5 caracteres).')
  const errores = validarConfigPausas(input.cfg)
  if (errores.length) throw new Error(errores.join(' '))
  const ticket = await siguienteTicketSiac()
  const res = await upsertAuditado({
    ref: doc(getSiacFirestore(), COL_CONFIG_PAUSAS, input.cfg.area),
    data: configPausasParaGuardar(input.cfg),
    motivo: `Administrador de pausas: ${motivo}`.slice(0, 180),
    ticket,
  })
  await registrarEventoPausa({
    area: input.cfg.area,
    accion: 'CONFIG',
    motivo,
    detalle: `${ticket} · rev ${res.rev} · ${resumenCambios(input.antes, input.cfg)} · autorización: ${
      tiposConAutorizacion(input.cfg).join(', ') || 'ninguna'
    }`,
  }).catch(() => undefined)
  return res
}
