/**
 * Proyección pública de fichas VIGENTES (`kbPublicado`).
 * Cualquier staff puede leer (rules: `allow read: if isStaff()`).
 * El Call Center usa esto para listar trámites activados del catálogo de Conocimiento
 * y para el modal Trámite/Normativa (no `kbFichas`, restringido a ROOT/ADMIN en listado nacional).
 */
import { collection, getDocs, type Firestore } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import type { KbFicha } from '@/types/conocimiento'
import { mapKbFicha } from './kbFichas'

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
  /** Snapshot parcial de la ficha al publicar (ver `snapshotFicha` en kbWorkflow). */
  ficha?: Record<string, unknown>
}

/** Reconstruye KbFicha VIGENTE desde un doc `kbPublicado` (para modal CC 130). */
export function kbFichaDesdePublicado(row: KbPublicado): KbFicha {
  const snap = row.ficha && typeof row.ficha === 'object' ? row.ficha : {}
  return mapKbFicha(row.servicioId, {
    ...snap,
    servicioId: row.servicioId,
    nombre: row.nombre || String(snap.nombre || ''),
    direccionId: row.direccionId || String(snap.direccionId || ''),
    estado: 'VIGENTE',
    version: row.version || (typeof snap.version === 'number' ? snap.version : 1),
  })
}

export async function fetchKbPublicado(): Promise<KbPublicado[]> {
  const snap = await getDocs(collection(db(), 'kbPublicado'))
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>
      const fichaRaw = data.ficha
      return {
        servicioId: String(data.servicioId || d.id),
        nombre: String(data.nombre || ''),
        direccionId: String(data.direccionId || ''),
        direccionNombre: String(data.direccionNombre || ''),
        resumen: String(data.resumen || ''),
        version: typeof data.version === 'number' ? data.version : 1,
        publicadoAt: String(data.publicadoAt || ''),
        ficha:
          fichaRaw && typeof fichaRaw === 'object'
            ? (fichaRaw as Record<string, unknown>)
            : undefined,
      } satisfies KbPublicado
    })
    .filter((p) => p.nombre)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Fichas VIGENTES visibles a cualquier agente staff (modal Trámite/Normativa CC). */
export async function fetchKbFichasPublicadasParaCc(): Promise<KbFicha[]> {
  const rows = await fetchKbPublicado()
  return rows.map(kbFichaDesdePublicado)
}
