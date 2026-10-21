import { puedeCapturarPantallaCc } from '@/core/auth/roles'
import { enviarCapturaPantalla } from '@/modules/capturas/api/enviarCaptura'
import { armarCuerpoCaptura } from '@/modules/capturas/lib/imagenCaptura'
import { capturarVistaApp } from '@/modules/capturas/lib/tomarCaptura'
import {
  marcarCapturaEvidencia,
  guardarEvidenciaLlamadaEstado,
  type EvidenciaLlamadaEstadoDoc,
} from '../api/evidenciaLlamadaEstado'
import {
  duracionEnEstado,
  marcaTiempoElSalvador,
  textoAvisoLlamada,
  type EstadoNoDisponibleCc,
} from './evidenciaLlamadaEstado'

const CUPOS: number[] = []
const CUPOS_MAX = 6
const CUPOS_VENTANA_MS = 10 * 60 * 1000

function cupoClienteOk(ahora: number): boolean {
  while (CUPOS.length && ahora - CUPOS[0] > CUPOS_VENTANA_MS) CUPOS.shift()
  if (CUPOS.length >= CUPOS_MAX) return false
  CUPOS.push(ahora)
  return true
}

export function logEvidencia(mensaje: string, extra?: unknown): void {
  if (extra !== undefined) console.warn('[siac-evidencia]', mensaje, extra)
  else console.warn('[siac-evidencia]', mensaje)
}

export type DisparoEvidenciaInput = {
  id: string
  uid: string
  email: string
  nombre: string
  roles: string[]
  estado: EstadoNoDisponibleCc
  tipoPausa: string | null
  desdeMs: number | null
  telefono: string
  callId: string
  extension: string
  tipoNumero: string
  cola: string
  ruta: string
  getIdToken: () => Promise<string>
  /** Pruebas: sustituye la espera a que pinte la llamada entrante. */
  esperarPintado?: () => Promise<void>
  ahoraMs?: number
}

async function esperarPintadoDefault(): Promise<void> {
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 350)
  })
}

/**
 * No espera al teléfono: el llamador no debe hacer await.
 * Un fallo queda en consola y, si alcanzó, en el documento.
 */
export async function dispararEvidenciaLlamada(input: DisparoEvidenciaInput): Promise<void> {
  const ahora = input.ahoraMs ?? Date.now()
  const ts = marcaTiempoElSalvador(ahora)
  const desde = input.desdeMs ? marcaTiempoElSalvador(input.desdeMs) : null
  const duracion = duracionEnEstado(input.desdeMs, ahora)
  const aviso = textoAvisoLlamada({
    nombre: input.nombre,
    email: input.email,
    estado: input.estado,
    tipoPausa: input.tipoPausa,
    desde,
    duracion,
    telefono: input.telefono,
    callId: input.callId,
    extension: input.extension,
    cola: input.cola,
    ts,
    ruta: input.ruta,
  })
  const docu: EvidenciaLlamadaEstadoDoc = {
    uid: input.uid,
    email: input.email,
    nombre: input.nombre,
    roles: input.roles,
    estado: input.estado,
    tipoPausa: input.tipoPausa,
    estadoDesde: desde,
    duracionEstado: duracion,
    telefono: input.telefono,
    callId: input.callId,
    extension: input.extension,
    tipoNumero: input.tipoNumero,
    cola: input.cola,
    ts,
    ruta: input.ruta,
    origenDeteccion: 'bridge_dms',
    capturaEstado: 'pendiente',
    capturaDetalle: null,
    creadoEn: ts,
  }

  try {
    await guardarEvidenciaLlamadaEstado(input.id, docu)
  } catch (err) {
    logEvidencia('No se pudo guardar la evidencia en Firestore.', err)
  }

  if (!puedeCapturarPantallaCc(input.roles)) {
    logEvidencia('Sin rol de Call Center: no se envía la captura automática.')
    return
  }
  if (!cupoClienteOk(ahora)) {
    logEvidencia('Cupo local de capturas automáticas (6 / 10 min).')
    try {
      await marcarCapturaEvidencia(input.id, 'cupo', 'cupo local')
    } catch (err) {
      logEvidencia('No se pudo marcar el cupo en Firestore.', err)
    }
    return
  }

  try {
    await (input.esperarPintado || esperarPintadoDefault)()
    const png = await capturarVistaApp()
    const token = await input.getIdToken()
    const cuerpo = armarCuerpoCaptura({
      idToken: token,
      imageBase64: png,
      motivo: aviso,
      nombre: input.nombre,
      ruta: input.ruta,
      modo: 'vista',
      origen: 'automatica',
      callKey: input.id,
      estado: input.estado,
      tipoPausa: input.tipoPausa || '',
      duracionEstado: duracion,
      telefono: input.telefono,
      callId: input.callId,
      extension: input.extension,
      cola: input.cola,
    })
    await enviarCapturaPantalla(cuerpo)
    try {
      await marcarCapturaEvidencia(input.id, 'enviada', null)
    } catch (err) {
      logEvidencia('La captura salió, pero no se actualizó el documento.', err)
    }
  } catch (err) {
    logEvidencia('Falló la captura automática.', err)
    const detalle = err instanceof Error ? err.message : String(err)
    try {
      await marcarCapturaEvidencia(input.id, 'error', detalle.slice(0, 300))
    } catch (markErr) {
      logEvidencia('No se pudo marcar el error en Firestore.', markErr)
    }
  }
}
