import { doc, setDoc } from 'firebase/firestore'
import type { SiacUserProfile } from '@/types/siac'
import { getSiacFirestore } from '../firebase'
import {
  validateFichaPersonal,
  type FichaPersonalInput,
} from './fichaPersonal'
import { accesoGasActivo, mensajeSiBanderaApagada } from '../accesoGas'
import { gestionarAccesoUsuario } from '../siacGasClient'
import { exigirTicketMotivo } from '../ticketMotivo'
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
  const porGas = accesoGasActivo()

  if (porGas && sedeVacia) {
    const meta = exigirTicketMotivo()
    const acceso = await gestionarAccesoUsuario({
      operacion: 'completarFichaSede',
      sedeFichaId,
      direccionId,
      nombres,
      apellidos,
      ticket: meta.ticket,
      motivo: meta.motivo,
    })
    if (acceso.ok !== true) throw new Error('No se pudo fijar la sede.')
  }

  const sedeIds = current.sedeIds?.length ? current.sedeIds : [sedeFichaId]
  const unidadIds = current.unidadIds?.length ? current.unidadIds : [direccionId]

  try {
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
        ...(porGas ? {} : { sedeIds, unidadIds }),
      },
      { merge: true }
    )
  } catch (err) {
    const claro = mensajeSiBanderaApagada(err)
    if (claro) throw claro
    throw err
  }

  const next = await loadUserProfile(uid)
  if (!next) throw new Error('No se pudo releer el perfil')
  return next
}
