/**
 * Proyección pública de fichas VIGENTES (`kbPublicado`).
 * Cualquier staff puede leer (rules: `allow read: if isStaff()`).
 * El Call Center usa esto para listar trámites activados del catálogo de Conocimiento.
 */
import { collection, getDocs, type Firestore } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'

function db(): Firestore {
  return getSiacFirestore()
}

export interface KbPublicado {
  servicioId: string
  nombre: string
  direccionId: string
  direccionNombre: string
  resumen: string
  version: number
  publicadoAt: string
}

export async function fetchKbPublicado(): Promise<KbPublicado[]> {
  const snap = await getDocs(collection(db(), 'kbPublicado'))
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>
      return {
        servicioId: String(data.servicioId || d.id),
        nombre: String(data.nombre || ''),
        direccionId: String(data.direccionId || ''),
        direccionNombre: String(data.direccionNombre || ''),
        resumen: String(data.resumen || ''),
        version: typeof data.version === 'number' ? data.version : 1,
        publicadoAt: String(data.publicadoAt || ''),
      } satisfies KbPublicado
    })
    .filter((p) => p.nombre)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}
