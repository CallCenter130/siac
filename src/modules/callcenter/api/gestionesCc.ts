/**
 * Gestiones CallCenter en Firestore (F2.2).
 * Misma colección `gestiones` que ATUS; discriminador `origen: 'CALLCENTER'`.
 */

import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore'
import { actualizarConHistorial } from '@/core/historialNegocio'
import { getSiacFirestore } from '@/core'
import { sinUndefined } from '@/core/sinUndefinedDeep'
import {
  fetchCaso,
  nuevoCasoId,
  payloadCasoNuevo,
  serializarCaso,
  vincularGestionACaso,
} from '@/modules/casos'
import type { CcEstado, CcPrioridad } from '../lib/catalogosCc'
import { actualizarCitaSeguimientoPublico } from '../lib/citaPresencialCc'
import { esCanalCorreos } from '../lib/catalogosCc'
import { nombreRankingColaborador } from '../lib/gestionesDiaCc'
import { registrarGestionBuzonDia } from './buzonDiaCc'
import { fechaSvHoy } from './llamadasDiaCc'

const COL = 'gestiones'

function db() {
  return getSiacFirestore()
}

/** Sección por tipo de servicio (CRM `seccionServicio` / `datosExtra`). */
/** Datos personales del denunciante (inspección) — CRM `datosUsuario`. */
export type DatosDenuncianteCc = {
  nombre?: string
  dui?: string
  cargo?: string
  fijo?: string
  celular?: string
  correo?: string
  /** Distrito de residencia del denunciante. */
  distritoResidencia?: string
}

export type SeccionServicioCc = {
  tipo: string
  tramites?: string[]
  /** Códigos LIST_TRAM alineados con `tramites` (mismo índice). */
  tramitesCod?: string[]
  /** Motivos de consulta 130 (LIST_MOTIV), alineados con motivosCod. */
  motivos?: string[]
  motivosCod?: string[]
  /**
   * Inspección: motivos adicionales que justifican la solicitud
   * (además de Denuncia anónima / Inspección especial, que van en `motivos`).
   * También se concatenan en `motivos` para reportes.
   */
  motivosJustifican?: string[]
  motivosJustificanCod?: string[]
  tipoLlamada?: string
  /** Extensión destino cuando tipoLlamada = TRANSFERENCIA INTERNA. */
  extensionDestino?: string
  centroRecreacion?: string
  solicitaInfo?: boolean
  alcaldia?: string
  /** Distrito vinculado al municipio (alcaldía / RNCAM). */
  distrito?: string
  puesto?: string
  anios?: string
  meses?: string
  regimen?: string
  /** Inspección: denuncia sin datos personales del denunciante. */
  denunciaAnonima?: boolean
  datosUsuario?: DatosDenuncianteCc | null
  quejas?: {
    sede?: string
    direccion?: string
    area?: string
    funcionario?: string
  }
  detalle?: string
  [key: string]: unknown
}

export type DatosEmpresaCc = {
  nombre?: string
  direccion?: string
  /** NATURAL | JURIDICA */
  personeria?: string
  comercial?: string
  /** Cód. estable del patrono/empresa (NIT / DUI normalizado, o catálogo equivalente). */
  empresaCod?: string
  sector?: string
  clasificacion?: string
  /** Legacy / texto libre de lugar. */
  lugarDenuncia?: string
  /** ID patrono: DUI (natural) o NIT (jurídica). */
  patrono?: string
  /** true cuando el empleador no está en LIST_EMPRESA y se digitó a mano. */
  patronoNoRegistrado?: boolean
  /**
   * ROWID único (18 dígitos, convención ATUS) del patrono no registrado.
   * Referencia `ccPatronos/{patronoRowId}`; se conserva en cada edición posterior.
   */
  patronoRowId?: string
  /** Nombre del dueño / propietario: sustituye a la razón social si se desconoce. */
  nombreDueno?: string
  telefonoEmpresa?: string
  emailEmpresa?: string
  /** Dirección distinta a casa matriz (si aplica). */
  direccionDenuncia?: string
  /** CASA MATRIZ | SUCURSAL */
  tipoLugarDenuncia?: string
  /** Distrito nacional del lugar de la denuncia (nombre corto). */
  distritoDenuncia?: string
  /** Municipio del lugar de denuncia (reforma 2023). */
  municipioDenuncia?: string
  /** Departamento del lugar de denuncia. */
  departamentoDenuncia?: string
  /** ISO 3166-2 del departamento de denuncia. */
  regionIsoDenuncia?: string
  /** geoId del distrito de denuncia. */
  geoIdDenuncia?: string
  quejaOficina?: string
  quejaArea?: string
  [key: string]: unknown
}

export type DatosExtraCc = {
  seccionServicio?: SeccionServicioCc
  anonimo?: boolean
  tipoContacto?: string
  /** Nombre(s) del contacto al inicio de la captura. */
  contactoNombres?: string
  contactoApellidos?: string
  /** Nombre completo o ANÓNIMO. */
  contactoNombre?: string
  lugarContacto?: string
  /** Distrito de donde llama (F2.2c) — nombre corto. */
  distrito?: string
  /** Municipio (reforma 2023) del lugar de contacto / llamada. */
  municipio?: string
  /** Departamento (SV) del lugar de contacto / llamada. */
  departamento?: string
  /** ISO 3166-2:SV — ej. SV-SS. */
  regionIso?: string
  /** Clave geografia/{id} — ej. DIS-SAN-SALVADOR. */
  geoId?: string
  /** Prefijo planta 50300 detectado. */
  troncalIntl?: boolean
  paisCodigo?: string
  lugarInternacional?: string
  ubicacionInternacional?: string
  telefonoTipo?: string
  telefonoContacto?: string
  denunciaAnonima?: boolean
  origenCaptura?: string
  /** Códigos LIST_TRAM (además de nombres en seccionServicio.tramites). */
  tramitesCod?: string[]
  [key: string]: unknown
}

export type CierreMotivoCc = 'CERRADO_AGENTE' | 'ATENDIDO_PRESENCIAL' | 'NO_PRESENTADO'
export type CitaEstadoCc = 'PROGRAMADA' | 'PRESENTADO' | 'NO_PRESENTADO'

export type GestionCcInput = {
  keyAtus: string
  canal: string
  subcanal?: string
  tipoServicio: string
  servicios?: string
  institucion?: string
  direccion?: string
  comentarioUsuario: string
  respuestaColaborador: string
  telefonoLlamada?: string
  callId?: string
  /** Id del documento de la llamada en `ccLlamadasDia`: vínculo explícito llamada ↔ formulario. */
  llamadaDiaId?: string
  emailThreadId?: string
  estado?: CcEstado | string
  prioridad?: CcPrioridad | string
  sedeId?: string
  casoId?: string
  agenteEmail: string
  /** Nombre para el ranking diario (APELLIDOS, NOMBRES). */
  agenteNombre?: string
  datosEmpresa?: DatosEmpresaCc | null
  datosExtra?: DatosExtraCc | null
  /** Sexo del contacto (H/M) — informe DA / export DB_DatosCCSIAC. */
  sexo?: 'H' | 'M' | string
  /** Oficina / notificación ABIERTA */
  oficinaCod?: string
  oficinaNombre?: string
  unidadId?: string
  notificarOficina?: boolean
  /** EN_PROCESO: correos institucionales de traslado. */
  correosTraslado?: string[]
  /** Correo del remitente para aviso de traslado (ABIERTA / EN_PROCESO). */
  correoRemitenteNotify?: string
  /** Cuerpo/resumen del correo original del remitente (buzones). */
  cuerpoCorreoRemitente?: string
  /** Cita DERIVADA_PRESENCIAL */
  citaProgramadaAt?: string
  citaSedeId?: string
  citaSedeNombre?: string
  citaServicioId?: string
  citaEmailSeguimiento?: string
  citaToken?: string
  citaUrlSeguimiento?: string
  citaEstado?: CitaEstadoCc
  citaNotas?: string
  cierreMotivo?: CierreMotivoCc
  /** Tiempo de captura (lib/tiempoCapturaCc.ts). Opcionales: gestiones antiguas no los tienen. */
  inicioCapturaEn?: string
  finCapturaEn?: string
  duracionCapturaSeg?: number
  /** Trazabilidad del asistente de calidad (Gem). Mismo documento, sin lecturas extra. */
  usoGemCalidad?: boolean
  usoGemCalidadAt?: string
  usoGemCalidadVeces?: number
  editoTrasGem?: boolean
}

export type GestionCcDoc = GestionCcInput & {
  gestionId: string
  origen: 'CALLCENTER'
  registradoEn: string
  actualizadoEn?: string
}

export async function registrarGestionCc(input: GestionCcInput): Promise<GestionCcDoc> {
  const keyAtus = input.keyAtus.trim().toUpperCase()
  const canal = input.canal.trim().toUpperCase()
  const tipoServicio = input.tipoServicio.trim().toUpperCase()
  const comentarioUsuario = input.comentarioUsuario.trim()
  const respuestaColaborador = input.respuestaColaborador.trim()
  const agenteEmail = input.agenteEmail.trim().toLowerCase()

  if (!keyAtus) throw new Error('Falta KEY_ATUS')
  if (!canal) throw new Error('Falta canal')
  if (!tipoServicio) throw new Error('Falta tipo de servicio')
  if (!comentarioUsuario) throw new Error('Falta comentario del usuario')
  if (!respuestaColaborador) throw new Error('Falta respuesta del colaborador')
  if (!agenteEmail) throw new Error('Falta agente')

  const estado = String(input.estado || 'CERRADA').toUpperCase()
  let prioridad = String(input.prioridad || 'NORMAL').toUpperCase()
  if (estado === 'DERIVADA_PRESENCIAL') prioridad = 'URGENTE'

  const ahora = new Date().toISOString()
  const casoId = input.casoId?.trim() || nuevoCasoId('CC')

  const cierreMotivo =
    input.cierreMotivo ||
    (estado === 'CERRADA' ? ('CERRADO_AGENTE' as const) : undefined)

  const payload: Record<string, unknown> = {
    origen: 'CALLCENTER',
    keyAtus,
    // Compat timeline / HIST ATUS: tipoServicio ≈ trámite
    tramiteCod: tipoServicio,
    tramiteNombre: tipoServicio,
    canal,
    subcanal: input.subcanal?.trim() || null,
    tipoServicio,
    servicios: input.servicios?.trim() || null,
    institucion: (input.institucion || 'MTPS').trim().toUpperCase(),
    direccion: input.direccion?.trim() || input.oficinaCod?.trim() || null,
    comentarioUsuario,
    respuestaColaborador,
    telefonoLlamada: input.telefonoLlamada?.trim() || null,
    callId: input.callId?.trim() || null,
    llamadaDiaId: input.llamadaDiaId?.trim() || null,
    emailThreadId: input.emailThreadId?.trim() || null,
    estado,
    prioridad,
    casoId,
    sedeId: input.sedeId || input.citaSedeId || null,
    agenteEmail,
    agenteNombre:
      input.agenteNombre?.trim().toUpperCase() ||
      nombreRankingColaborador({ email: agenteEmail }),
    oficinaCod: input.oficinaCod?.trim().toUpperCase() || null,
    oficinaNombre: input.oficinaNombre?.trim() || null,
    unidadId: input.unidadId?.trim() || null,
    notificarOficina: input.notificarOficina === true,
    correosTraslado:
      input.correosTraslado && input.correosTraslado.length
        ? input.correosTraslado.map((e) => e.trim().toLowerCase()).filter(Boolean)
        : null,
    correoRemitenteNotify: input.correoRemitenteNotify?.trim().toLowerCase() || null,
    citaProgramadaAt: input.citaProgramadaAt || null,
    citaSedeId: input.citaSedeId || null,
    citaSedeNombre: input.citaSedeNombre || null,
    citaServicioId: input.citaServicioId || null,
    citaEmailSeguimiento: input.citaEmailSeguimiento?.trim().toLowerCase() || null,
    citaToken: input.citaToken || null,
    citaUrlSeguimiento: input.citaUrlSeguimiento || null,
    citaEstado: input.citaEstado || null,
    citaNotas: input.citaNotas?.trim() || null,
    cierreMotivo: cierreMotivo || null,
    presentadoAt: null,
    notificadoOficinaAt: null,
    notificadoOficinaA: null,
    datosEmpresa: input.datosEmpresa && Object.keys(input.datosEmpresa).length
      ? input.datosEmpresa
      : null,
    datosExtra: input.datosExtra && Object.keys(input.datosExtra).length
      ? input.datosExtra
      : null,
    sexo:
      input.sexo === 'H' || input.sexo === 'M'
        ? input.sexo
        : String(input.sexo || '').trim().toUpperCase() === 'H' ||
            String(input.sexo || '').trim().toUpperCase() === 'M'
          ? String(input.sexo).trim().toUpperCase()
          : null,
    registradoEn: ahora,
    actualizadoEn: ahora,
    fechaSv: fechaSvHoy(),
    ...(input.inicioCapturaEn &&
    input.finCapturaEn &&
    typeof input.duracionCapturaSeg === 'number' &&
    Number.isFinite(input.duracionCapturaSeg) &&
    input.duracionCapturaSeg >= 0
      ? {
          inicioCapturaEn: input.inicioCapturaEn,
          finCapturaEn: input.finCapturaEn,
          duracionCapturaSeg: input.duracionCapturaSeg,
        }
      : {}),
    ...(typeof input.usoGemCalidad === 'boolean'
      ? {
          usoGemCalidad: input.usoGemCalidad,
          usoGemCalidadAt: input.usoGemCalidadAt || null,
          usoGemCalidadVeces: Number(input.usoGemCalidadVeces) || 0,
          editoTrasGem: input.editoTrasGem === true,
        }
      : {}),
  }

  const ref = await addDoc(collection(db(), COL), sinUndefined(payload))

  if (esCanalCorreos(canal)) {
    try {
      await registrarGestionBuzonDia({
        tipoServicio,
        subcanal: input.subcanal,
      })
    } catch {
      // Apertura del día puede no existir aún; el contador se reconcilia al abrir Buzones.
    }
  }

  try {
    const existente = await fetchCaso(casoId)
    if (existente) {
      await vincularGestionACaso(casoId, ref.id)
    } else {
      const caso = payloadCasoNuevo({
        casoId,
        canalApertura: 'CALLCENTER',
        keyAtus,
        sedeId: input.sedeId,
        gestionId: ref.id,
        abiertoAt: ahora,
      })
      await setDoc(doc(db(), 'casos', caso.casoId), serializarCaso(caso))
    }
  } catch {
    // Gestión ya quedó; vínculo caso reparable después.
  }

  return {
    ...input,
    keyAtus,
    canal,
    tipoServicio,
    comentarioUsuario,
    respuestaColaborador,
    estado,
    prioridad,
    casoId,
    agenteEmail,
    gestionId: ref.id,
    origen: 'CALLCENTER',
    registradoEn: ahora,
    actualizadoEn: ahora,
  }
}

export async function actualizarEstadoGestionCc(
  gestionId: string,
  estado: string,
  agenteEmail: string
): Promise<void> {
  const est = estado.trim().toUpperCase()
  if (!gestionId || !est) throw new Error('Falta gestión o estado')
  await actualizarConHistorial(doc(db(), COL, gestionId), 'gestiones', {
    estado: est,
    ...(est === 'DERIVADA_PRESENCIAL' ? { prioridad: 'URGENTE' } : {}),
    actualizadoEn: new Date().toISOString(),
    actualizadoPor: agenteEmail.trim().toLowerCase(),
  })
}

/** Gestiones CC del agente (más recientes primero). */
export async function fetchGestionesCcAgente(
  agenteEmail: string,
  max = 40
): Promise<GestionCcDoc[]> {
  const email = agenteEmail.trim().toLowerCase()
  if (!email) return []
  const q = query(
    collection(db(), COL),
    where('origen', '==', 'CALLCENTER'),
    where('agenteEmail', '==', email),
    orderBy('registradoEn', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapGestionCc(d.id, d.data() as Record<string, unknown>))
}

/** Historial CC de un ciudadano (columna derecha del escritorio). */
export async function fetchGestionesCcPorKey(
  keyAtus: string,
  max = 25
): Promise<GestionCcDoc[]> {
  const key = keyAtus.trim().toUpperCase()
  if (!key) return []
  const q = query(
    collection(db(), COL),
    where('origen', '==', 'CALLCENTER'),
    where('keyAtus', '==', key),
    orderBy('registradoEn', 'desc'),
    limit(max)
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => mapGestionCc(d.id, d.data() as Record<string, unknown>))
}

function mapGestionCc(id: string, data: Record<string, unknown>): GestionCcDoc {
  return {
    gestionId: id,
    origen: 'CALLCENTER',
    keyAtus: String(data.keyAtus || ''),
    canal: String(data.canal || ''),
    subcanal: data.subcanal ? String(data.subcanal) : undefined,
    tipoServicio: String(data.tipoServicio || data.tramiteCod || ''),
    servicios: data.servicios ? String(data.servicios) : undefined,
    institucion: data.institucion ? String(data.institucion) : undefined,
    direccion: data.direccion ? String(data.direccion) : undefined,
    comentarioUsuario: String(data.comentarioUsuario || ''),
    respuestaColaborador: String(data.respuestaColaborador || ''),
    telefonoLlamada: data.telefonoLlamada ? String(data.telefonoLlamada) : undefined,
    callId: data.callId ? String(data.callId) : undefined,
    emailThreadId: data.emailThreadId ? String(data.emailThreadId) : undefined,
    estado: String(data.estado || ''),
    prioridad: data.prioridad ? String(data.prioridad) : undefined,
    casoId: data.casoId ? String(data.casoId) : undefined,
    sedeId: data.sedeId ? String(data.sedeId) : undefined,
    agenteEmail: String(data.agenteEmail || ''),
    oficinaCod: data.oficinaCod ? String(data.oficinaCod) : undefined,
    oficinaNombre: data.oficinaNombre ? String(data.oficinaNombre) : undefined,
    unidadId: data.unidadId ? String(data.unidadId) : undefined,
    notificarOficina: data.notificarOficina === true,
    citaProgramadaAt: data.citaProgramadaAt ? String(data.citaProgramadaAt) : undefined,
    citaSedeId: data.citaSedeId ? String(data.citaSedeId) : undefined,
    citaSedeNombre: data.citaSedeNombre ? String(data.citaSedeNombre) : undefined,
    citaServicioId: data.citaServicioId ? String(data.citaServicioId) : undefined,
    citaEmailSeguimiento: data.citaEmailSeguimiento
      ? String(data.citaEmailSeguimiento)
      : undefined,
    citaToken: data.citaToken ? String(data.citaToken) : undefined,
    citaUrlSeguimiento: data.citaUrlSeguimiento ? String(data.citaUrlSeguimiento) : undefined,
    citaEstado: data.citaEstado ? (String(data.citaEstado) as CitaEstadoCc) : undefined,
    inicioCapturaEn: data.inicioCapturaEn ? String(data.inicioCapturaEn) : undefined,
    finCapturaEn: data.finCapturaEn ? String(data.finCapturaEn) : undefined,
    duracionCapturaSeg:
      typeof data.duracionCapturaSeg === 'number' ? data.duracionCapturaSeg : undefined,
    citaNotas: data.citaNotas ? String(data.citaNotas) : undefined,
    cierreMotivo: data.cierreMotivo ? (String(data.cierreMotivo) as CierreMotivoCc) : undefined,
    datosEmpresa: (data.datosEmpresa as DatosEmpresaCc) || undefined,
    datosExtra: (data.datosExtra as DatosExtraCc) || undefined,
    registradoEn: String(data.registradoEn || ''),
    actualizadoEn: data.actualizadoEn ? String(data.actualizadoEn) : undefined,
  }
}

/** Actualiza la URL de seguimiento. Lista blanca: solo ese campo.  */
export async function actualizarCitaUrlSeguimientoCc(gestionId: string, url: string): Promise<void> {
  if (!gestionId) throw new Error('Falta gestión')
  await actualizarConHistorial(doc(db(), COL, gestionId), 'gestiones', {
    citaUrlSeguimiento: url,
    actualizadoEn: new Date().toISOString(),
  })
}

/** Marca cita presencial como presentada (ventanilla / agente). */
export async function marcarCitaPresentadaCc(
  gestionId: string,
  agenteEmail: string,
  citaToken?: string
): Promise<void> {
  if (!gestionId) throw new Error('Falta gestión')
  const ahora = new Date().toISOString()
  await actualizarConHistorial(doc(db(), COL, gestionId), 'gestiones', {
    presentadoAt: ahora,
    citaEstado: 'PRESENTADO',
    cierreMotivo: 'ATENDIDO_PRESENCIAL',
    estado: 'CERRADA',
    actualizadoEn: ahora,
    actualizadoPor: agenteEmail.trim().toLowerCase(),
  })
  if (citaToken) {
    await actualizarCitaSeguimientoPublico(citaToken, { estadoCita: 'PRESENTADO' })
  }
}
