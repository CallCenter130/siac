import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  writeBatch,
  where,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import type {
  Cola,
  ListaMaestraDoc,
  ListasMeta,
  OrgUnidad,
  Sede,
  SedeServicio,
  SedeUnidad,
  Servicio,
} from '@/types/siac'
import { getSiacFirestore, logAdminAction } from '@/core'
import { cachedCatalogFetch, invalidateCatalogCache, type CatalogReadOpts } from '@/core/catalogCache'

function db(): Firestore {
  return getSiacFirestore()
}

function audit(
  actorEmail: string | undefined,
  accion: 'crear' | 'actualizar' | 'eliminar',
  entidad: string,
  entidadId: string,
  detalle?: string
): void {
  if (!actorEmail) return
  void logAdminAction({ actorEmail, modulo: 'catalogo', accion, entidad, entidadId, detalle })
}

export function sedeServicioDocId(sedeId: string, servicioId: string): string {
  return `${sedeId}_${servicioId}`
}

export async function fetchSedes(opts?: CatalogReadOpts): Promise<Sede[]> {
  return cachedCatalogFetch(
    'sedes',
    async () => {
      const snap = await getDocs(collection(db(), 'sedes'))
      return snap.docs
        .map((d) => {
          const data = d.data()
          return {
            sedeId: String(data.sedeId || d.id),
            tipo: data.tipo,
            nombre: String(data.nombre || d.id),
            activo: Boolean(data.activo),
            departamentoGeo: data.departamentoGeo ? String(data.departamentoGeo) : undefined,
            orden: typeof data.orden === 'number' ? data.orden : undefined,
            latitud: typeof data.latitud === 'number' ? data.latitud : undefined,
            longitud: typeof data.longitud === 'number' ? data.longitud : undefined,
            radioMetros: typeof data.radioMetros === 'number' ? data.radioMetros : undefined,
          } satisfies Sede
        })
        .sort(
          (a, b) =>
            (a.orden ?? 9999) - (b.orden ?? 9999) || a.nombre.localeCompare(b.nombre, 'es')
        )
    },
    opts
  )
}

export async function upsertSede(sede: Sede, actorEmail?: string): Promise<void> {
  await setDoc(
    doc(db(), 'sedes', sede.sedeId),
    {
      ...sede,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'sede', sede.sedeId, sede.nombre)
  invalidateCatalogCache('sedes')
}

export async function fetchListasMeta(): Promise<ListasMeta | null> {
  const snap = await getDoc(doc(db(), 'listasMeta', 'config'))
  if (!snap.exists()) return null
  const data = snap.data()
  return {
    version: Number(data.version || 0),
    publishedAt: data.publishedAt ? String(data.publishedAt) : undefined,
    publishedBy: data.publishedBy ? String(data.publishedBy) : undefined,
    sheetId: data.sheetId ? String(data.sheetId) : undefined,
  }
}

export async function fetchListasMaestras(): Promise<ListaMaestraDoc[]> {
  const snap = await getDocs(collection(db(), 'listasMaestras'))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      codCategoria: String(data.codCategoria || ''),
      categoria: String(data.categoria || ''),
      codLista: String(data.codLista || ''),
      lista: String(data.lista || ''),
      descripcion: data.descripcion ? String(data.descripcion) : undefined,
      valorExtra: data.valorExtra ? String(data.valorExtra) : undefined,
      direccionVinculada: data.direccionVinculada
        ? String(data.direccionVinculada).trim().toUpperCase()
        : undefined,
      unidadId: data.unidadId ? String(data.unidadId).trim() : undefined,
      orden: Number(data.orden || 0),
      activo: Boolean(data.activo),
      sedeId: data.sedeId ? String(data.sedeId) : undefined,
    } satisfies ListaMaestraDoc
  })
}

export function listaMaestraDocId(codCategoria: string, codLista: string): string {
  return `${codCategoria.trim().toUpperCase()}_${codLista.trim().toUpperCase()}`
}

export async function bumpListasMeta(publishedBy = 'siac-mant'): Promise<void> {
  const metaRef = doc(db(), 'listasMeta', 'config')
  const snap = await getDoc(metaRef)
  const prev = snap.exists() ? Number(snap.data()?.version || 0) : 0
  await setDoc(
    metaRef,
    {
      version: prev + 1,
      publishedAt: new Date().toISOString(),
      publishedBy,
    },
    { merge: true }
  )
}

export async function upsertListaMaestra(
  row: ListaMaestraDoc,
  actorEmail?: string,
  opts?: { skipBump?: boolean }
): Promise<void> {
  const codCategoria = row.codCategoria.trim().toUpperCase()
  const codLista = row.codLista.trim().toUpperCase()
  if (!codCategoria || !codLista) throw new Error('Categoría y código de lista son requeridos')
  if (!row.lista.trim()) throw new Error('Nombre de lista requerido')
  const id = listaMaestraDocId(codCategoria, codLista)
  await setDoc(
    doc(db(), 'listasMaestras', id),
    {
      codCategoria,
      categoria: row.categoria.trim() || codCategoria,
      codLista,
      lista: row.lista.trim(),
      descripcion: row.descripcion?.trim() || '',
      valorExtra: row.valorExtra?.trim().toUpperCase() || '',
      direccionVinculada: row.direccionVinculada?.trim().toUpperCase() || '',
      unidadId: row.unidadId?.trim() || '',
      orden: Number.isFinite(row.orden) ? row.orden : 0,
      activo: row.activo !== false,
      sedeId: row.sedeId?.trim() || '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  if (!opts?.skipBump) await bumpListasMeta()
  audit(actorEmail, 'actualizar', 'listaMaestra', id, row.lista)
}

/**
 * Carga/actualiza listas CallCenter inspección desde la app (sesión ROOT/ADMIN).
 * No requiere `npm run seed` ni Google Cloud. Merge: no borra otras categorías.
 */
export async function cargarListasCallCenterInspeccion(
  actorEmail?: string
): Promise<{ escritas: number }> {
  const { SEED_LISTAS_CALLCENTER_INSPECCION } = await import('../lib/seedListasCallCenter')
  const now = new Date().toISOString()
  let escritas = 0
  for (const row of SEED_LISTAS_CALLCENTER_INSPECCION) {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    const id = listaMaestraDocId(codCategoria, codLista)
    await setDoc(
      doc(db(), 'listasMaestras', id),
      {
        codCategoria,
        categoria: row.categoria.trim() || codCategoria,
        codLista,
        lista: row.lista.trim(),
        descripcion: row.descripcion?.trim() || '',
        valorExtra: '',
        direccionVinculada: '',
        unidadId: '',
        orden: Number.isFinite(row.orden) ? row.orden : 0,
        activo: row.activo !== false,
        sedeId: '',
        updatedAt: now,
      },
      { merge: true }
    )
    escritas += 1
  }
  await bumpListasMeta(actorEmail || 'siac-mant-cc')
  audit(
    actorEmail,
    'actualizar',
    'listaMaestra',
    'CALLCENTER_INSPECCION',
    `${escritas} ítems PERSONERIA/LUGARDENUNCIA/SECTORECONOMICO/CLASIFICACIONEMP/CENTRORECRE`
  )
  invalidateCatalogCache()
  return { escritas }
}

/**
 * Carga/actualiza LIST_MOTIV (motivos de consulta 130). Merge: no borra otras categorías.
 */
export async function cargarListasMotivosCc(
  actorEmail?: string
): Promise<{ escritas: number }> {
  const { SEED_LISTAS_MOTIVOS_CC } = await import('../lib/seedListasMotivosCc')
  const now = new Date().toISOString()
  let escritas = 0
  for (const row of SEED_LISTAS_MOTIVOS_CC) {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    const id = listaMaestraDocId(codCategoria, codLista)
    await setDoc(
      doc(db(), 'listasMaestras', id),
      {
        codCategoria,
        categoria: row.categoria.trim() || codCategoria,
        codLista,
        lista: row.lista.trim(),
        descripcion: row.descripcion?.trim() || '',
        valorExtra: row.valorExtra?.trim().toUpperCase() || '',
        direccionVinculada: row.direccionVinculada?.trim().toUpperCase() || '',
        unidadId: '',
        orden: Number.isFinite(row.orden) ? row.orden : 0,
        activo: row.activo !== false,
        sedeId: '',
        updatedAt: now,
      },
      { merge: true }
    )
    escritas += 1
  }
  await bumpListasMeta(actorEmail || 'siac-mant-motivos')
  audit(actorEmail, 'actualizar', 'listaMaestra', 'LIST_MOTIV', `${escritas} motivos de consulta 130`)
  invalidateCatalogCache()
  return { escritas }
}

/**
 * Carga/actualiza LIST_TRAM (trámites puente del Call Center). Merge: no borra
 * otras categorías. Incluye REN_VOL ("Renuncia Voluntaria"), RNCAM, ORG_SOCIALES.
 */
export async function cargarListasTramCc(
  actorEmail?: string
): Promise<{ escritas: number }> {
  const { SEED_LISTAS_TRAM_CC } = await import('../lib/seedListasTramCc')
  const now = new Date().toISOString()
  let escritas = 0
  for (const row of SEED_LISTAS_TRAM_CC) {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    const id = listaMaestraDocId(codCategoria, codLista)
    await setDoc(
      doc(db(), 'listasMaestras', id),
      {
        codCategoria,
        categoria: row.categoria.trim() || codCategoria,
        codLista,
        lista: row.lista.trim(),
        descripcion: row.descripcion?.trim() || '',
        valorExtra: row.valorExtra?.trim().toUpperCase() || '',
        direccionVinculada: row.direccionVinculada?.trim().toUpperCase() || '',
        unidadId: '',
        orden: Number.isFinite(row.orden) ? row.orden : 0,
        activo: row.activo !== false,
        sedeId: '',
        updatedAt: now,
      },
      { merge: true }
    )
    escritas += 1
  }
  await bumpListasMeta(actorEmail || 'siac-mant-tram')
  audit(actorEmail, 'actualizar', 'listaMaestra', 'LIST_TRAM', `${escritas} trámites puente Call Center`)
  invalidateCatalogCache()
  return { escritas }
}

/**
 * Carga SEDE + DIRECCION_DENUNCIADA para el buzón de quejas (Form 130).
 */
export async function cargarListasQuejasCc(
  actorEmail?: string
): Promise<{ escritas: number }> {
  const { SEED_LISTAS_QUEJAS_CC } = await import('../lib/seedListasQuejasCc')
  const now = new Date().toISOString()
  let escritas = 0
  for (const row of SEED_LISTAS_QUEJAS_CC) {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    const id = listaMaestraDocId(codCategoria, codLista)
    await setDoc(
      doc(db(), 'listasMaestras', id),
      {
        codCategoria,
        categoria: row.categoria.trim() || codCategoria,
        codLista,
        lista: row.lista.trim(),
        descripcion: row.descripcion?.trim() || '',
        valorExtra: '',
        direccionVinculada: '',
        unidadId: '',
        orden: Number.isFinite(row.orden) ? row.orden : 0,
        activo: row.activo !== false,
        sedeId: '',
        updatedAt: now,
      },
      { merge: true }
    )
    escritas += 1
  }
  await bumpListasMeta(actorEmail || 'siac-mant-quejas')
  audit(
    actorEmail,
    'actualizar',
    'listaMaestra',
    'QUEJAS_CC',
    `${escritas} ítems SEDE + DIRECCION_DENUNCIADA`
  )
  invalidateCatalogCache()
  return { escritas }
}

/**
 * Carga países ISO (LIST_PAIS: codLista = country_code, lista = nombre ES).
 */
export async function cargarListasPaisesIso(
  actorEmail?: string
): Promise<{ escritas: number }> {
  const { SEED_LISTAS_PAISES } = await import('../lib/seedPaisesIso')
  const now = new Date().toISOString()
  let escritas = 0
  for (const row of SEED_LISTAS_PAISES) {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    const id = listaMaestraDocId(codCategoria, codLista)
    await setDoc(
      doc(db(), 'listasMaestras', id),
      {
        codCategoria,
        categoria: row.categoria.trim() || codCategoria,
        codLista,
        lista: row.lista.trim(),
        descripcion: row.descripcion?.trim() || '',
        valorExtra: '',
        direccionVinculada: '',
        unidadId: '',
        orden: Number.isFinite(row.orden) ? row.orden : 0,
        activo: row.activo !== false,
        sedeId: '',
        updatedAt: now,
      },
      { merge: true }
    )
    escritas += 1
  }
  await bumpListasMeta(actorEmail || 'siac-mant-paises')
  audit(actorEmail, 'actualizar', 'listaMaestra', 'LIST_PAIS', `${escritas} países ISO`)
  invalidateCatalogCache()
  return { escritas }
}

/**
 * Carga DEPARTAMENTO / MUNICIPIO / DISTRITO (+ geoposición) y colección `geografia/*`.
 * Sesión ROOT/ADMIN desde Mant. → Listas. Merge: no borra otras categorías.
 */
export async function cargarGeografiaSv(
  actorEmail?: string
): Promise<{ listas: number; geografia: number }> {
  const { SEED_GEOGRAFIA_SV } = await import('../lib/seedGeografiaSv')
  const now = new Date().toISOString()
  const firestore = db()
  let listas = 0
  let geografia = 0

  async function commitBatches(
    build: (batch: ReturnType<typeof writeBatch>, row: (typeof SEED_GEOGRAFIA_SV)[number]) => boolean
  ): Promise<number> {
    let batch = writeBatch(firestore)
    let ops = 0
    let written = 0
    for (const row of SEED_GEOGRAFIA_SV) {
      const used = build(batch, row)
      if (!used) continue
      ops += 1
      written += 1
      if (ops >= 450) {
        await batch.commit()
        batch = writeBatch(firestore)
        ops = 0
      }
    }
    if (ops > 0) await batch.commit()
    return written
  }

  listas = await commitBatches((batch, row) => {
    const codCategoria = row.codCategoria.trim().toUpperCase()
    const codLista = row.codLista.trim().toUpperCase()
    batch.set(
      doc(firestore, 'listasMaestras', listaMaestraDocId(codCategoria, codLista)),
      {
        codCategoria,
        categoria: row.categoria.trim() || codCategoria,
        codLista,
        lista: row.lista.trim(),
        descripcion: row.descripcion?.trim() || '',
        valorExtra: row.valorExtra?.trim() || '',
        direccionVinculada: '',
        unidadId: '',
        orden: Number.isFinite(row.orden) ? row.orden : 0,
        activo: row.activo !== false,
        sedeId: '',
        updatedAt: now,
      },
      { merge: true }
    )
    return true
  })

  try {
    geografia = await commitBatches((batch, row) => {
      const geoId = String(row.geoId || '').trim()
      if (!geoId) return false
      batch.set(
        doc(firestore, 'geografia', geoId),
        {
          id: geoId,
          tipo: row.tipo,
          distrito: row.distrito || '',
          municipio: row.municipio || '',
          departamento: row.departamento || '',
          latitud: row.latitud,
          longitud: row.longitud,
          activo: row.activo !== false,
          label: row.label || row.lista,
          publishedAt: now,
          publishedBy: actorEmail || 'siac-mant-geo',
        },
        { merge: true }
      )
      return true
    })
  } catch {
    // Listas ya quedaron; geografia requiere rules desplegadas (match /geografia).
    geografia = 0
  }

  await bumpListasMeta(actorEmail || 'siac-mant-geo')
  audit(
    actorEmail,
    'actualizar',
    'listaMaestra',
    'GEOGRAFIA_SV',
    `${listas} listas + ${geografia} geografia (DEPARTAMENTO/MUNICIPIO/DISTRITO)`
  )
  invalidateCatalogCache()
  return { listas, geografia }
}

export async function deleteListaMaestra(
  codCategoria: string,
  codLista: string,
  actorEmail?: string
): Promise<void> {
  const id = listaMaestraDocId(codCategoria, codLista)
  await deleteDoc(doc(db(), 'listasMaestras', id))
  await bumpListasMeta()
  audit(actorEmail, 'eliminar', 'listaMaestra', id)
}

function mapOrgUnidad(id: string, data: Record<string, unknown>): OrgUnidad {
  const tipoRaw = String(data.tipo || 'DIRECCION')
  const tipo: OrgUnidad['tipo'] =
    tipoRaw === 'OFICINA'
      ? 'OFICINA'
      : tipoRaw === 'JEFATURA'
        ? 'JEFATURA'
        : tipoRaw === 'DEPARTAMENTO'
          ? 'DEPARTAMENTO'
          : 'DIRECCION'
  const opt = (k: string) => (data[k] ? String(data[k]) : undefined)
  return {
    unidadId: String(data.unidadId || id),
    tipo,
    parentId: data.parentId ? String(data.parentId) : null,
    nombre: String(data.nombre || id),
    activo: data.activo !== false,
    telefonoOficina: opt('telefonoOficina'),
    correoOficina: opt('correoOficina'),
    encargadoNombre: opt('encargadoNombre'),
    encargadoTelefono: opt('encargadoTelefono'),
    encargadoCorreo: opt('encargadoCorreo'),
    enlaceNombre: opt('enlaceNombre'),
    enlaceTelefono: opt('enlaceTelefono'),
    enlaceCorreo: opt('enlaceCorreo'),
  }
}

export async function fetchOrgUnidades(opts?: CatalogReadOpts): Promise<OrgUnidad[]> {
  return cachedCatalogFetch(
    'orgUnidades',
    async () => {
      const snap = await getDocs(collection(db(), 'orgUnidades'))
      return snap.docs.map((d) => mapOrgUnidad(d.id, d.data() as Record<string, unknown>))
    },
    opts
  )
}

export async function upsertOrgUnidad(u: OrgUnidad, actorEmail?: string): Promise<void> {
  if (u.tipo === 'DIRECCION' && u.parentId) {
    throw new Error('Una DIRECCIÓN no puede tener padre')
  }
  if (u.tipo !== 'DIRECCION' && !u.parentId) {
    throw new Error('Departamento, jefatura y oficina requieren unidad padre')
  }
  if (u.parentId) {
    const parentSnap = await getDoc(doc(db(), 'orgUnidades', u.parentId))
    if (!parentSnap.exists()) {
      throw new Error('La unidad padre no existe — elige otra en Vinculación')
    }
    const parent = mapOrgUnidad(parentSnap.id, parentSnap.data() as Record<string, unknown>)
    if (u.tipo === 'DEPARTAMENTO' && parent.tipo !== 'DIRECCION') {
      throw new Error('Un DEPARTAMENTO solo puede pertenecer a una DIRECCIÓN')
    }
    if (
      (u.tipo === 'JEFATURA' || u.tipo === 'OFICINA') &&
      parent.tipo !== 'DIRECCION' &&
      parent.tipo !== 'DEPARTAMENTO'
    ) {
      throw new Error('Jefatura u oficina solo pueden pertenecer a DIRECCIÓN o DEPARTAMENTO')
    }
  }
  await setDoc(
    doc(db(), 'orgUnidades', u.unidadId),
    {
      unidadId: u.unidadId,
      tipo: u.tipo,
      parentId: u.parentId,
      nombre: u.nombre,
      activo: u.activo !== false,
      telefonoOficina: u.telefonoOficina || '',
      correoOficina: u.correoOficina || '',
      encargadoNombre: u.encargadoNombre || '',
      encargadoTelefono: u.encargadoTelefono || '',
      encargadoCorreo: u.encargadoCorreo || '',
      enlaceNombre: u.enlaceNombre || '',
      enlaceTelefono: u.enlaceTelefono || '',
      enlaceCorreo: u.enlaceCorreo || '',
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'orgUnidad', u.unidadId, u.nombre)
  invalidateCatalogCache('orgUnidades')
}

/**
 * Elimina una unidad orgánica.
 * Bloquea si tiene hijos. Cascada: servicios de la unidad + sus sedeServicios + sedeUnidades.
 */
export async function deleteOrgUnidad(
  unidadId: string,
  allUnidades: OrgUnidad[],
  allServicios: Servicio[],
  actorEmail?: string
): Promise<void> {
  const id = unidadId.trim()
  if (!id) throw new Error('unidadId requerido')

  const hijos = allUnidades.filter((u) => u.parentId === id)
  if (hijos.length) {
    throw new Error(
      `No se puede eliminar: tiene ${hijos.length} unidad(es) hija(s). Elimine o mueva primero los departamentos/jefaturas.`
    )
  }

  const srvs = allServicios.filter((s) => s.unidadId === id)
  for (const s of srvs) {
    await deleteServicioCascade(s.servicioId, actorEmail)
  }

  const suSnap = await getDocs(query(collection(db(), 'sedeUnidades'), where('unidadId', '==', id)))
  for (const d of suSnap.docs) {
    await deleteDoc(d.ref)
    audit(actorEmail, 'eliminar', 'sedeUnidad', d.id)
  }

  await deleteDoc(doc(db(), 'orgUnidades', id))
  audit(actorEmail, 'eliminar', 'orgUnidad', id)
  invalidateCatalogCache('orgUnidades')
  invalidateCatalogCache('servicios')
  invalidateCatalogCache('sedeServicios')
}

/** Borra servicio y todos los vínculos sedeServicios de ese servicio. */
export async function deleteServicioCascade(servicioId: string, actorEmail?: string): Promise<void> {
  const id = servicioId.trim()
  if (!id) throw new Error('servicioId requerido')
  const ssSnap = await getDocs(query(collection(db(), 'sedeServicios'), where('servicioId', '==', id)))
  for (const d of ssSnap.docs) {
    await deleteDoc(d.ref)
    audit(actorEmail, 'eliminar', 'sedeServicio', d.id)
  }
  await deleteDoc(doc(db(), 'servicios', id))
  audit(actorEmail, 'eliminar', 'servicio', id)
  invalidateCatalogCache('servicios')
  invalidateCatalogCache('sedeServicios')
}

export function sedeUnidadDocId(sedeId: string, unidadId: string): string {
  return `${sedeId}_${unidadId}`
}

export async function fetchSedeUnidades(sedeId: string): Promise<SedeUnidad[]> {
  if (!sedeId.trim()) return []
  const q = query(collection(db(), 'sedeUnidades'), where('sedeId', '==', sedeId))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      sedeId: String(data.sedeId || ''),
      unidadId: String(data.unidadId || ''),
      activo: data.activo !== false,
    } satisfies SedeUnidad
  })
}

export async function upsertSedeUnidad(su: SedeUnidad, actorEmail?: string): Promise<void> {
  if (!su.sedeId.trim() || !su.unidadId.trim()) {
    throw new Error('sedeId y unidadId requeridos')
  }
  const id = sedeUnidadDocId(su.sedeId, su.unidadId)
  await setDoc(
    doc(db(), 'sedeUnidades', id),
    {
      id,
      sedeId: su.sedeId,
      unidadId: su.unidadId,
      activo: su.activo !== false,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'sedeUnidad', id)
}

export async function deleteSedeUnidad(
  sedeId: string,
  unidadId: string,
  actorEmail?: string
): Promise<void> {
  if (!sedeId.trim() || !unidadId.trim()) throw new Error('sedeId y unidadId requeridos')
  const id = sedeUnidadDocId(sedeId, unidadId)
  await deleteDoc(doc(db(), 'sedeUnidades', id))
  audit(actorEmail, 'eliminar', 'sedeUnidad', id)
}

export async function fetchServicios(opts?: CatalogReadOpts): Promise<Servicio[]> {
  return cachedCatalogFetch(
    'servicios',
    async () => {
      const snap = await getDocs(collection(db(), 'servicios'))
      return snap.docs.map((d) => {
        const data = d.data()
        const tramiteCod = data.tramiteCod ? String(data.tramiteCod).trim().toUpperCase() : ''
        const camposRaw = Array.isArray(data.camposRequeridos)
          ? (data.camposRequeridos as unknown[])
              .map((x) => String(x || '').trim())
              .filter((x): x is 'documento' | 'nombres' | 'apellidos' | 'sexo' =>
                x === 'documento' || x === 'nombres' || x === 'apellidos' || x === 'sexo'
              )
          : []
        return {
          servicioId: String(data.servicioId || d.id),
          unidadId: String(data.unidadId || ''),
          nombre: String(data.nombre || d.id),
          descripcion: data.descripcion ? String(data.descripcion) : undefined,
          activo: Boolean(data.activo),
          tramiteCod: tramiteCod || undefined,
          camposRequeridos: camposRaw.length ? camposRaw : undefined,
        } satisfies Servicio
      })
    },
    opts
  )
}

export async function upsertServicio(s: Servicio, actorEmail?: string): Promise<void> {
  const campos = Array.isArray(s.camposRequeridos)
    ? s.camposRequeridos.filter(
        (x) =>
          x === 'documento' || x === 'nombres' || x === 'apellidos' || x === 'sexo'
      )
    : []
  await setDoc(
    doc(db(), 'servicios', s.servicioId),
    {
      servicioId: s.servicioId,
      unidadId: s.unidadId,
      nombre: s.nombre,
      descripcion: (s.descripcion || '').trim(),
      tramiteCod: (s.tramiteCod || '').trim().toUpperCase(),
      camposRequeridos: campos,
      activo: s.activo !== false,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'servicio', s.servicioId, s.nombre)
  invalidateCatalogCache('servicios')
}

function mapCola(d: QueryDocumentSnapshot<DocumentData>): Cola {
  const data = d.data()
  return {
    colaId: String(data.colaId || d.id),
    sedeId: String(data.sedeId || ''),
    codigo: String(data.codigo || ''),
    nombre: String(data.nombre || d.id),
    prefijoTicket: String(data.prefijoTicket || data.codigo || ''),
    modoAtencion: (data.modoAtencion as Cola['modoAtencion']) || 'VENTANILLA',
    activo: data.activo !== false,
    edificio: data.edificio ? String(data.edificio) : undefined,
    nivel: data.nivel ? String(data.nivel) : undefined,
    zonaLabel: data.zonaLabel ? String(data.zonaLabel) : undefined,
    tvAnuncioDeviceId: data.tvAnuncioDeviceId ? String(data.tvAnuncioDeviceId) : undefined,
  }
}

export async function fetchColasBySede(sedeId: string, opts?: CatalogReadOpts): Promise<Cola[]> {
  const sid = sedeId.trim()
  if (!sid) return []
  return cachedCatalogFetch(
    `colas:${sid}`,
    async () => {
      const q = query(collection(db(), 'colas'), where('sedeId', '==', sid))
      const snap = await getDocs(q)
      return snap.docs.map(mapCola)
    },
    opts
  )
}

export async function fetchColasAll(opts?: CatalogReadOpts): Promise<Cola[]> {
  return cachedCatalogFetch(
    'colas:all',
    async () => {
      const snap = await getDocs(collection(db(), 'colas'))
      return snap.docs.map(mapCola)
    },
    opts
  )
}

export async function upsertCola(c: Cola, actorEmail?: string): Promise<void> {
  // Firestore rechaza `undefined`; zona es opcional → string vacío si no hay.
  await setDoc(
    doc(db(), 'colas', c.colaId),
    {
      colaId: c.colaId,
      sedeId: c.sedeId,
      codigo: c.codigo,
      nombre: c.nombre,
      prefijoTicket: c.prefijoTicket || c.codigo,
      modoAtencion: c.modoAtencion || 'VENTANILLA',
      activo: c.activo !== false,
      edificio: (c.edificio || '').trim(),
      nivel: (c.nivel || '').trim(),
      zonaLabel: (c.zonaLabel || '').trim(),
      tvAnuncioDeviceId: (c.tvAnuncioDeviceId || '').trim(),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'cola', c.colaId, c.nombre)
  invalidateCatalogCache('colas')
}

export async function deleteCola(colaId: string, actorEmail?: string): Promise<void> {
  const id = colaId.trim()
  if (!id) throw new Error('colaId requerido')
  await deleteDoc(doc(db(), 'colas', id))
  audit(actorEmail, 'eliminar', 'cola', id)
  invalidateCatalogCache('colas')
}

function mapSedeServicio(d: QueryDocumentSnapshot<DocumentData>): SedeServicio {
  const data = d.data()
  return {
    sedeId: String(data.sedeId || ''),
    servicioId: String(data.servicioId || ''),
    colaId: String(data.colaId || ''),
    activo: Boolean(data.activo),
  }
}

export async function fetchSedeServicios(sedeId: string, opts?: CatalogReadOpts): Promise<SedeServicio[]> {
  const sid = sedeId.trim()
  if (!sid) return []
  return cachedCatalogFetch(
    `sedeServicios:${sid}`,
    async () => {
      const q = query(collection(db(), 'sedeServicios'), where('sedeId', '==', sid))
      const snap = await getDocs(q)
      return snap.docs.map(mapSedeServicio)
    },
    opts
  )
}

export async function fetchSedeServiciosAll(opts?: CatalogReadOpts): Promise<SedeServicio[]> {
  return cachedCatalogFetch(
    'sedeServicios:all',
    async () => {
      const snap = await getDocs(collection(db(), 'sedeServicios'))
      return snap.docs.map(mapSedeServicio)
    },
    opts
  )
}

export async function upsertSedeServicio(ss: SedeServicio, actorEmail?: string): Promise<void> {
  const id = sedeServicioDocId(ss.sedeId, ss.servicioId)
  await setDoc(
    doc(db(), 'sedeServicios', id),
    { ...ss, id, updatedAt: new Date().toISOString() },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'sedeServicio', id)
  invalidateCatalogCache('sedeServicios')
}

export async function deleteSedeServicio(
  sedeId: string,
  servicioId: string,
  actorEmail?: string
): Promise<void> {
  if (!sedeId.trim() || !servicioId.trim()) throw new Error('sedeId y servicioId requeridos')
  const id = sedeServicioDocId(sedeId, servicioId)
  await deleteDoc(doc(db(), 'sedeServicios', id))
  audit(actorEmail, 'eliminar', 'sedeServicio', id)
  invalidateCatalogCache('sedeServicios')
}

/**
 * Crea (idempotente) la ruta org + cola de registro ATUS para una sede (doc 28).
 * No requiere service account: escribe con la sesión admin del navegador.
 *
 * Dir. Administrativa → Jefatura Atención al Usuario → Cola «Registro de Usuario»
 */
export async function asegurarColaRegistroUsuario(
  sedeId = 'SS-CENTRAL',
  actorEmail?: string
): Promise<{ colaId: string; servicioId: string; pasos: string[] }> {
  const sede = sedeId.trim() || 'SS-CENTRAL'
  const pasos: string[] = []
  const DIR = 'DIR-ADMIN'
  const JEF = 'JEF-ATU'
  const SRV = 'SRV-REG-USUARIO'
  const COLA = sede === 'SS-CENTRAL' ? 'COLA-SS-REG' : `COLA-${sede}-REG`
  const PUESTO = sede === 'SS-CENTRAL' ? 'PUESTO-SS-REG1' : `PUESTO-${sede}-REG1`

  await upsertOrgUnidad(
    {
      unidadId: DIR,
      tipo: 'DIRECCION',
      parentId: null,
      nombre: 'Dirección Administrativa',
      activo: true,
    },
    actorEmail
  )
  pasos.push('Dirección Administrativa')

  await upsertOrgUnidad(
    {
      unidadId: JEF,
      tipo: 'JEFATURA',
      parentId: DIR,
      nombre: 'Jefatura Atención al Usuario',
      activo: true,
    },
    actorEmail
  )
  pasos.push('Jefatura Atención al Usuario')

  await upsertSedeUnidad({ sedeId: sede, unidadId: DIR, activo: true }, actorEmail)
  await upsertSedeUnidad({ sedeId: sede, unidadId: JEF, activo: true }, actorEmail)
  pasos.push(`Unidades habilitadas en ${sede}`)

  await upsertServicio(
    {
      servicioId: SRV,
      unidadId: JEF,
      nombre: 'Registro de Usuario',
      descripcion: 'Alta en ATUS — Atención al Usuario (doc 28)',
      tramiteCod: 'REG_USUARIO',
      activo: true,
    },
    actorEmail
  )
  pasos.push('Servicio Registro de Usuario')

  await upsertCola(
    {
      colaId: COLA,
      sedeId: sede,
      codigo: 'R',
      nombre: 'Registro de Usuario',
      prefijoTicket: 'R',
      modoAtencion: 'MIXTO',
      zonaLabel: 'Atención al Usuario — Registro',
      activo: true,
    },
    actorEmail
  )
  pasos.push(`Cola ${COLA}`)

  await upsertSedeServicio(
    { sedeId: sede, servicioId: SRV, colaId: COLA, activo: true },
    actorEmail
  )
  pasos.push('Disposición sede → cola')

  await setDoc(
    doc(db(), 'puestos', PUESTO),
    {
      puestoId: PUESTO,
      sedeId: sede,
      colaId: COLA,
      etiqueta: 'Registro de Usuario',
      activo: true,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
  audit(actorEmail, 'actualizar', 'puesto', PUESTO, 'Registro de Usuario')
  pasos.push('Puesto Registro de Usuario')

  return { colaId: COLA, servicioId: SRV, pasos }
}
