import { doc, setDoc, updateDoc } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'

export const COL_EVIDENCIA_LLAMADA = 'ccEvidenciaLlamadaEstado'

export type EvidenciaLlamadaEstadoDoc = {
  uid: string
  email: string
  nombre: string
  roles: string[]
  estado: 'pausa' | 'calificando'
  tipoPausa: string | null
  estadoDesde: string | null
  duracionEstado: string
  telefono: string
  callId: string
  extension: string
  tipoNumero: string
  cola: string
  ts: string
  ruta: string
  origenDeteccion: 'bridge_dms'
  capturaEstado: 'pendiente' | 'enviada' | 'error' | 'cupo' | 'duplicada'
  capturaDetalle: string | null
  creadoEn: string
}

export async function guardarEvidenciaLlamadaEstado(
  id: string,
  data: EvidenciaLlamadaEstadoDoc
): Promise<void> {
  await setDoc(doc(getSiacFirestore(), COL_EVIDENCIA_LLAMADA, id), data)
}

export async function marcarCapturaEvidencia(
  id: string,
  capturaEstado: EvidenciaLlamadaEstadoDoc['capturaEstado'],
  capturaDetalle: string | null
): Promise<void> {
  await updateDoc(doc(getSiacFirestore(), COL_EVIDENCIA_LLAMADA, id), {
    capturaEstado,
    capturaDetalle,
  })
}
