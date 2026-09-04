/**
 * Carga el catálogo misional julio 2025 en org + servicios + kbFichas.
 * Idempotente. Tras cargar, publica fichas a VIGENTE + kbPublicado (catálogo activo CC).
 */
import {
  fetchListasMaestras,
  fetchOrgUnidades,
  fetchServicios,
  upsertOrgUnidad,
  upsertSedeUnidad,
  upsertServicio,
} from '@/modules/mantenimiento/api/catalog'
import { nextServicioId, nextUnidadId } from '@/modules/mantenimiento/lib/ids'
import { KB_SEDE_CASA_DEFAULT } from '@/types/conocimiento'
import type { OrgUnidad, Servicio } from '@/types/siac'
import seed from '../data/catalogoMisionalJulio2025.json'
import { fetchKbFichas, upsertKbFichaIdentidad } from './kbFichas'
import { publicarTodasKbFichas } from './kbWorkflow'
import { cadenaOrganica } from '../lib/orgKb'
import {
  buscarUnidadHija,
  coincideNombreServicio,
  construirFichaMisional,
  cortarKb,
  descripcionServicioCatalogo,
  mensajePermisoCatalogo,
  nombresCandidatosFila,
  ordenUnidades,
  puedeActualizarFichaCatalogo,
  primerCorreo,
  resolverDireccionCatalogo,
  type CatalogoMisionalSeed,
  type CatalogoMisionalServicio,
} from '../lib/catalogoMisional'

const CATALOGO = seed as CatalogoMisionalSeed

export type ResultadoIngestCatalogo = {
  unidadesCreadas: number
  serviciosCreados: number
  fichasCreadas: number
  omitidos: number
  avisos: string[]
  errores: string[]
  publicadasCc: number
  omitidasPublicacion: number
}

function servicioEnDireccion(
  org: OrgUnidad[],
  servicios: Servicio[],
  direccionId: string,
  fila: CatalogoMisionalServicio
): Servicio | undefined {
  const candidatos = nombresCandidatosFila(fila)
  return servicios.find((s) => {
    if (!coincideNombreServicio(s.nombre, candidatos)) return false
    return cadenaOrganica(org, s.unidadId).direccion?.unidadId === direccionId
  })
}

export async function ingestarCatalogoMisionalJulio2025(
  actorEmail: string
): Promise<ResultadoIngestCatalogo> {
  const email = actorEmail.trim().toLowerCase()
  if (!email) throw new Error('Sesión requerida para cargar el catálogo.')

  const [org0, servicios0, listas, fichas0] = await Promise.all([
    fetchOrgUnidades(),
    fetchServicios(),
    fetchListasMaestras(),
    fetchKbFichas({ nacional: true }).catch((e) => {
      throw new Error(mensajePermisoCatalogo(e))
    }),
  ])
  const org = [...org0]
  const servicios = [...servicios0]
  const fichas = [...fichas0]
  const avisos = [...CATALOGO.avisos]
  const errores: string[] = []
  const idsUnidad = new Set(org.map((u) => u.unidadId))
  const idsServicio = new Set(servicios.map((s) => s.servicioId))

  const dirByCode = new Map<string, OrgUnidad>()
  for (const [code, meta] of Object.entries(CATALOGO.direcciones)) {
    const dir = resolverDireccionCatalogo(org, listas, code, meta.nombre)
    if (!dir) {
      throw new Error(
        `No está la Dirección ${meta.nombre} (${code}). Cargala en Organización / LIST_DIREC antes del catálogo.`
      )
    }
    dirByCode.set(code, dir)
  }

  const unitIdByKey = new Map<string, string>()
  let unidadesCreadas = 0

  for (const u of ordenUnidades(CATALOGO.units)) {
    const dir = dirByCode.get(u.dir)
    if (!dir) continue
    const parentId = u.parentKey ? unitIdByKey.get(u.parentKey) || dir.unidadId : dir.unidadId
    if (u.existingId && idsUnidad.has(u.existingId)) {
      unitIdByKey.set(u.key, u.existingId)
      continue
    }
    const hit = buscarUnidadHija(org, parentId, u.nombre)
    if (hit) {
      unitIdByKey.set(u.key, hit.unidadId)
      continue
    }
    const unidadId = nextUnidadId(u.tipo, u.nombre, idsUnidad)
    const contactos = CATALOGO.servicios.find((s) => s.unitKey === u.key && (s.telefono || s.correo))
    const nueva: OrgUnidad = {
      unidadId,
      tipo: u.tipo,
      parentId,
      nombre: u.nombre,
      activo: true,
      enlaceTelefono: contactos?.telefono || '',
      enlaceCorreo: primerCorreo(contactos?.correo || ''),
    }
    try {
      await upsertOrgUnidad(nueva, email)
      await upsertSedeUnidad(
        { sedeId: KB_SEDE_CASA_DEFAULT, unidadId, activo: true },
        email
      )
    } catch (e) {
      errores.push(`${u.nombre}: ${mensajePermisoCatalogo(e)}`)
      continue
    }
    org.push(nueva)
    idsUnidad.add(unidadId)
    unitIdByKey.set(u.key, unidadId)
    unidadesCreadas += 1
  }

  let serviciosCreados = 0
  let fichasCreadas = 0
  let omitidos = 0

  for (const fila of CATALOGO.servicios) {
    const dir = dirByCode.get(fila.dir)
    if (!dir) continue
    const unidadId = (fila.unitKey && unitIdByKey.get(fila.unitKey)) || dir.unidadId
    const nombre = cortarKb(fila.nombre, 180)
    const descripcion = descripcionServicioCatalogo(fila)
    let srv = servicioEnDireccion(org, servicios, dir.unidadId, fila)
    if (!srv) {
      const servicioId = nextServicioId(fila.nombre, idsServicio)
      srv = {
        servicioId,
        unidadId,
        nombre,
        descripcion,
        activo: !fila.interno,
        tramiteCod: fila.tramiteCod || undefined,
      }
      try {
        await upsertServicio(srv, email)
      } catch (e) {
        errores.push(`${fila.nombre}: ${mensajePermisoCatalogo(e)}`)
        continue
      }
      servicios.push(srv)
      idsServicio.add(srv.servicioId)
      serviciosCreados += 1
    } else if (srv.nombre !== nombre || (srv.descripcion || '') !== descripcion) {
      srv = {
        ...srv,
        nombre,
        descripcion,
        tramiteCod: fila.tramiteCod || srv.tramiteCod,
      }
      try {
        await upsertServicio(srv, email)
      } catch (e) {
        errores.push(`${fila.nombre}: ${mensajePermisoCatalogo(e)}`)
        continue
      }
      const idx = servicios.findIndex((x) => x.servicioId === srv!.servicioId)
      if (idx >= 0) servicios[idx] = srv!
    }

    const actual = fichas.find((f) => f.servicioId === srv!.servicioId)
    if (!puedeActualizarFichaCatalogo(actual)) {
      omitidos += 1
      if (actual && actual.estado !== 'BORRADOR') {
        avisos.push(`Ficha intacta (${actual.estado}): ${fila.nombre}`)
      }
      continue
    }
    const ficha = construirFichaMisional({
      servicioId: srv!.servicioId,
      direccionId: dir.unidadId,
      unidadId: srv!.unidadId,
      fila,
      actorEmail: email,
    })
    if (actual) {
      ficha.createdAt = actual.createdAt
      ficha.createdBy = actual.createdBy
      ficha.version = actual.version
    }
    try {
      await upsertKbFichaIdentidad(ficha, email, !actual)
      fichasCreadas += 1
    } catch (e) {
      errores.push(`${fila.nombre}: ${mensajePermisoCatalogo(e)}`)
    }
  }

  const pub = await publicarTodasKbFichas({
    actorEmail: email,
    nacional: true,
  }).catch((e) => {
    errores.push(mensajePermisoCatalogo(e))
    return { publicadas: 0, omitidas: 0, errores: [] as string[] }
  })
  errores.push(...pub.errores)

  return {
    unidadesCreadas,
    serviciosCreados,
    fichasCreadas,
    omitidos,
    avisos,
    errores,
    publicadasCc: pub.publicadas,
    omitidasPublicacion: pub.omitidas,
  }
}
