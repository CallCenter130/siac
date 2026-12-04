/**
 * Registro de patronos no registrados (fuera de `LIST_EMPRESA`).
 * Colección `ccPatronos`, un documento por patrono con id = ROWID (ver
 * `lib/patronoRowIdCc.ts`). La solicitud guarda `datosEmpresa.patronoRowId`;
 * al volver a guardar con el mismo ROWID se actualiza el mismo documento
 * (p. ej. cuando después se conoce el NIT/DUI o la dirección), sin duplicar.
 */
import {
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  collection,
  setDoc,
} from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type { DatosEmpresaCc } from './gestionesCc'
import { armarRegistroPatronoCc, esRowIdPatronoValido } from '../lib/patronoRowIdCc'

const COL = 'ccPatronos'

export type PatronoRegistradoCc = {
  rowId: string
  nombre: string
  nombreDueno: string
  patrono: string
  comercial: string
  personeria: string
  direccion: string
  sector: string
  clasificacion: string
  telefonoEmpresa: string
  emailEmpresa: string
}

function s(v: unknown): string {
  return String(v ?? '').trim()
}

/** Crea o actualiza (merge) el patrono por ROWID. Nunca lanza: el guardado de la solicitud no depende de esto. */
export async function guardarPatronoNoRegistradoCc(
  emp: DatosEmpresaCc | null | undefined,
  actorEmail: string
): Promise<{ ok: boolean; rowId?: string; creado?: boolean; error?: string }> {
  if (!emp) return { ok: false }
  const reg = armarRegistroPatronoCc(emp)
  if (!reg) return { ok: false }
  try {
    const ref = doc(getSiacFirestore(), COL, reg.rowId)
    const previo = await getDoc(ref)
    const ahora = new Date().toISOString()
    const actor = s(actorEmail).toLowerCase()
    await setDoc(
      ref,
      previo.exists()
        ? { ...reg, actualizadoEn: ahora, actualizadoPor: actor }
        : {
            ...reg,
            creadoEn: ahora,
            creadoPor: actor,
            actualizadoEn: ahora,
            actualizadoPor: actor,
          },
      { merge: true }
    )
    return { ok: true, rowId: reg.rowId, creado: !previo.exists() }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Patronos no registrados recientes, para reutilizarlos (y completarlos) desde el buscador. */
export async function listarPatronosNoRegistradosCc(
  max = 300
): Promise<PatronoRegistradoCc[]> {
  try {
    const snap = await getDocs(
      query(
        collection(getSiacFirestore(), COL),
        orderBy('actualizadoEn', 'desc'),
        limit(max)
      )
    )
    return snap.docs
      .map((d) => {
        const x = d.data()
        return {
          rowId: s(x.rowId) || d.id,
          nombre: s(x.nombre),
          nombreDueno: s(x.nombreDueno),
          patrono: s(x.patrono),
          comercial: s(x.comercial),
          personeria: s(x.personeria),
          direccion: s(x.direccion),
          sector: s(x.sector),
          clasificacion: s(x.clasificacion),
          telefonoEmpresa: s(x.telefonoEmpresa),
          emailEmpresa: s(x.emailEmpresa),
        }
      })
      .filter((p) => esRowIdPatronoValido(p.rowId) && (p.nombre || p.nombreDueno))
  } catch {
    return []
  }
}
