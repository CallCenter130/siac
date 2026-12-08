/**
 * Consulta de gestiones CC por usuario (teléfono, correo o documento/ticket).
 * Lógica pura: arma las consultas de igualdad exacta y mapea los documentos
 * (incluidos los antiguos sin todos los campos) a fila de tabla y detalle.
 * Sin lecturas aquí: el acceso a Firestore vive en api/consultaGestionesCc.ts.
 */
import { correoValidoCc, construirKeyMail, normalizarCorreoCc } from './identidadCorreoCc'
import { panelParaTipoServicio, type CcPanelSeccion } from './catalogosCc'
import { partirMotivosInspeccion, tramiteSeleccionEsInspeccion } from './inspeccionCc'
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

export type ChipConsultaCc = { texto: string; cod?: string }
export type GrupoChipsConsultaCc = { titulo: string; chips: ChipConsultaCc[] }

/** Sección visible del detalle: solo se crea si tiene contenido. */
export type SeccionDetalleConsultaCc = {
  clave: string
  titulo: string
  campos: Array<[string, string]>
  grupos: GrupoChipsConsultaCc[]
  /** Notas cortas (p. ej. «Denuncia anónima»). */
  notas: string[]
}

/** Bloque de texto libre (conserva saltos de línea). */
export type TextoDetalleConsultaCc = { clave: string; titulo: string; texto: string }

export type DetalleGestionConsultaCc = {
  panel: CcPanelSeccion
  /** Servicio, motivos, persona, empresa, etc., en el orden del formulario de captura. */
  secciones: SeccionDetalleConsultaCc[]
  /** Comentarios reales y mensaje del remitente (nunca el resumen automático del conmutador). */
  textos: TextoDetalleConsultaCc[]
  /** true si algún comentario era el resumen automático «Conmutador · …» y se ocultó. */
  resumenAutomatico: boolean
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
  canal: string
  /** Documento de la ficha (DUI/RES/DCA/PAS) si la gestión se ligó a uno. */
  documento: string
  callId: string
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

function quitarTildes(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

/** Lista de textos (acepta arreglo o texto suelto); descarta vacíos y repetidos. */
function lista(v: unknown): string[] {
  const arr = Array.isArray(v) ? v : v == null || typeof v === 'object' ? [] : [v]
  const out: string[] = []
  for (const x of arr) {
    const t = String(x ?? '').trim()
    if (t && !out.includes(t)) out.push(t)
  }
  return out
}

function chips(nombres: unknown, codigos?: unknown): ChipConsultaCc[] {
  const n = Array.isArray(nombres) ? nombres : lista(nombres)
  const c = Array.isArray(codigos) ? codigos : []
  const out: ChipConsultaCc[] = []
  n.forEach((x, i) => {
    const texto = String(x ?? '').trim()
    if (!texto || out.some((o) => o.texto === texto)) return
    const cod = String(c[i] ?? '').trim()
    out.push(cod ? { texto, cod } : { texto })
  })
  return out
}

function campos(...pares: Array<[string, string]>): Array<[string, string]> {
  return pares.filter(([, v]) => String(v || '').trim() !== '')
}

function seccion(
  clave: string,
  titulo: string,
  partes: {
    campos?: Array<[string, string]>
    grupos?: GrupoChipsConsultaCc[]
    notas?: string[]
  }
): SeccionDetalleConsultaCc | null {
  const c = campos(...(partes.campos || []))
  const g = (partes.grupos || []).filter((x) => x.chips.length > 0)
  const n = (partes.notas || []).filter(Boolean)
  if (!c.length && !g.length && !n.length) return null
  return { clave, titulo, campos: c, grupos: g, notas: n }
}

/** Texto automático que el formulario guarda en CONMUTADOR cuando no pide comentarios. */
export const RESUMEN_CONMUTADOR_RE = /^\s*Conmutador\s*·\s*/i

export function esResumenAutomaticoConmutadorCc(texto: unknown): boolean {
  return RESUMEN_CONMUTADOR_RE.test(String(texto ?? ''))
}

const ETIQUETA_PANEL: Record<CcPanelSeccion, string> = {
  asesoria: 'Asesoría / solicitud de trámite',
  inspeccion: 'Solicitud de inspección',
  conmutador: 'Conmutador',
  centroRecre: 'Centros de recreación',
  alcaldia: 'Alcaldía municipal',
  quejas: 'Buzón de quejas',
  sinPanel: 'Otro servicio',
}

const ETIQUETA_ESTADO: Record<string, string> = {
  CERRADA: 'Cerrada',
  ABIERTA: 'Abierta (trasladada a oficina)',
  EN_PROCESO: 'En proceso (trasladada)',
  DERIVADA_PRESENCIAL: 'Derivada a atención presencial',
}

const ETIQUETA_SEXO: Record<string, string> = { H: 'Hombre', M: 'Mujer' }

function documentoDeFicha(keyAtus: string): string {
  const m = /^(DUI|RES|DCA|PAS)-(.+)$/i.exec(keyAtus.trim())
  return m ? `${m[1].toUpperCase()} ${m[2]}` : ''
}

function siNo(v: unknown): string {
  return v === true ? 'Sí' : ''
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
  const panel = panelParaTipoServicio(quitarTildes(tipoServicio))
  const anonimo = extra.anonimo === true
  const telefono = txt(data.telefonoLlamada, extra.telefonoContacto, du.celular, du.fijo)
  const nombreContacto = txt(
    extra.contactoNombre,
    [extra.contactoNombres, extra.contactoApellidos].map((x) => txt(x)).filter(Boolean).join(' ')
  )
  // Para la tabla, el denunciante identifica al usuario si no hay nombre de contacto.
  const nombre = nombreContacto || txt(du.nombre)
  const tipoContacto = txt(extra.tipoContacto).toUpperCase()
  const servicio = txt(data.servicios, sec.tramites, sec.motivos, extra.motivos)
  const empresaNombre = txt(emp.nombre, emp.comercial, emp.nombreDueno)
  const canal = [txt(data.canal), txt(data.subcanal)].filter(Boolean).join(' · ')
  const telTipo = txt(extra.telefonoTipo)
  const pais = txt(
    extra.lugarInternacional,
    extra.ubicacionInternacional,
    extra.paisCodigo,
    telTipo.startsWith('LOCAL') ? 'EL SALVADOR' : ''
  )
  const keyAtus = txt(data.keyAtus)

  // ── Servicio y motivos (según lo que guarda hoy el formulario de captura) ──
  const tramites = chips(sec.tramites, sec.tramitesCod)
  const esInspeccion =
    panel === 'inspeccion' || tramiteSeleccionEsInspeccion(lista(sec.tramitesCod), lista(sec.tramites))
  const partidos = partirMotivosInspeccion(
    lista(sec.motivos ?? extra.motivos),
    Array.isArray(sec.motivosCod) ? (sec.motivosCod as unknown[]).map((x) => String(x ?? '')) : []
  )
  const justifican = lista(sec.motivosJustifican ?? extra.motivosJustifican)
  const gruposServicio: GrupoChipsConsultaCc[] = []
  if (panel === 'asesoria' || panel === 'inspeccion') {
    gruposServicio.push({ titulo: 'Trámites', chips: tramites })
    if (esInspeccion) {
      gruposServicio.push({
        titulo: 'Tipo de solicitud de inspección',
        chips: chips(partidos.tipo.motivos, partidos.tipo.motivosCod),
      })
      gruposServicio.push({
        titulo: 'Motivos que justifican la solicitud',
        chips: justifican.length
          ? chips(justifican, sec.motivosJustificanCod ?? extra.motivosJustificanCod)
          : chips(partidos.justifican.motivos, partidos.justifican.motivosCod),
      })
    } else {
      gruposServicio.push({
        titulo: 'Motivos de la consulta',
        chips: chips(sec.motivos ?? extra.motivos, sec.motivosCod ?? extra.motivosCod),
      })
    }
  }
  const haySeleccion = gruposServicio.some((g) => g.chips.length > 0)

  const secciones: SeccionDetalleConsultaCc[] = []
  const push = (s: SeccionDetalleConsultaCc | null) => {
    if (s) secciones.push(s)
  }

  push(
    seccion('servicio', panel === 'asesoria' && esInspeccion ? 'Asesoría sobre inspección' : 'Servicio y motivos', {
      grupos: gruposServicio,
      // Documentos antiguos sin trámites/motivos estructurados: solo el resumen.
      campos:
        (panel === 'asesoria' || panel === 'inspeccion') && !haySeleccion ? [['Servicios', servicio]] : [],
    })
  )

  // ── Persona que contacta ──
  push(
    seccion('persona', 'Persona que contactó', {
      campos: [
        ['Tipo de contacto', tipoContacto],
        ['Nombre', anonimo ? 'ANÓNIMO' : nombreContacto.toUpperCase()],
        ['Sexo', ETIQUETA_SEXO[txt(extra.sexo, data.sexo)] || ''],
        ['Teléfono', txt(data.telefonoLlamada, extra.telefonoContacto)],
        ['Correo', txt(extra.correoUsuario, data.correoRemitenteNotify)],
        ['País / lugar', pais],
        ['Departamento', txt(extra.departamento)],
        ['Municipio', txt(extra.municipio)],
        ['Distrito', txt(extra.distrito, extra.lugarContacto)],
        ['Vulnerable', txt(extra.vulnerable, du.vulnerable, extra.caracteristica)],
      ],
    })
  )

  // ── Datos propios de cada servicio ──
  if (panel === 'conmutador') {
    let tipoLlamada = txt(sec.tipoLlamada).toUpperCase()
    if (!tipoLlamada) {
      const r = [data.comentarioUsuario, data.respuestaColaborador]
        .map((x) => String(x ?? ''))
        .find((x) => RESUMEN_CONMUTADOR_RE.test(x))
      if (r) tipoLlamada = r.replace(RESUMEN_CONMUTADOR_RE, '').trim().toUpperCase()
    }
    push(
      seccion('conmutador', 'Llamada al conmutador', {
        campos: [
          ['Tipo de llamada', tipoLlamada === 'CONMUTADOR' ? '' : tipoLlamada],
          ['Extensión destino', txt(sec.extensionDestino)],
        ],
        notas: tipoLlamada === 'NO CONTESTA' ? ['La persona no contestó (llamada registrada como anónima).'] : [],
      })
    )
  }

  if (panel === 'inspeccion') {
    const denunciaAnonima = sec.denunciaAnonima === true || extra.denunciaAnonima === true
    push(
      seccion('denunciante', 'Denunciante', {
        notas: denunciaAnonima ? ['Denuncia anónima: no se registraron datos del denunciante.'] : [],
        campos: denunciaAnonima
          ? []
          : [
              ['Nombre', txt(du.nombre).toUpperCase()],
              ['DUI / documento', txt(du.dui)],
              ['Cargo en la empresa', txt(du.cargo)],
              ['Celular', txt(du.celular)],
              ['Teléfono fijo', txt(du.fijo)],
              ['Correo', txt(du.correo)],
              ['Distrito de residencia', txt(du.distritoResidencia)],
            ],
      })
    )
  }

  const usaEmpresa =
    panel === 'inspeccion' ||
    (panel === 'sinPanel' && Boolean(empresaNombre) && Object.keys(emp).length > 0)
  if (usaEmpresa) {
    const lugar = txt(emp.tipoLugarDenuncia, emp.lugarDenuncia)
    push(
      seccion('empresa', 'Empresa denunciada', {
        campos: [
          ['Razón social', txt(emp.nombre).toUpperCase()],
          ['Nombre comercial', txt(emp.comercial).toUpperCase()],
          ['Dueño / propietario', txt(emp.nombreDueno).toUpperCase()],
          ['NIT / DUI del patrono', txt(emp.patrono, emp.empresaCod)],
          ['Personería', txt(emp.personeria)],
          ['Sector', txt(emp.sector)],
          ['Clasificación', txt(emp.clasificacion)],
          ['Dirección (casa matriz)', txt(emp.direccion)],
          ['Teléfono', txt(emp.telefonoEmpresa)],
          ['Correo', txt(emp.emailEmpresa)],
          ['Lugar denunciado', lugar],
          ['Dirección de la sucursal', txt(emp.direccionDenuncia)],
          ['Distrito', txt(emp.distritoDenuncia)],
          ['Municipio', txt(emp.municipioDenuncia)],
          ['Departamento', txt(emp.departamentoDenuncia)],
        ],
        notas: emp.patronoNoRegistrado === true ? ['Patrono no registrado en el catálogo.'] : [],
      })
    )
  }

  if (panel === 'quejas') {
    push(
      seccion('quejas', 'Queja', {
        campos: [
          ['Sede / oficina denunciada', txt(quejas.sede, emp.quejaOficina)],
          ['Dirección denunciada', txt(quejas.direccion)],
          ['Área', txt(quejas.area, emp.quejaArea)],
          ['Funcionario', txt(quejas.funcionario)],
        ],
      })
    )
  }

  if (panel === 'centroRecre') {
    push(
      seccion('centro', 'Centro de recreación', {
        campos: [
          ['Centro', txt(sec.centroRecreacion)],
          ['Solicita información por correo', siNo(sec.solicitaInfo)],
        ],
      })
    )
  }

  if (panel === 'alcaldia') {
    push(
      seccion('alcaldia', 'Alcaldía municipal', {
        campos: [
          ['Alcaldía (municipio)', txt(sec.alcaldia)],
          ['Distrito', txt(sec.distrito)],
          ['Puesto', txt(sec.puesto)],
          ['Régimen', txt(sec.regimen)],
          ['Años', txt(sec.anios)],
          ['Meses', txt(sec.meses)],
          ['Solicita información por correo', siNo(sec.solicitaInfo)],
        ],
      })
    )
  }

  if (panel === 'sinPanel') {
    const det = txt(sec.detalle)
    push(
      seccion('detalle', 'Detalle del servicio', {
        campos: [['Detalle', det === 'Sección sin campos adicionales' ? '' : det]],
      })
    )
  }

  // ── Seguimiento (estado al cerrar la captura) ──
  const estadoCod = txt(data.estado).toUpperCase()
  const cita = partesFechaSv(txt(data.citaProgramadaAt))
  push(
    seccion('seguimiento', 'Seguimiento', {
      campos: [
        ['Estado', ETIQUETA_ESTADO[estadoCod] || estadoCod],
        ['Prioridad', txt(data.prioridad).toUpperCase() === 'URGENTE' ? 'URGENTE' : ''],
        ['Oficina', txt(data.oficinaNombre)],
        ['Trasladada a', lista(data.correosTraslado).join(', ')],
        ['Cita presencial', cita.dia ? `${cita.dia} ${cita.hora}`.trim() : ''],
        ['Sede de la cita', txt(data.citaSedeNombre)],
        ['Estado de la cita', txt(data.citaEstado)],
        ['Notas de la cita', txt(data.citaNotas)],
        ['Mensaje recibido', [txt(extra.fechaMensaje), txt(extra.horaMensaje)].filter(Boolean).join(' ')],
      ],
    })
  )

  // ── Textos: comentarios reales (no el resumen automático del conmutador) ──
  const crudoUsuario = String(data.comentarioUsuario ?? '').trim()
  const crudoColab = String(data.respuestaColaborador ?? '').trim()
  const resumenAutomatico =
    esResumenAutomaticoConmutadorCc(crudoUsuario) || esResumenAutomaticoConmutadorCc(crudoColab)
  const textos: TextoDetalleConsultaCc[] = []
  const mensaje = String(extra.cuerpoCorreoRemitente ?? '').trim()
  if (mensaje) textos.push({ clave: 'mensaje', titulo: 'Mensaje del remitente', texto: mensaje })
  if (crudoUsuario && !esResumenAutomaticoConmutadorCc(crudoUsuario)) {
    textos.push({ clave: 'usuario', titulo: 'Comentario del usuario', texto: crudoUsuario })
  }
  if (crudoColab && !esResumenAutomaticoConmutadorCc(crudoColab)) {
    textos.push({ clave: 'colaborador', titulo: 'Respuesta del colaborador', texto: crudoColab })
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
    nombreUsuario: anonimo && !nombre ? 'ANÓNIMO' : nombre.toUpperCase(),
    servicio,
    empresa: empresaNombre.toUpperCase(),
    canal,
    documento: documentoDeFicha(keyAtus),
    callId: txt(data.callId),
    registradoMs: ms,
    detalle: { panel, secciones, textos, resumenAutomatico },
  }
}

export function etiquetaPanelConsultaCc(panel: CcPanelSeccion): string {
  return ETIQUETA_PANEL[panel]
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
