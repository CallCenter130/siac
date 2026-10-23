import { doc, setDoc } from 'firebase/firestore'
import type { SiacUserProfile } from '@/types/siac'
import { getSiacFirestore } from '../firebase'
import {
  validateFichaPersonal,
  type FichaPersonalInput,
} from './fichaPersonal'
import { gestionarAccesoUsuario } from '../siacGasClient'
import { loadUserProfile } from './userProfile'

/** Completa ficha de primer ingreso (self). Fusiona sede/dirección en alcance si estaba vacío. */
export async function completeFichaPersonal(
  uid: string,
  input: FichaPersonalInput
): Promise<SiacUserProfile> {
  const err = validateFichaPersonal(input)
  if (err) throw new Error(err)

  const current = await loadUserProfile(uid)
  if (!current) throw new Error('Perfil no encontrado')

  const now = new Date().toISOString()
  const nombres = input.nombres.trim()
  const apellidos = input.apellidos.trim()
  const nr = input.nr.trim()
  const dui = input.dui.trim()
  const sedeFichaId = input.sedeFichaId.trim()
  const direccionId = input.direccionId.trim()
  const jefaturaId = input.jefaturaId.trim()
  const nivelPuesto = input.nivelPuesto.trim()
  const extensionAsignada = input.extensionAsignada.trim()
  const celularAsignado = String(input.celularAsignado || '').trim()

  const sedeVacia = !current.sedeIds?.length && !current.unidadIds?.length

  await setDoc(
    doc(getSiacFirestore(), 'users', uid),
    {
      nombres,
      apellidos,
      nr,
      dui,
      sedeFichaId,
      direccionId,
      jefaturaId,
      nivelPuesto,
      extensionAsignada,
      celularAsignado: celularAsignado || null,
      oficina: null,
      puestoFuncional: null,
      fichaCompletadaAt: now,
      updatedAt: now,
    },
    { merge: true }
  )

  if (sedeVacia) {
    await gestionarAccesoUsuario({
      operacion: 'completarFichaSede',
      sedeFichaId,
      direccionId,
      nombres,
      apellidos,
      ticket: 'SIAC-SEG-2026-001',
      motivo: 'completar ficha',
    })
  }

  const next = await loadUserProfile(uid)
  if (!next) throw new Error('No se pudo releer el perfil')
  return next
}
