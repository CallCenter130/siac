/**
 * Consulta de gestiones CC por usuario. Solo `getDocs` (sin suscripción),
 * igualdad exacta + límite 50. Costo = documentos devueltos (mín. 1 lectura por
 * consulta, aunque no haya resultados). El detalle sale de los mismos documentos.
 */
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where, type Query } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import {
  LIMITE_CONSULTA_GESTIONES_CC,
  mapGestionConsultaCc,
  unirFilasConsultaCc,
  type ConsultaGestionSpecCc,
  type FilaGestionConsultaCc,
} from '../lib/consultaGestionesCc'

function consultaFirestore(spec: ConsultaGestionSpecCc): Query {
  const col = collection(getSiacFirestore(), 'gestiones')
  const lim = limit(LIMITE_CONSULTA_GESTIONES_CC)
  switch (spec.campo) {
    case 'keyAtus':
      // Índice existente: origen + keyAtus + registradoEn desc.
      return query(
        col,
        where('origen', '==', 'CALLCENTER'),
        where('keyAtus', '==', spec.valor),
        orderBy('registradoEn', 'desc'),
        lim
      )
    case 'telefonoLlamada':
      return query(
        col,
        where('telefonoLlamada', 'in', spec.valores),
        orderBy('registradoEn', 'desc'),
        lim
      )
    case 'correoRemitenteNotify':
      return query(
        col,
        where('correoRemitenteNotify', '==', spec.valor),
        orderBy('registradoEn', 'desc'),
        lim
      )
    case 'agenteEmail':
      // Índice existente: origen + agenteEmail + registradoEn desc.
      return query(
        col,
        where('origen', '==', 'CALLCENTER'),
        where('agenteEmail', '==', spec.valor),
        orderBy('registradoEn', 'desc'),
        lim
      )
    case 'casoId':
      // Un ticket es único: igualdad simple, sin índice compuesto.
      return query(col, where('casoId', '==', spec.valor), lim)
  }
}

export async function consultarGestionesUsuarioCc(
  consultas: ConsultaGestionSpecCc[]
): Promise<FilaGestionConsultaCc[]> {
  const grupos = await Promise.all(
    consultas.map(async (spec) => {
      const snap = await getDocs(consultaFirestore(spec))
      const filas: FilaGestionConsultaCc[] = []
      snap.forEach((d) => {
        const f = mapGestionConsultaCc(d.id, d.data() as Record<string, unknown>)
        if (f) filas.push(f)
      })
      return filas
    })
  )
  return unirFilasConsultaCc(grupos)
}

/**
 * Una gestión por id, con el mismo detalle (solo lectura) de Consulta de gestiones. 1 lectura.
 * La usan la evaluación de calidad vinculada y la revisión de quejas para ver el formulario original.
 */
export async function leerGestionConsultaCc(gestionId: string): Promise<FilaGestionConsultaCc | null> {
  const id = String(gestionId || '').trim()
  if (!id) return null
  const snap = await getDoc(doc(getSiacFirestore(), 'gestiones', id))
  if (!snap.exists()) return null
  return mapGestionConsultaCc(snap.id, snap.data() as Record<string, unknown>)
}
