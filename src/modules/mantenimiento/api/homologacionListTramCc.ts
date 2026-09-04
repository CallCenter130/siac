import { doc, writeBatch } from 'firebase/firestore'
import type { ListaMaestraDoc } from '../../../types/siac'
import { getSiacFirestore, logAdminAction } from '../../../core'
import {
  metaOperativoTram,
  parseOperativoDescripcion,
  patronesKbOficialesParaguas,
  serializeOperativoDescripcion,
} from '../../callcenter/lib/catalogoOperativo130'
import { bumpListasMeta, listaMaestraDocId, upsertListaMaestra } from './catalog'

export type HomologacionResultado = {
  desactivados: number
  omitidos: number
  codigos: string[]
}

/**
 * Desactiva LIST_TRAM seleccionados (homologación: Conocimiento gana sobre puente duplicado).
 */
export async function aplicarHomologacionListTram(
  filas: ListaMaestraDoc[],
  actorEmail?: string
): Promise<HomologacionResultado> {
  const activos = filas.filter((r) => r.activo !== false)
  if (!activos.length) return { desactivados: 0, omitidos: filas.length, codigos: [] }

  const firestore = getSiacFirestore()
  let batch = writeBatch(firestore)
  let ops = 0
  const codigos: string[] = []
  const now = new Date().toISOString()

  for (const row of activos) {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    const id = listaMaestraDocId(codCategoria, codLista)
    batch.set(
      doc(firestore, 'listasMaestras', id),
      { activo: false, updatedAt: now },
      { merge: true }
    )
    ops += 1
    codigos.push(codLista)
    if (ops >= 450) {
      await batch.commit()
      batch = writeBatch(firestore)
      ops = 0
    }
  }
  if (ops > 0) await batch.commit()

  await bumpListasMeta()

  if (actorEmail) {
    void logAdminAction({
      actorEmail,
      modulo: 'catalogo',
      accion: 'actualizar',
      entidad: 'homologacionListTram',
      entidadId: codigos.join(','),
      detalle: `Desactivados ${codigos.length} LIST_TRAM duplicados`,
    })
  }

  return {
    desactivados: codigos.length,
    omitidos: filas.length - codigos.length,
    codigos,
  }
}

/** Restaura patrones #OP130# oficiales en trámites paraguas (evita regex inflados). */
export async function restaurarPatronesParaguasCc(
  listas: ListaMaestraDoc[],
  codigos: string[],
  actorEmail?: string
): Promise<{ restaurados: string[] }> {
  const restaurados: string[] = []
  for (const cod of codigos) {
    const c = cod.trim().toUpperCase()
    const row = listas.find(
      (l) => l.codCategoria === 'LIST_TRAM' && l.codLista.toUpperCase() === c
    )
    if (!row) continue
    const oficiales = patronesKbOficialesParaguas(c)
    if (!oficiales.length) continue
    const { meta, notaHumana } = parseOperativoDescripcion(row.descripcion)
    const prev = metaOperativoTram(row)
    const nextMeta = {
      ...meta,
      paraguasMotivos: true,
      cubreKb: prev.cubreKb !== false,
      patronesKb: oficiales,
    }
    await upsertListaMaestra(
      {
        ...row,
        descripcion: serializeOperativoDescripcion(nextMeta, notaHumana),
      },
      actorEmail
    )
    restaurados.push(c)
  }
  return { restaurados }
}
