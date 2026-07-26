import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore'
import type {
  Cola,
  ListaMaestraDoc,
  ListasMeta,
  OrgUnidad,
  Sede,
  SedeServicio,
  Servicio,
} from '@/types/siac'
import { getSiacFirestore } from '@/core'

function db(): Firestore {
  return getSiacFirestore()
}

export function sedeServicioDocId(sedeId: string, servicioId: string): string {
  return `${sedeId}_${servicioId}`
}

export async function fetchSedes(): Promise<Sede[]> {
  const q = query(collection(db(), 'sedes'), orderBy('orden', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      sedeId: String(data.sedeId || d.id),
      tipo: data.tipo,
      nombre: String(data.nombre || d.id),
      activo: Boolean(data.activo),
      departamentoGeo: data.departamentoGeo ? String(data.departamentoGeo) : undefined,
      orden: typeof data.orden === 'number' ? data.orden : undefined,
    } satisfies Sede
  })
}

export async function upsertSede(sede: Sede): Promise<void> {
  await setDoc(
    doc(db(), 'sedes', sede.sedeId),
    {
      ...sede,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  )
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
      orden: Number(data.orden || 0),
      activo: Boolean(data.activo),
      sedeId: data.sedeId ? String(data.sedeId) : undefined,
    } satisfies ListaMaestraDoc
  })
}

export async function fetchOrgUnidades(): Promise<OrgUnidad[]> {
  const snap = await getDocs(collection(db(), 'orgUnidades'))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      unidadId: String(data.unidadId || d.id),
      tipo: data.tipo === 'JEFATURA' ? 'JEFATURA' : 'DIRECCION',
      parentId: data.parentId ? String(data.parentId) : null,
      nombre: String(data.nombre || d.id),
      activo: Boolean(data.activo),
    } satisfies OrgUnidad
  })
}

export async function upsertOrgUnidad(u: OrgUnidad): Promise<void> {
  await setDoc(
    doc(db(), 'orgUnidades', u.unidadId),
    { ...u, updatedAt: new Date().toISOString() },
    { merge: true }
  )
}

export async function fetchServicios(): Promise<Servicio[]> {
  const snap = await getDocs(collection(db(), 'servicios'))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      servicioId: String(data.servicioId || d.id),
      unidadId: String(data.unidadId || ''),
      nombre: String(data.nombre || d.id),
      descripcion: data.descripcion ? String(data.descripcion) : undefined,
      activo: Boolean(data.activo),
    } satisfies Servicio
  })
}

export async function upsertServicio(s: Servicio): Promise<void> {
  await setDoc(
    doc(db(), 'servicios', s.servicioId),
    { ...s, updatedAt: new Date().toISOString() },
    { merge: true }
  )
}

export async function fetchColasBySede(sedeId: string): Promise<Cola[]> {
  const q = query(collection(db(), 'colas'), where('sedeId', '==', sedeId))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      colaId: String(data.colaId || d.id),
      sedeId: String(data.sedeId || ''),
      codigo: String(data.codigo || ''),
      nombre: String(data.nombre || d.id),
      prefijoTicket: String(data.prefijoTicket || data.codigo || ''),
      modoAtencion: data.modoAtencion || 'VENTANILLA',
      activo: Boolean(data.activo),
    } satisfies Cola
  })
}

export async function upsertCola(c: Cola): Promise<void> {
  await setDoc(
    doc(db(), 'colas', c.colaId),
    { ...c, updatedAt: new Date().toISOString() },
    { merge: true }
  )
}

export async function fetchSedeServicios(sedeId: string): Promise<SedeServicio[]> {
  const q = query(collection(db(), 'sedeServicios'), where('sedeId', '==', sedeId))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      sedeId: String(data.sedeId || ''),
      servicioId: String(data.servicioId || ''),
      colaId: String(data.colaId || ''),
      activo: Boolean(data.activo),
    } satisfies SedeServicio
  })
}

export async function upsertSedeServicio(ss: SedeServicio): Promise<void> {
  const id = sedeServicioDocId(ss.sedeId, ss.servicioId)
  await setDoc(
    doc(db(), 'sedeServicios', id),
    { ...ss, id, updatedAt: new Date().toISOString() },
    { merge: true }
  )
}
