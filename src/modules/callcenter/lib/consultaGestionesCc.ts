/**
 * Consulta de gestiones CC por usuario (teléfono, correo o documento/ticket).
 * Lógica pura: arma las consultas de igualdad exacta y mapea los documentos
 * (incluidos los antiguos sin todos los campos) a fila de tabla y detalle.
 * Sin lecturas aquí: el acceso a Firestore vive en api/consultaGestionesCc.ts.
 */
import { correoValidoCc, construirKeyMail, normalizarCorreoCc } from './identidadCorreoCc'
import { analizarTelefonoCc, construirKeyTel } from './telefonoFmtCc'

export type ModoConsultaGestionesCc = 'telefono' | 'correo' | 'usuario'

export const LIMITE_CONSULTA_GESTIONES_CC = 50

/** Una consulta de igualdad exacta sobre `gestiones` (siempre con límite). */
export type ConsultaGestionSpecCc =
  | { campo: 'keyAtus'; valor: string }
  | { campo: 'telefonoLlamada'; valores: string[] }
  | { campo: 'correoRemitenteNotify'; valor: string }
  | { campo: 'casoId'; valor: string }

export type PlanConsultaGestionesCc =
  | { ok: true; consultas: ConsultaGestionSpecCc[]; clave: string }
  | { ok: false; error: string }

export const ETIQUETA_MODO_CONSULTA_CC: Record<ModoConsultaGestionesCc, string> = {
  telefono: 'Teléfono',
  correo: 'Correo electrónico',
  usuario: 'Usuario (documento o ticket)',
}

/** Variantes con que la planta o el formulario pudieron guardar `telefonoLlamada`. */
export function variantesTelefonoCc(raw: string): string[] {
  const a = analizarTelefonoCc(raw)
  const set = new Set<string>()
  const trimmed = String(raw || '').trim()
  if (a.tipo === 'LOCAL_SV' || a.tipo === 'LOCAL_503') {
    set.add(a.local8)
    set.add(`503${a.local8}`)
    set.add(`+503${a.local8}`)
  } else if (a.tipo === 'INTERNACIONAL') {
    set.add(a.digits)
    set.add(`50300${a.digits}`)
    set.add(`+${a.digits}`)
  }
  if (trimmed) set.add(trimmed)
  return Array.from(set).filter(Boolean).slice(0, 8)
}

/**
 * Plan de consulta según lo que escribió la persona. Vacío o inválido → error y
 * cero lecturas. «Usuario» = documento de la ficha (DUI/Residencia/DCA/Pasaporte,
 * campo `keyAtus`) o ticket (`casoId`); el nombre no se busca (no hay campo
 * normalizado y buscar por prefijo obligaría a leer de más).
 */
export function planConsultaGestionesCc(
  modo: ModoConsultaGestionesCc,
  textoRaw: string
): PlanConsultaGestionesCc {
  const texto = String(textoRaw || '').trim()
  if (!texto) return { ok: false, error: 'Escriba un dato para consultar.' }

  if (modo === 'telefono') {
    const key = construirKeyTel(texto)
    const variantes = variantesTelefonoCc(texto)
    if (!key || variantes.length === 0) {
      return { ok: false, error: 'Teléfono no válido. Escriba al menos 8 dígitos (ej. 7000-1234).' }
    }
    return {
      ok: true,
      clave: key,
      consultas: [
        { campo: 'keyAtus', valor: key },
        { campo: 'telefonoLlamada', valores: variantes },
      ],
    }
  }

  if (modo === 'correo') {
    const email = normalizarCorreoCc(texto)
    const key = construirKeyMail(email)
    if (!correoValidoCc(email) || !key) {
      return { ok: false, error: 'Correo no válido. Escriba la dirección completa (usuario@dominio).' }
    }
    return {
      ok: true,
      clave: email,
      consultas: [
        { campo: 'keyAtus', valor: key },
        { campo: 'correoRemitenteNotify', valor: email },
      ],
    }
  }

  // usuario: documento o ticket
  const compacto = texto.replace(/\s+/g, '').toUpperCase()
  if (/^(CC|ATUS|C)_[A-Z0-9]{8,}$/i.test(texto.replace(/\s+/g, ''))) {
    return {
      ok: true,
      clave: texto.replace(/\s+/g, ''),
      consultas: [{ campo: 'casoId', valor: texto.replace(/\s+/g, '') }],
    }
  }
  const prefijo = /^(DUI|RES|DCA|PAS)-(.+)$/.exec(compacto)
  if (prefijo) {
    const resto = prefijo[1] === 'DUI' ? prefijo[2].replace(/\D/g, '') : prefijo[2]
    if (prefijo[1] === 'DUI' && resto.length !== 9) {
      return { ok: false, error: 'El DUI debe tener 9 dígitos.' }
    }
    if (resto.length < 5) return { ok: false, error: 'Documento demasiado corto.' }
    const key = `${prefijo[1]}-${resto}`
    return { ok: true, clave: key, consultas: [{ campo: 'keyAtus', valor: key }] }
  }
  const digitos = compacto.replace(/\D/g, '')
  if (/^[\d-]+$/.test(compacto) && digitos.length === 9) {
    const key = `DUI-${digitos}`
    return { ok: true, clave: key, consultas: [{ campo: 'keyAtus', valor: key }] }
  }
  return {
    ok: false,
    error:
      'Escriba el DUI (9 dígitos), un documento con su tipo (PAS-…, RES-…, DCA-…) o el ticket (CC_…). Para buscar por nombre use la ficha del ciudadano.',
  }
}

// ── Mapeo de documentos ────────────────────────────────────────────────────

function rec(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

function txt(...vals: unknown[]): string {
  for (const v of vals) {
    if (v == null) continue
    if (Array.isArray(v)) {
      const j = v.map((x) => String(x ?? '').trim()).filter(Boolean).join(' | ')
      if (j) return j
      continue
    }
    if (typeof v === 'object') continue
    const t = String(v).trim()
    if (t) return t
  }
  return ''
}

export type DetalleGestionConsultaCc = {
  usuario: Array<[string, string]>
  empresa: Array<[string, string]>
  otros: Array<[string, string]>
  comentarioUsuario: string
  respuestaColaborador: string
}

export type FilaGestionConsultaCc = {
  id: string
  ticket: string
  dia: string
  hora: string
  telefono: string
  tipoServicio: string
  tipoContacto: string
  colaborador: string
  nombreUsuario: string
  servicio: string
  empresa: string
  registradoMs: number
  detalle: DetalleGestionConsultaCc
}

const TZ_SV = 'America/El_Salvador'

function partesFechaSv(iso: string): { dia: string; hora: string; ms: number } {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return { dia: '', hora: '', ms: 0 }
  try {
    const d = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ_SV,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms))
    const h = new Intl.DateTimeFormat('es-SV', {
      timeZone: TZ_SV,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms))
    return { dia: d, hora: h, ms }
  } catch {
    return { dia: iso.slice(0, 10), hora: iso.slice(11, 16), ms }
  }
}

function etiquetaNombreColaborador(data: Record<string, unknown>): string {
  const n = txt(data.agenteNombre)
  if (n) return n.toUpperCase()
  const email = txt(data.agenteEmail)
  return email ? email.split('@')[0] : ''
}

/** Convierte un documento de `gestiones` (incluso antiguo/incompleto) en fila + detalle. */
export function mapGestionConsultaCc(
  id: string,
  dataRaw: Record<string, unknown>
): FilaGestionConsultaCc | null {
  const data = rec(dataRaw)
  const origen = txt(data.origen)
  if (origen && origen !== 'CALLCENTER') return null

  const extra = rec(data.datosExtra)
  const sec = rec(extra.seccionServicio || data.seccionServicio)
  const du = rec(sec.datosUsuario || extra.datosUsuario)
  const emp = rec(data.datosEmpresa)
  const quejas = rec(sec.quejas)

  const registrado = txt(data.registradoEn)
  const { dia: diaIso, hora, ms } = partesFechaSv(registrado)
  const dia = txt(data.fechaSv).slice(0, 10) || diaIso

  const tipoServicio = txt(data.tipoServicio, data.tramiteCod).toUpperCase()
  const telefono = txt(data.telefonoLlamada, extra.telefonoContacto, du.celular, du.fijo)
  const correo = txt(extra.correoUsuario, data.correoRemitenteNotify, du.correo)
  const nombre = txt(
    extra.contactoNombre,
    [extra.contactoNombres, extra.contactoApellidos].map((x) => txt(x)).filter(Boolean).join(' '),
    du.nombre
  )
  const tipoContacto = txt(extra.tipoContacto).toUpperCase()
  const servicio = txt(data.servicios, sec.tramites, sec.motivos, extra.motivos)
  const empresaNombre = txt(emp.nombre, emp.comercial)
  const canal = [txt(data.canal), txt(data.subcanal)].filter(Boolean).join(' · ')
  const telTipo = txt(extra.telefonoTipo)
  const pais = txt(
    extra.lugarInternacional,
    extra.ubicacionInternacional,
    extra.paisCodigo,
    telTipo.startsWith('LOCAL') ? 'EL SALVADOR' : ''
  )

  const detalle: DetalleGestionConsultaCc = {
    usuario: [
      ['Tipo de servicio', tipoServicio],
      ['Canal de contacto', canal],
      ['Teléfono', telefono],
      ['Correo', correo],
      ['País', pais],
      ['Tipo de contacto', tipoContacto],
      ['Vulnerable', txt(extra.vulnerable, du.vulnerable, extra.caracteristica)],
      ['Departamento', txt(extra.departamento)],
      ['Municipio', txt(extra.municipio)],
      ['Distrito', txt(extra.distrito, extra.lugarContacto)],
    ],
    empresa: [
      ['Nombre', empresaNombre],
      ['Clasificación', txt(emp.clasificacion)],
      ['Sector', txt(emp.sector)],
      ['Dirección', txt(emp.direccionDenuncia, emp.direccion)],
      ['Distrito', txt(emp.distritoDenuncia)],
      ['Municipio', txt(emp.municipioDenuncia)],
      ['Departamento', txt(emp.departamentoDenuncia)],
    ],
    otros: [
      ['Conmutador', tipoServicio === 'CONMUTADOR' ? txt(sec.tipoLlamada) : ''],
      ['Nombre transferencia', txt(sec.extensionDestino)],
      ['Oficina denunciada', txt(emp.quejaOficina, quejas.sede)],
      ['Dirección denunciada', txt(quejas.direccion)],
      ['Área', txt(emp.quejaArea, quejas.area)],
      ['Funcionario', txt(quejas.funcionario)],
    ],
    comentarioUsuario: txt(data.comentarioUsuario),
    respuestaColaborador: txt(data.respuestaColaborador),
  }

  return {
    id,
    ticket: txt(data.casoId, id),
    dia,
    hora,
    telefono,
    tipoServicio,
    tipoContacto,
    colaborador: etiquetaNombreColaborador(data),
    nombreUsuario: nombre.toUpperCase(),
    servicio,
    empresa: empresaNombre.toUpperCase(),
    registradoMs: ms,
    detalle,
  }
}

/** Une resultados de varias consultas sin duplicar y ordena de más reciente a más antiguo. */
export function unirFilasConsultaCc(
  grupos: FilaGestionConsultaCc[][],
  limite = LIMITE_CONSULTA_GESTIONES_CC
): FilaGestionConsultaCc[] {
  const porId = new Map<string, FilaGestionConsultaCc>()
  for (const g of grupos) for (const f of g) if (!porId.has(f.id)) porId.set(f.id, f)
  return Array.from(porId.values())
    .sort((a, b) => b.registradoMs - a.registradoMs)
    .slice(0, limite)
}
