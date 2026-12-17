import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/core'
import type { CiudadanoDoc, SexoCiudadano } from '@/types/siac'
import {
  TIPOS_DOCUMENTO_ATUS,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import {
  buscarPorTelefonoCc,
  hidratarCandidatoCc,
  resolverCiudadanoCc,
  type CandidatoTelCc,
} from '../api/ciudadanosCc'
import {
  registrarGestionCc,
  actualizarCitaUrlSeguimientoCc,
  type DatosDenuncianteCc,
  type DatosEmpresaCc,
  type SeccionServicioCc,
} from '../api/gestionesCc'
import { useListasMaestras, useSedes } from '@/modules/mantenimiento/hooks/useCatalog'
import {
  CC_BUZONES_MEDIOS,
  CC_CANALES_BUZONES,
  CC_CANALES_LLAMADA,
  CC_SUBCANALES_DIGITALES,
  CC_TIPOS_SERVICIO,
  esCanalCorreos,
  esCanalLlamada,
  esCanalRedes,
  panelParaTipoServicio,
  requiereSubcanalMedios,
} from '../lib/catalogosCc'
import {
  esConmutadorNoContesta,
  panelRequiereTramitesMotivos,
  validarQuejaCaptura,
} from '../lib/validacionCapturaCc'
import { validarEmpresaInspeccionCc } from '../lib/validacionEmpresaInspeccionCc'
import { normalizarEmpresaParaGuardarCc } from '../lib/patronoRowIdCc'
import { guardarPatronoNoRegistradoCc } from '../api/patronosCc'
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'
import {
  ESTADO_USO_GEM_INICIAL,
  construirTextoGemCalidadCc,
  copiarTextoPortapapelesCc,
  registrarAperturaGemCc,
  trazabilidadGemAlGuardarCc,
  type EstadoUsoGemCc,
} from '../lib/gemCalidadCc'
import {
  analizarTelefonoCc,
  CC_TIPOS_CONTACTO,
  construirKeyTel,
  esTelefonoLocalSv,
  lookupPaisTelefonoCc,
  normalizarTelefonoCc,
} from '../lib/identidadCc'
import { construirKeyMail, identificadoCapturaCc, correoValidoCc, normalizarCorreoCc } from '../lib/identidadCorreoCc'
import {
  formatearLugarIntl,
  nombrePaisDesdeListas,
} from '@/modules/mantenimiento/lib/seedPaisesIso'
import type { PrefillCorreoCc } from '../lib/prefillCorreoCc'
import {
  fmtDuracionLlamadaCc,
  fmtFechaHoraLlamadaCc,
  type PrefillLlamadaCc,
} from '../lib/llamadasSinFormularioCc'
import {
  citaProgramadaAtIso,
  emailValido,
  escribirCitaSeguimientoPublico,
  generarCitaToken,
  urlSeguimientoCita,
} from '../lib/citaPresencialCc'
import { notificarGestionCcGas } from '../lib/notificarCc'
import { cerrarCorreoBuzonesCc } from '../lib/buzonesCcApi'
import { decidirCierreBuzon } from '../lib/cierreBuzonCc'
import { TEXTO_AVISO_TRASLADO_REMITENTE } from '../lib/correosPorEstadoCierreCc'
import {
  esCorreoInstitucionalCc,
  normalizarListaCorreosCc,
  recopilarCorreosInstitucionalesCc,
  type CorreoInstitucionalOpcion,
} from '../lib/correosInstitucionalesCc'
import { fetchOrgUnidades } from '@/modules/mantenimiento/api/catalog'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import {
  resolverOficinaCc,
  type OficinaResueltaCc,
} from '../lib/resolverOficinaCc'
import { nombreRankingColaborador } from '../lib/gestionesDiaCc'
import { ModalCandidatosTelCc } from './ModalCandidatosTelCc'
import { ModalNoContestaCc } from './ModalNoContestaCc'
import { SeccionServicioCcForm } from './SeccionServicioCcForm'
import { type GeoVinculoCc } from '../lib/geografiaCc'
import { SelectGeografiaCc } from './SelectGeografiaCc'
import {
  esAsesoriaInspeccion,
  partirMotivosInspeccion,
} from '../lib/inspeccionCc'
import {
  esPausaBloqueanteCc,
  fmtHoraSv,
  type PausaRegistroCc,
} from '../lib/pausasCc'
import { useTiempoCapturaCc } from '../hooks/useTiempoCapturaCc'
import {
  CC_TIEMPO_OBJETIVO_CAPTURA_MIN,
  CC_TIEMPO_OBJETIVO_CAPTURA_SEG,
  calcularTiempoCaptura,
  capturaExcedida,
  claveLlamadaCaptura,
  formatearMmSs,
} from '../lib/tiempoCapturaCc'
import { sonarAvisoTiempoCapturaCc } from '../lib/faseLlamadaCc'
import { RelojFlotanteCapturaCc } from './RelojFlotanteCapturaCc'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type ModoId = 'documento' | 'telefono'

type SnapshotAntesNoContesta = {
  tipoServicio: string
  seccion: SeccionServicioCc | null
  datosEmpresa: DatosEmpresaCc | null
  modoId: ModoId
  anonimo: boolean
  tipoDoc: TipoDocumentoAtus
  numero: string
  nombres: string
  apellidos: string
  sexo: SexoCiudadano | ''
  tipoContacto: string
  distrito: string
  geoVinculo: GeoVinculoCc | null
  lugarIntl: string
  paisCodigo: string
  ubicacionIntl: string
  ciudadano: CiudadanoDoc | null
  comentarioUsuario: string
  respuestaColaborador: string
  correoUsuario: string
  subcanal: string
  subcanalOtro: string
  correosTrasladoSel: string[]
  citaFecha: string
  citaHora: string
  citaSedeId: string
  citaEmail: string
  citaNotas: string
}

type Props = {
  agenteEmail: string
  telefonoLlamada?: string
  callId?: string
  /** ANI/DMS activo → canal LLAMADA ENTRANTE bloqueado. */
  llamadaEnCurso?: boolean
  /** Tab omni izquierda: llamada | buzones (espejo CRM). */
  origenOmni?: 'llamada' | 'buzones'
  prefillCorreo?: PrefillCorreoCc | null
  onPrefillConsumido?: () => void
  /**
   * Llamada ya terminada sin formulario («Registrar en formulario»): se cargan sus datos, se
   * reinicia el reloj de captura y la gestión queda vinculada a esa llamada al guardar.
   */
  llamadaRecuperada?: PrefillLlamadaCc | null
  onQuitarLlamadaRecuperada?: () => void
  /** Id (ccLlamadasDia) de la llamada en curso, leído al guardar para vincularla al formulario. */
  getLlamadaDiaId?: () => string | null
  onIdentificado?: (ciudadano: CiudadanoDoc | null) => void
  onRegistrada?: (gestionId: string, casoId?: string, keyAtus?: string) => void
  /** Pausa operativa en curso que bloquea el formulario hasta finalizar. */
  bloqueadoPausa?: PausaRegistroCc | null
  onFinalizarPausa?: () => void
}

function buzonASubcanal(buzon?: string, badge?: string): string {
  const raw = (buzon || '').toUpperCase()
  if (badge === 'sugerencias' || raw.includes('SUGERENCIA') || raw.includes('QUEJA')) {
    return 'BUZON.SUGERENCIAS@MTPS.GOB.SV'
  }
  if (raw.includes('ASESORIA') || raw.includes('ASESORIALABORAL')) {
    return 'ASESORIALABORAL@MTPS.GOB.SV'
  }
  return CC_BUZONES_MEDIOS[0]
}

export function FormularioCapturaCc({
  agenteEmail,
  telefonoLlamada = '',
  callId = '',
  llamadaEnCurso = false,
  origenOmni = 'llamada',
  prefillCorreo = null,
  onPrefillConsumido,
  llamadaRecuperada = null,
  onQuitarLlamadaRecuperada,
  getLlamadaDiaId,
  onIdentificado,
  onRegistrada,
  bloqueadoPausa = null,
  onFinalizarPausa,
}: Props) {
  const auth = useAuth()
  const [modoId, setModoId] = useState<ModoId>('telefono')
  const [anonimo, setAnonimo] = useState(false)
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus>('DUI-')
  const [numero, setNumero] = useState('')
  const [telefonoId, setTelefonoId] = useState('')
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [sexo, setSexo] = useState<SexoCiudadano | ''>('')
  const [tipoContacto, setTipoContacto] = useState('')
  const [distrito, setDistrito] = useState('')
  const [ciudadano, setCiudadano] = useState<CiudadanoDoc | null>(null)
  const [modalCandidatos, setModalCandidatos] = useState<CandidatoTelCc[] | null>(null)

  const [canal, setCanal] = useState<string>(CC_CANALES_LLAMADA[0])
  const [subcanal, setSubcanal] = useState('')
  const [subcanalOtro, setSubcanalOtro] = useState('')
  const [tipoServicio, setTipoServicio] = useState<string>(CC_TIPOS_SERVICIO[0])
  const [seccion, setSeccion] = useState<SeccionServicioCc | null>(null)
  const [datosEmpresa, setDatosEmpresa] = useState<DatosEmpresaCc | null>(null)
  const [comentarioUsuario, setComentarioUsuario] = useState('')
  const [respuestaColaborador, setRespuestaColaborador] = useState('')
  const [estado, setEstado] = useState<string>('CERRADA')
  const [oficinaResuelta, setOficinaResuelta] = useState<OficinaResueltaCc | null>(null)
  const [oficinaBusy, setOficinaBusy] = useState(false)
  const [notificarOficina, setNotificarOficina] = useState(true)
  const [correosTrasladoSel, setCorreosTrasladoSel] = useState<string[]>([])
  const [correoTrasladoManual, setCorreoTrasladoManual] = useState('')
  const [opcionesCorreoInst, setOpcionesCorreoInst] = useState<CorreoInstitucionalOpcion[]>(
    []
  )
  const [dominioInst, setDominioInst] = useState('mtps.gob.sv')
  const [cuerpoCorreoRemitente, setCuerpoCorreoRemitente] = useState('')
  const [citaFecha, setCitaFecha] = useState('')
  const [citaHora, setCitaHora] = useState('')
  const [citaSedeId, setCitaSedeId] = useState('')
  const [citaEmail, setCitaEmail] = useState('')
  const [citaNotas, setCitaNotas] = useState('')
  const [emailThreadId, setEmailThreadId] = useState('')
  const [correoUsuario, setCorreoUsuario] = useState('')
  const [fechaMensaje, setFechaMensaje] = useState('')
  const [horaMensaje, setHoraMensaje] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [geoVinculo, setGeoVinculo] = useState<GeoVinculoCc | null>(null)
  const [lugarIntl, setLugarIntl] = useState('')
  const [paisCodigo, setPaisCodigo] = useState('')
  const [ubicacionIntl, setUbicacionIntl] = useState('')
  const { data: listasGeo } = useListasMaestras(true)
  const { data: sedes } = useSedes(true)
  const { opciones: estadosCierre, defaultCodigo: estadoCierreDefault, gemCalidadUrl } = useEstadosCierreCc()
  // Trazabilidad del asistente de calidad (Gem): vive en el estado del formulario y se guarda con la gestión.
  const [usoGem, setUsoGem] = useState<EstadoUsoGemCc>(ESTADO_USO_GEM_INICIAL)
  const [avisoGem, setAvisoGem] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [modalNoContesta, setModalNoContesta] = useState(false)
  const [noContestaConfirmado, setNoContestaConfirmado] = useState(false)

  /** CONMUTADOR: comentarios solo si tipo de llamada = OTRO. */
  const panelServicio = panelParaTipoServicio(tipoServicio)
  const tipoLlamadaConmutador = String(seccion?.tipoLlamada || '')
    .trim()
    .toUpperCase()
  const conmutadorNoContesta = esConmutadorNoContesta(tipoServicio, tipoLlamadaConmutador)
  /** Solo tras «De acuerdo»: anónimo forzado y campos de agente limpios. */
  const forzarNoContesta = conmutadorNoContesta && noContestaConfirmado
  const conmutadorPideComentario =
    panelServicio !== 'conmutador' || tipoLlamadaConmutador === 'OTRO'

  const formRef = useRef<HTMLFormElement>(null)
  /** Contenedor con desplazamiento del formulario (el <form> ya no se desplaza). */
  const scrollCapturaRef = useRef<HTMLDivElement>(null)
  const ultimoAniBuscado = useRef('')
  const ultimoPrefillId = useRef('')
  const ultimaLlamadaRecuperadaId = useRef('')
  const estadoDefaultAplicado = useRef(false)
  /** Tras guardar, no rellenar el teléfono de la misma llamada/ANI. */
  const aniIgnoradoTrasGuardar = useRef('')
  const snapAntesNoContesta = useRef<SnapshotAntesNoContesta | null>(null)
  const [capturaEpoch, setCapturaEpoch] = useState(0)
  const tiempo = useTiempoCapturaCc()
  /** Llamada que ya disparó el reloj: la misma llamada no lo reinicia; otra distinta sí. */
  const claveLlamadaIniciada = useRef('')
  const avisoTiempoSonado = useRef(false)
  const excedido = tiempo.activo && capturaExcedida(tiempo.segundos)
  /** Solo llamada activa DMS/simulada fuerza canal; no bloquear captura de correo. */
  const canalBloqueadoPorAni = llamadaEnCurso && origenOmni === 'llamada'
  const esModoBuzones = origenOmni === 'buzones' || Boolean(emailThreadId)

  useEffect(() => {
    if (estadoDefaultAplicado.current) return
    if (!estadoCierreDefault) return
    estadoDefaultAplicado.current = true
    setEstado(estadoCierreDefault)
  }, [estadoCierreDefault])

  useEffect(() => {
    if (estado !== 'ABIERTA') {
      setOficinaResuelta(null)
      return
    }
    let cancelled = false
    setOficinaBusy(true)
    void resolverOficinaCc({
      listas: listasGeo || [],
      tramites: seccion?.tramites,
      tramitesCod: seccion?.tramitesCod,
      tipoServicio,
      solicitaInfo: seccion?.solicitaInfo,
    })
      .then((r) => {
        if (!cancelled) setOficinaResuelta(r)
      })
      .catch(() => {
        if (!cancelled) setOficinaResuelta(null)
      })
      .finally(() => {
        if (!cancelled) setOficinaBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [estado, tipoServicio, seccion?.tramites, seccion?.tramitesCod, seccion?.solicitaInfo, listasGeo])

  useEffect(() => {
    if (estado !== 'EN_PROCESO' && estado !== 'ABIERTA') return
    let cancelled = false
    void (async () => {
      try {
        const [unidades, cfg] = await Promise.all([fetchOrgUnidades(), loadSiacOperativo()])
        if (cancelled) return
        setDominioInst(cfg.allowedDomain || 'mtps.gob.sv')
        setOpcionesCorreoInst(
          recopilarCorreosInstitucionalesCc({
            unidades,
            correoCr: cfg.correoCr,
            correoAlcaldia: cfg.correoAlcaldia,
            correoOficinaResuelta: oficinaResuelta?.correoOficina,
            oficinaNombre: oficinaResuelta?.oficinaNombre,
            dominioPreferido: cfg.allowedDomain || 'mtps.gob.sv',
          })
        )
      } catch {
        if (!cancelled) setOpcionesCorreoInst([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [estado, oficinaResuelta?.correoOficina, oficinaResuelta?.oficinaNombre])

  function toggleCorreoTraslado(email: string) {
    const e = normalizarCorreoCc(email)
    if (!e) return
    setCorreosTrasladoSel((prev) =>
      prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e]
    )
  }

  function agregarCorreoTrasladoManual() {
    const e = normalizarCorreoCc(correoTrasladoManual)
    if (!correoValidoCc(e)) {
      setErr('Indique un correo válido')
      return
    }
    if (!esCorreoInstitucionalCc(e, dominioInst)) {
      setErr(`Use un correo institucional @${dominioInst}`)
      return
    }
    setErr(null)
    setCorreosTrasladoSel((prev) => (prev.includes(e) ? prev : [...prev, e]))
    setCorreoTrasladoManual('')
  }

  useEffect(() => {
    if (estado === 'DERIVADA_PRESENCIAL' && !citaEmail.trim() && correoUsuario.trim()) {
      setCitaEmail(correoUsuario.trim())
    }
  }, [estado, correoUsuario, citaEmail])

  function aplicarCiudadano(c: CiudadanoDoc | null) {
    setCiudadano(c)
    if (c) {
      setNombres(c.nombres)
      setApellidos(c.apellidos)
      setSexo(c.sexo || '')
      if (c.telefono) setTelefonoId(c.telefono)
      if (c.caracteristica === 'ANONIMO') setAnonimo(true)
    }
    onIdentificado?.(c)
  }

  async function aplicarCandidato(c: CandidatoTelCc, tel: string) {
    setBusy(true)
    setErr(null)
    try {
      const result = await hidratarCandidatoCc(c, agenteEmail, tel)
      aplicarCiudadano(result.ciudadano)
      setModalCandidatos(null)
      setMsg(
        `${result.creado ? 'Ficha cargada' : 'Encontrado'}: ${result.ciudadano.nombreCompleto} (${result.ciudadano.keyAtus})`
      )
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function buscarTelefono(raw: string, auto: boolean) {
    const tel = normalizarTelefonoCc(raw)
    if (tel.length < 7) {
      if (!auto) setErr('Teléfono inválido (mínimo 7 dígitos)')
      return
    }
    setErr(null)
    if (!auto) setMsg(null)
    setModalCandidatos(null)
    try {
      const multi = await buscarPorTelefonoCc(tel)
      if (multi.candidatos.length === 0) {
        aplicarCiudadano(null)
        setMsg(
          auto
            ? `Teléfono ${tel}: sin coincidencia en ATUS/SIAC. Registre o Anónimo = Sí.`
            : 'Sin coincidencia por TELEFONO_USUARIO / padrón. Registre datos o Anónimo = Sí.'
        )
        return
      }
      if (multi.candidatos.length === 1) {
        await aplicarCandidato(multi.candidatos[0], tel)
        return
      }
      aplicarCiudadano(null)
      setModalCandidatos(multi.candidatos)
      setMsg(`${multi.candidatos.length} fichas para ${tel}. Elija una.`)
    } catch (e) {
      if (!auto) {
        aplicarCiudadano(null)
        setErr(e instanceof Error ? e.message : String(e))
      }
    }
  }

  useEffect(() => {
    if (!canalBloqueadoPorAni) return
    setCanal('LLAMADA ENTRANTE')
    setSubcanal('')
    setSubcanalOtro('')
  }, [canalBloqueadoPorAni])

  useEffect(() => {
    if (origenOmni === 'buzones') {
      setCanal((prev) =>
        (CC_CANALES_BUZONES as readonly string[]).includes(prev) ? prev : 'CORREOS'
      )
      return
    }
    if (origenOmni === 'llamada' && !emailThreadId) {
      setCanal((prev) =>
        (CC_CANALES_LLAMADA as readonly string[]).includes(prev) ? prev : 'LLAMADA ENTRANTE'
      )
      if (!requiereSubcanalMedios(canal)) {
        setSubcanal('')
        setSubcanalOtro('')
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tab omni
  }, [origenOmni])

  // Inicio de captura (llamada): la llamada se cargó en el formulario.
  useEffect(() => {
    if (!llamadaEnCurso || origenOmni !== 'llamada') return
    const clave = claveLlamadaCaptura(callId, telefonoLlamada)
    if (!clave || clave === claveLlamadaIniciada.current) return
    if (firmaAniActual() === aniIgnoradoTrasGuardar.current) return
    claveLlamadaIniciada.current = clave
    tiempo.reiniciar()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia la llamada
  }, [llamadaEnCurso, origenOmni, callId, telefonoLlamada])

  // Aviso único (sonido suave) al pasar el objetivo de tiempo.
  useEffect(() => {
    if (!tiempo.activo) {
      avisoTiempoSonado.current = false
      return
    }
    if (excedido && !avisoTiempoSonado.current) {
      avisoTiempoSonado.current = true
      sonarAvisoTiempoCapturaCc()
    }
  }, [tiempo.activo, excedido])

  useEffect(() => {
    const raw = telefonoLlamada.trim()
    if (!raw) return
    if (firmaAniActual() === aniIgnoradoTrasGuardar.current) return
    const analisis = analizarTelefonoCc(raw)
    // Solo aplicar ANI completo (SV 8 / 503… / 50300+intl / internacional ≥8 dígitos)
    if (analisis.tipo === 'INVALIDO') return
    const tel = normalizarTelefonoCc(raw)
    // Siempre sincronizar desde el panel Llamada (antes `prev || tel` dejaba
    // pegado un parcial de 7 dígitos y nunca actualizaba el intl completo).
    setTelefonoId(tel)
    setModoId('telefono')
    if (!emailThreadId && origenOmni === 'llamada') {
      setCanal('LLAMADA ENTRANTE')
      setSubcanal('')
    }
    if (analisis.troncalIntl || analisis.tipo === 'INTERNACIONAL') {
      setMsg(
        analisis.troncalIntl
          ? 'Llamada internacional (troncal 50300). Identificando país…'
          : 'Llamada internacional. Identificando país…'
      )
    }
    if (ultimoAniBuscado.current === tel) return
    ultimoAniBuscado.current = tel
    void buscarTelefono(tel, true)
    void resolverLugarTelefono(raw)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ANI / callId
  }, [telefonoLlamada, callId])

  // Llamada recuperada desde «llamadas sin formulario»: se carga como si acabara de entrar.
  useEffect(() => {
    if (!llamadaRecuperada) {
      ultimaLlamadaRecuperadaId.current = ''
      return
    }
    if (ultimaLlamadaRecuperadaId.current === llamadaRecuperada.llamadaId) return
    // Captura a medias (reloj en marcha): no se pisa sin preguntar.
    if (
      tiempo.activo &&
      !window.confirm(
        'Hay una captura sin guardar en el formulario. Si continúa, se reemplazará por la llamada seleccionada. ¿Continuar?'
      )
    ) {
      onQuitarLlamadaRecuperada?.()
      return
    }
    ultimaLlamadaRecuperadaId.current = llamadaRecuperada.llamadaId
    resetCapturaTrasGuardar()
    setCanal('LLAMADA ENTRANTE')
    setSubcanal('')
    const raw = llamadaRecuperada.telefono.trim()
    const analisis = analizarTelefonoCc(raw)
    if (raw && analisis.tipo !== 'INVALIDO') {
      const tel = normalizarTelefonoCc(raw)
      setTelefonoId(tel)
      setModoId('telefono')
      ultimoAniBuscado.current = tel
      void buscarTelefono(tel, true)
      void resolverLugarTelefono(raw)
    }
    // Inicio de captura: la llamada se cargó en el formulario (mismo criterio que una llamada en vivo).
    tiempo.reiniciar()
    setMsg(
      `Llamada del ${fmtFechaHoraLlamadaCc(llamadaRecuperada.startedAt)} (${fmtDuracionLlamadaCc(
        llamadaRecuperada.duracionSeg
      )}) cargada: complete el formulario y finalice la gestión.`
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia la llamada recuperada
  }, [llamadaRecuperada])

  useEffect(() => {
    if (!prefillCorreo) return
    const id =
      prefillCorreo.emailThreadId ||
      `${prefillCorreo.emailRemitente || ''}|${prefillCorreo.asunto || ''}`
    if (!id || ultimoPrefillId.current === id) return
    ultimoPrefillId.current = id
    // Inicio de captura (correo): «Atender en formulario» cargó el correo.
    tiempo.reiniciar()

    setCanal('CORREOS')
    setSubcanal(buzonASubcanal(prefillCorreo.buzon, prefillCorreo.buzonBadge))
    setSubcanalOtro('')
    setEmailThreadId(prefillCorreo.emailThreadId || '')
    setCorreoUsuario(prefillCorreo.emailRemitente || '')
    if (prefillCorreo.fechaRecibido) setFechaMensaje(prefillCorreo.fechaRecibido.slice(0, 10))
    if (prefillCorreo.horaRecibido) setHoraMensaje(prefillCorreo.horaRecibido.slice(0, 5))
    setTipoServicio(
      prefillCorreo.buzonBadge === 'sugerencias' ? 'BUZON DE QUEJAS' : 'ASESORIA'
    )
    const cuerpo = [prefillCorreo.asunto, prefillCorreo.cuerpo]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 1500)
    if (cuerpo) {
      setCuerpoCorreoRemitente(cuerpo)
      setComentarioUsuario((prev) => prev.trim() || `Correo: ${cuerpo}`)
    }
    if (prefillCorreo.nombreRemitente?.trim()) {
      setAnonimo(false)
      const parts = prefillCorreo.nombreRemitente.trim().toUpperCase().split(/\s+/)
      if (parts.length === 1) setNombres(parts[0])
      else {
        setNombres(parts.slice(0, Math.ceil(parts.length / 2)).join(' '))
        setApellidos(parts.slice(Math.ceil(parts.length / 2)).join(' '))
      }
    }
    setMsg(`Correo en atención: ${(prefillCorreo.asunto || '').slice(0, 80)}`)
    onPrefillConsumido?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tiempo.reiniciar es estable (useCallback)
  }, [prefillCorreo, onPrefillConsumido])

  useEffect(() => {
    if (conmutadorNoContesta) return
    setNoContestaConfirmado(false)
    setModalNoContesta(false)
    snapAntesNoContesta.current = {
      tipoServicio,
      seccion,
      datosEmpresa,
      modoId,
      anonimo,
      tipoDoc,
      numero,
      nombres,
      apellidos,
      sexo,
      tipoContacto,
      distrito,
      geoVinculo,
      lugarIntl,
      paisCodigo,
      ubicacionIntl,
      ciudadano,
      comentarioUsuario,
      respuestaColaborador,
      correoUsuario,
      subcanal,
      subcanalOtro,
      correosTrasladoSel,
      citaFecha,
      citaHora,
      citaSedeId,
      citaEmail,
      citaNotas,
    }
  }, [
    conmutadorNoContesta,
    tipoServicio,
    seccion,
    datosEmpresa,
    modoId,
    anonimo,
    tipoDoc,
    numero,
    nombres,
    apellidos,
    sexo,
    tipoContacto,
    distrito,
    geoVinculo,
    lugarIntl,
    paisCodigo,
    ubicacionIntl,
    ciudadano,
    comentarioUsuario,
    respuestaColaborador,
    correoUsuario,
    subcanal,
    subcanalOtro,
    correosTrasladoSel,
    citaFecha,
    citaHora,
    citaSedeId,
    citaEmail,
    citaNotas,
  ])

  useEffect(() => {
    if (conmutadorNoContesta && !noContestaConfirmado) {
      setModalNoContesta(true)
    }
  }, [conmutadorNoContesta, noContestaConfirmado])

  function aplicarNoContestaDeAcuerdo() {
    setNoContestaConfirmado(true)
    setModalNoContesta(false)
    setAnonimo(true)
    setNombres('ANÓNIMO')
    setApellidos('CC')
    setSexo('')
    setTipoContacto('')
    setModoId('telefono')
    setTipoDoc('DUI-')
    setNumero('')
    setDistrito('')
    setGeoVinculo(null)
    setLugarIntl('')
    setPaisCodigo('')
    setUbicacionIntl('')
    setCiudadano(null)
    setModalCandidatos(null)
    setDatosEmpresa(null)
    setComentarioUsuario('')
    setRespuestaColaborador('')
    setCorreoUsuario('')
    setCorreosTrasladoSel([])
    setCorreoTrasladoManual('')
    setCitaFecha('')
    setCitaHora('')
    setCitaSedeId('')
    setCitaEmail('')
    setCitaNotas('')
    setOficinaResuelta(null)
    // Conservar teléfono (telefonoId / telefonoLlamada), canal, tipo servicio y tipo llamada.
    setTipoServicio('CONMUTADOR')
    setSeccion({
      tipo: 'CONMUTADOR',
      tipoLlamada: 'NO CONTESTA',
    })
    setUsoGem(ESTADO_USO_GEM_INICIAL)
    setAvisoGem(null)
    setCapturaEpoch((n) => n + 1)
    setMsg('No contesta: registro anónimo. Se conservó el teléfono.')
    setErr(null)
  }

  function cancelarNoContesta() {
    setModalNoContesta(false)
    setNoContestaConfirmado(false)
    const snap = snapAntesNoContesta.current
    if (snap) {
      setTipoServicio(snap.tipoServicio || CC_TIPOS_SERVICIO[0])
      setSeccion(
        snap.seccion
          ? { ...snap.seccion, tipo: snap.tipoServicio || snap.seccion.tipo }
          : { tipo: snap.tipoServicio || CC_TIPOS_SERVICIO[0] }
      )
      setDatosEmpresa(snap.datosEmpresa)
      setModoId(snap.modoId)
      setAnonimo(snap.anonimo)
      setTipoDoc(snap.tipoDoc)
      setNumero(snap.numero)
      setNombres(snap.nombres)
      setApellidos(snap.apellidos)
      setSexo(snap.sexo)
      setTipoContacto(snap.tipoContacto)
      setDistrito(snap.distrito)
      setGeoVinculo(snap.geoVinculo)
      setLugarIntl(snap.lugarIntl)
      setPaisCodigo(snap.paisCodigo)
      setUbicacionIntl(snap.ubicacionIntl)
      setCiudadano(snap.ciudadano)
      setComentarioUsuario(snap.comentarioUsuario)
      setRespuestaColaborador(snap.respuestaColaborador)
      setCorreoUsuario(snap.correoUsuario)
      setSubcanal(snap.subcanal)
      setSubcanalOtro(snap.subcanalOtro)
      setCorreosTrasladoSel(snap.correosTrasladoSel)
      setCitaFecha(snap.citaFecha)
      setCitaHora(snap.citaHora)
      setCitaSedeId(snap.citaSedeId)
      setCitaEmail(snap.citaEmail)
      setCitaNotas(snap.citaNotas)
    } else {
      const fallback = CC_TIPOS_SERVICIO[0]
      setTipoServicio(fallback)
      setSeccion({ tipo: fallback })
    }
    setCapturaEpoch((n) => n + 1)
    setMsg(null)
    setErr(null)
  }

  useEffect(() => {
    if (!anonimo) return
    setNombres('ANÓNIMO')
    setApellidos('CC')
  }, [anonimo])

  useEffect(() => {
    if (!requiereSubcanalMedios(canal)) {
      setSubcanal('')
      setSubcanalOtro('')
      return
    }
    // Al cambiar entre CORREOS ↔ REDES, limpiar valor incompatible.
    if (esCanalCorreos(canal)) {
      const ok = (CC_BUZONES_MEDIOS as readonly string[]).includes(subcanal)
      if (!ok) {
        setSubcanal('')
        setSubcanalOtro('')
      }
    } else if (esCanalRedes(canal)) {
      const ok = (CC_SUBCANALES_DIGITALES as readonly string[]).includes(
        subcanal as (typeof CC_SUBCANALES_DIGITALES)[number]
      )
      if (!ok) {
        setSubcanal('')
        setSubcanalOtro('')
      }
    }
  }, [canal, subcanal])

  async function resolverLugarTelefono(raw: string) {
    const a = analizarTelefonoCc(raw)
    if (a.tipo === 'LOCAL_SV' || a.tipo === 'LOCAL_503') {
      setLugarIntl('')
      setPaisCodigo('')
      setUbicacionIntl('')
      return
    }
    if (a.tipo !== 'INTERNACIONAL') return
    const look = await lookupPaisTelefonoCc(raw)
    const code = String(look.countryCode || '').trim().toUpperCase()
    const loc = String(look.location || '').trim()
    const paisEs = nombrePaisDesdeListas(listasGeo, code, look.country)
    setPaisCodigo(code)
    setUbicacionIntl(loc)
    setLugarIntl(paisEs)
    setDistrito(paisEs)
    setGeoVinculo(null)
  }

  async function onBuscar() {
    setErr(null)
    setMsg(null)
    if (modoId === 'telefono') {
      const raw =
        telefonoId ||
        (firmaAniActual() === aniIgnoradoTrasGuardar.current ? '' : telefonoLlamada)
      await buscarTelefono(raw, false)
      void resolverLugarTelefono(raw)
      return
    }
    try {
      const result = await resolverCiudadanoCc({
        modo: 'documento',
        tipoDoc,
        numero,
        telefono: telefonoLlamada || telefonoId,
        altaSiFalta: false,
        agenteEmail,
      })
      aplicarCiudadano(result.ciudadano)
      setMsg(`Encontrado: ${result.ciudadano.nombreCompleto} (${result.ciudadano.keyAtus})`)
    } catch (e) {
      aplicarCiudadano(null)
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  function firmaAniActual(): string {
    const tel = normalizarTelefonoCc(telefonoLlamada) || telefonoLlamada.trim()
    return `${(callId || '').trim()}|${tel}`
  }

  function irInicioFormulario() {
    const el = formRef.current
    if (!el) return
    const subir = () => {
      scrollCapturaRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      el.scrollTo({ top: 0, behavior: 'smooth' })
      el.scrollIntoView({ block: 'start', behavior: 'smooth' })
      let nodo: HTMLElement | null = el.parentElement
      while (nodo && nodo !== document.body && nodo !== document.documentElement) {
        const stil = window.getComputedStyle(nodo)
        const overflowY = stil.overflowY
        if (
          (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
          nodo.scrollHeight > nodo.clientHeight + 1
        ) {
          nodo.scrollTo({ top: 0, behavior: 'smooth' })
        }
        nodo = nodo.parentElement
      }
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } catch {
        /* ignore */
      }
    }
    // Tras reset de estado el layout cambia; reintentar en el siguiente frame.
    requestAnimationFrame(() => {
      subir()
      requestAnimationFrame(subir)
    })
  }

  async function revisarEnGem() {
    // Se abre la pestaña dentro del clic (evita el bloqueo de ventanas emergentes).
    try {
      window.open(gemCalidadUrl, '_blank', 'noopener,noreferrer')
    } catch {
      /* sin ventana: igual se copia */
    }
    const tramites = seccion?.tramites || []
    const motivos = [...(seccion?.motivos || []), ...(seccion?.motivosJustifican || [])]
    const texto = construirTextoGemCalidadCc({
      comentarioUsuario,
      comentarioAgente: respuestaColaborador,
      tipoServicio,
      tramites,
      motivos,
    })
    setUsoGem((prev) => registrarAperturaGemCc(prev, { comentarioUsuario, comentarioAgente: respuestaColaborador }))
    const ok = await copiarTextoPortapapelesCc(texto)
    setAvisoGem(
      ok
        ? 'Texto copiado. Pega con Ctrl+V en Gemini.'
        : 'No se pudo copiar automáticamente. Copia los comentarios y pégalos en Gemini.'
    )
  }

  function resetCapturaTrasGuardar() {
    setUsoGem(ESTADO_USO_GEM_INICIAL)
    setAvisoGem(null)
    const firma = firmaAniActual()
    if (telefonoLlamada.trim()) aniIgnoradoTrasGuardar.current = firma
    ultimoAniBuscado.current = normalizarTelefonoCc(telefonoLlamada) || ultimoAniBuscado.current

    setModoId('telefono')
    setAnonimo(false)
    setTipoDoc('DUI-')
    setNumero('')
    setTelefonoId('')
    setNombres('')
    setApellidos('')
    setSexo('')
    setTipoContacto('')
    setDistrito('')
    setCiudadano(null)
    setModalCandidatos(null)
    setCanal(origenOmni === 'buzones' ? CC_CANALES_BUZONES[0] : CC_CANALES_LLAMADA[0])
    setSubcanal('')
    setSubcanalOtro('')
    setTipoServicio(CC_TIPOS_SERVICIO[0])
    setSeccion(null)
    setDatosEmpresa(null)
    setComentarioUsuario('')
    setRespuestaColaborador('')
    setEstado(estadoCierreDefault || 'CERRADA')
    setOficinaResuelta(null)
    setNotificarOficina(true)
    setCorreosTrasladoSel([])
    setCorreoTrasladoManual('')
    setCuerpoCorreoRemitente('')
    setCitaFecha('')
    setCitaHora('')
    setCitaSedeId('')
    setCitaEmail('')
    setCitaNotas('')
    setEmailThreadId('')
    setCorreoUsuario('')
    setFechaMensaje('')
    setHoraMensaje('')
    setGeoVinculo(null)
    setLugarIntl('')
    setPaisCodigo('')
    setUbicacionIntl('')
    setErr(null)
    setModalNoContesta(false)
    setNoContestaConfirmado(false)
    snapAntesNoContesta.current = null
    setCapturaEpoch((n) => n + 1)
    // La siguiente gestión empieza con el reloj en cero (se activa con llamada, correo o primer campo).
    tiempo.detener()
    irInicioFormulario()
  }

  function subcanalEfectivo(): string {
    if (!requiereSubcanalMedios(canal)) return ''
    if (esCanalRedes(canal) && subcanal === 'OTRAS') {
      return subcanalOtro.trim().toUpperCase() || 'OTRAS'
    }
    return subcanal.trim()
  }

  /**
   * Identidad para la gestión:
   * - Inspección + DUI (no anónimo) → alta documental solo en padrón SIAC (Firestore), no Sheet ATUS.
   * - Buzones/CORREOS sin teléfono → KEY MAIL- al finalizar.
   * - Resto → TEL- / anónimo en SIAC al finalizar (sin botón Registrar aparte).
   */
  async function asegurarIdentidadParaGestion(): Promise<CiudadanoDoc> {
    const panel = panelParaTipoServicio(tipoServicio)
    const denunciaAnon = seccion?.denunciaAnonima === true
    const du = seccion?.datosUsuario
    const duiInsp = (du?.dui || numero || '').trim()
    const esInspConDui =
      panel === 'inspeccion' &&
      !anonimo &&
      !denunciaAnon &&
      Boolean(duiInsp) &&
      (modoId === 'documento' || Boolean(du?.dui))

    if (ciudadano?.keyAtus && !esInspConDui) {
      return ciudadano
    }

    if (esInspConDui) {
      const result = await resolverCiudadanoCc({
        modo: 'documento',
        tipoDoc: tipoDoc || 'DUI-',
        numero: duiInsp,
        telefono: telefonoId || telefonoLlamada || du?.celular,
        nombres: (du?.nombre || `${nombres} ${apellidos}`).trim() || nombres,
        apellidos: apellidos || 'CC',
        sexo: sexo as SexoCiudadano,
        correo: correoUsuario || du?.correo,
        altaSiFalta: true,
        agenteEmail,
      })
      aplicarCiudadano(result.ciudadano)
      return result.ciudadano
    }

    if (ciudadano?.keyAtus) return ciudadano

    const telRaw = telefonoId || telefonoLlamada
    const keyTel = construirKeyTel(telRaw)
    const canalAceptaCorreo = esModoBuzones || esCanalCorreos(canal)
    const keyMail = canalAceptaCorreo ? construirKeyMail(correoUsuario) : null

    if (!keyTel && keyMail) {
      const result = await resolverCiudadanoCc({
        modo: 'correo',
        correo: correoUsuario,
        telefono: telRaw || undefined,
        nombres: anonimo ? 'ANÓNIMO' : nombres.trim() || 'CONTACTO',
        apellidos: anonimo ? 'CC' : apellidos.trim() || 'CORREO',
        sexo: sexo as SexoCiudadano,
        altaSiFalta: true,
        agenteEmail,
      })
      aplicarCiudadano(result.ciudadano)
      return result.ciudadano
    }

    const result = await resolverCiudadanoCc({
      modo: anonimo ? 'anonimo' : 'telefono',
      telefono: telRaw,
      nombres: anonimo ? 'ANÓNIMO' : nombres.trim() || 'CONTACTO',
      apellidos: anonimo ? 'CC' : apellidos.trim() || 'TELEFONICO',
      sexo: sexo as SexoCiudadano,
      correo: correoUsuario || undefined,
      altaSiFalta: true,
      agenteEmail,
    })
    aplicarCiudadano(result.ciudadano)
    return result.ciudadano
  }

  function validarSeccion(): string | null {
    const panel = panelParaTipoServicio(tipoServicio)
    const noContesta =
      esConmutadorNoContesta(tipoServicio, seccion?.tipoLlamada) && noContestaConfirmado
    if (esConmutadorNoContesta(tipoServicio, seccion?.tipoLlamada) && !noContestaConfirmado) {
      return 'Confirme o cancele la opción NO CONTESTA'
    }
    const motivosInsp = partirMotivosInspeccion(
      seccion?.motivos || [],
      seccion?.motivosCod || []
    )
    const requiereMotivosInsp =
      panel === 'inspeccion' ||
      esAsesoriaInspeccion(tipoServicio, seccion?.tramitesCod, seccion?.tramites)

    if (!tipoServicio.trim()) {
      return 'Seleccione el tipo de servicio'
    }

    if (!noContesta && !tipoContacto.trim()) {
      return 'Seleccione el tipo de contacto'
    }

    if (!noContesta && panelRequiereTramitesMotivos(tipoServicio)) {
      if (!(seccion?.tramites || []).some((t) => String(t || '').trim())) {
        return 'Seleccione al menos un trámite'
      }
      if (requiereMotivosInsp) {
        if (!motivosInsp.tipo.motivos.length) {
          return panel === 'inspeccion'
            ? 'Inspección: seleccione el tipo de solicitud (Denuncia anónima / Inspección especial)'
            : 'Asesoría (inspección): seleccione el tipo de solicitud'
        }
        if (!motivosInsp.justifican.motivos.length) {
          return panel === 'inspeccion'
            ? 'Inspección: indique al menos un motivo que justifique la solicitud'
            : 'Asesoría (inspección): indique al menos un motivo que justifique la solicitud'
        }
      } else if (!(seccion?.motivos || []).some((m) => String(m || '').trim())) {
        return 'Seleccione al menos un motivo'
      }
    }

    if (panel === 'inspeccion') {
      const empErr = validarEmpresaInspeccionCc(datosEmpresa, {
        denunciaAnonima: Boolean(seccion?.denunciaAnonima),
        datosUsuario: seccion?.datosUsuario,
      })
      if (empErr) return empErr
    }
    if (!noContesta) {
      const quejaErr = validarQuejaCaptura({
        tipoServicio,
        sede: seccion?.quejas?.sede,
        direccion: seccion?.quejas?.direccion,
        motivos: seccion?.motivos,
        comentarioUsuario,
        respuestaColaborador,
      })
      if (quejaErr) return quejaErr
    }
    if (panel === 'conmutador') {
      const tipo = (seccion?.tipoLlamada || '').toUpperCase()
      if (!tipo) {
        return 'Conmutador: seleccione el tipo de llamada'
      }
      if (tipo === 'TRANSFERENCIA INTERNA' && !String(seccion?.extensionDestino || '').trim()) {
        return 'Conmutador: indique la extensión destino de la transferencia'
      }
    }
    if (requiereSubcanalMedios(canal) && !subcanal.trim()) {
      return esCanalCorreos(canal)
        ? 'Seleccione el buzón (subcanal)'
        : 'Seleccione el subcanal (red social)'
    }
    if (esCanalRedes(canal) && subcanal === 'OTRAS' && !subcanalOtro.trim()) {
      return 'Indique el subcanal en «Otras»'
    }
    return null
  }

  function onDenuncianteIdentificado(du: DatosDenuncianteCc) {
    setAnonimo(false)
    const full = (du.nombre || '').trim().toUpperCase()
    if (full) {
      const parts = full.split(/\s+/)
      if (parts.length === 1) {
        setNombres(parts[0])
        setApellidos('')
      } else {
        const mid = Math.ceil(parts.length / 2)
        setNombres(parts.slice(0, mid).join(' '))
        setApellidos(parts.slice(mid).join(' '))
      }
    }
    if (du.dui?.trim()) {
      setModoId('documento')
      setTipoDoc('DUI-')
      setNumero(du.dui.trim())
    }
    if (du.celular?.trim()) setTelefonoId(du.celular.trim())
    if (du.correo?.trim()) setCorreoUsuario(du.correo.trim())
    if (du.distritoResidencia?.trim() && !distrito.trim()) {
      setDistrito(du.distritoResidencia.trim())
    }
    setMsg('Datos del denunciante aplicados a la captura')
  }

  const prefillDenunciante: DatosDenuncianteCc = {
    nombre: anonimo
      ? ''
      : [nombres, apellidos].filter(Boolean).join(' ').trim() || undefined,
    dui: numero || undefined,
    celular: telefonoId || telefonoLlamada || undefined,
    correo: correoUsuario || undefined,
  }

  async function onFinalizar(e: React.FormEvent) {
    e.preventDefault()
    // Fin de captura: el clic en «Finalizar», antes de cualquier espera de red.
    const tiempoCaptura = calcularTiempoCaptura(tiempo.inicioActualMs(), Date.now())
    setErr(null)
    setMsg(null)

    if (bloqueadoPausa && esPausaBloqueanteCc(bloqueadoPausa)) {
      setErr(
        `Formulario bloqueado: ${bloqueadoPausa.label} en curso desde ${fmtHoraSv(
          bloqueadoPausa.startedAt
        )}. Finaliza la pausa para registrar gestiones.`
      )
      return
    }

    if (!agenteEmail.trim()) {
      setErr('Sesión de agente no disponible. Vuelva a iniciar sesión.')
      return
    }
    if (!distrito.trim() && !forzarNoContesta) {
      setErr(
        esTelefonoLocalSv(telefonoId || telefonoLlamada)
          ? 'Indique el distrito de donde llama'
          : 'Indique el lugar / país de contacto'
      )
      return
    }
    if (!forzarNoContesta && sexo !== 'H' && sexo !== 'M') {
      setErr('Indique el sexo del contacto')
      return
    }
    if (!conmutadorPideComentario) {
      /* CONMUTADOR (no OTRO): sin comentario obligatorio */
    } else if (!comentarioUsuario.trim() || !respuestaColaborador.trim()) {
      setErr('Complete comentario del usuario y comentario del agente')
      return
    }
    const correosTraslado = normalizarListaCorreosCc(correosTrasladoSel)
    if (estado === 'EN_PROCESO' && !correosTraslado.length) {
      setErr(
        'En proceso: seleccione o digite al menos un correo institucional de traslado'
      )
      return
    }
    if (
      !identificadoCapturaCc({
        anonimo,
        tieneFicha: Boolean(ciudadano),
        telefono: telefonoId || telefonoLlamada,
        numeroDoc: numero,
        correo: correoUsuario,
        canalAceptaCorreo: esModoBuzones || esCanalCorreos(canal),
      })
    ) {
      setErr(
        esModoBuzones || esCanalCorreos(canal)
          ? 'Identifique al ciudadano (correo, teléfono o documento) o marque Anónimo'
          : 'Identifique al ciudadano (teléfono o documento) o marque Anónimo'
      )
      return
    }
    const secErr = validarSeccion()
    if (secErr) {
      setErr(secErr)
      return
    }
    if (estado === 'DERIVADA_PRESENCIAL') {
      if (!citaFecha || !citaHora || !citaSedeId) {
        setErr('Indique fecha, hora y sede de la cita presencial')
        return
      }
      if (!emailValido(citaEmail)) {
        setErr('Indique un correo válido para el seguimiento de la cita')
        return
      }
      try {
        const at = citaProgramadaAtIso(citaFecha, citaHora)
        if (new Date(at).getTime() <= Date.now()) {
          setErr('La fecha y hora de la cita deben ser futuras')
          return
        }
      } catch {
        setErr('Fecha u hora de cita inválida')
        return
      }
    }

    setBusy(true)
    setMsg('Registrando gestión…')
    try {
      const civ = await asegurarIdentidadParaGestion()
      setMsg('Guardando en el sistema…')
      const seccionFinal: SeccionServicioCc = {
        ...(seccion || { tipo: tipoServicio }),
        tipo: tipoServicio,
      }
      if (panelParaTipoServicio(tipoServicio) === 'sinPanel' && !seccionFinal.detalle) {
        seccionFinal.detalle = 'Sección sin campos adicionales'
      }

      const serviciosResumen = [
        seccionFinal.tramites?.length ? seccionFinal.tramites.join('; ') : '',
        seccionFinal.motivos?.length ? `Motivos: ${seccionFinal.motivos.join('; ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || undefined

      const sub = subcanalEfectivo()
      const telAnalisis = analizarTelefonoCc(telefonoId || telefonoLlamada)

      let oficinaCod: string | undefined
      let oficinaNombre: string | undefined
      let unidadId: string | undefined
      let notificar = false
      if (estado === 'ABIERTA') {
        const ofi =
          oficinaResuelta ||
          (await resolverOficinaCc({
            listas: listasGeo || [],
            tramites: seccionFinal.tramites,
            tramitesCod: seccionFinal.tramitesCod,
            tipoServicio,
            solicitaInfo: seccionFinal.solicitaInfo,
          }))
        oficinaCod = ofi?.oficinaCod
        oficinaNombre = ofi?.oficinaNombre
        unidadId = ofi?.unidadId || undefined
        notificar = notificarOficina && Boolean(ofi?.correoOficina)
      }

      let citaPayload: {
        citaProgramadaAt?: string
        citaSedeId?: string
        citaSedeNombre?: string
        citaEmailSeguimiento?: string
        citaToken?: string
        citaUrlSeguimiento?: string
        citaEstado?: 'PROGRAMADA'
        citaNotas?: string
        token?: string
      } = {}
      if (estado === 'DERIVADA_PRESENCIAL') {
        const token = generarCitaToken()
        const programadaAt = citaProgramadaAtIso(citaFecha, citaHora)
        const sedeNombre =
          sedes.find((s) => s.sedeId === citaSedeId)?.nombre || citaSedeId
        citaPayload = {
          citaProgramadaAt: programadaAt,
          citaSedeId,
          citaSedeNombre: sedeNombre,
          citaEmailSeguimiento: citaEmail.trim().toLowerCase(),
          citaToken: token,
          citaEstado: 'PROGRAMADA',
          citaNotas: citaNotas.trim() || undefined,
          token,
        }
      }

      const textoConmutador =
        seccionFinal.tipoLlamada?.trim() ||
        'CONMUTADOR'
      const comentarioUsuarioFinal = conmutadorPideComentario
        ? comentarioUsuario
        : `Conmutador · ${textoConmutador}`
      const respuestaColaboradorFinal = conmutadorPideComentario
        ? respuestaColaborador
        : `Conmutador · ${textoConmutador}`

      // Patrono no registrado: ROWID único y nombre (razón social o dueño) listos para guardar.
      const empresaFinal = normalizarEmpresaParaGuardarCc(datosEmpresa)

      const docG = await registrarGestionCc({
        keyAtus: civ.keyAtus,
        canal,
        subcanal: sub || undefined,
        tipoServicio,
        servicios: serviciosResumen,
        comentarioUsuario: comentarioUsuarioFinal,
        respuestaColaborador: respuestaColaboradorFinal,
        telefonoLlamada: telefonoLlamada || telefonoId || undefined,
        callId: callId || llamadaRecuperada?.callId || undefined,
        llamadaDiaId: llamadaRecuperada?.llamadaId || getLlamadaDiaId?.() || undefined,
        emailThreadId: emailThreadId || undefined,
        ...(tiempoCaptura ?? {}),
        estado,
        prioridad: estado === 'DERIVADA_PRESENCIAL' ? 'URGENTE' : 'NORMAL',
        sexo: sexo === 'H' || sexo === 'M' ? sexo : undefined,
        agenteEmail,
        agenteNombre: nombreRankingColaborador({
          nombres: auth.profile?.nombres,
          apellidos: auth.profile?.apellidos,
          email: agenteEmail,
        }),
        sedeId: citaPayload.citaSedeId,
        oficinaCod,
        oficinaNombre,
        unidadId,
        notificarOficina: notificar,
        correosTraslado: estado === 'EN_PROCESO' ? correosTraslado : undefined,
        correoRemitenteNotify: correoUsuario.trim().toLowerCase() || undefined,
        citaProgramadaAt: citaPayload.citaProgramadaAt,
        citaSedeId: citaPayload.citaSedeId,
        citaSedeNombre: citaPayload.citaSedeNombre,
        citaEmailSeguimiento: citaPayload.citaEmailSeguimiento,
        citaToken: citaPayload.citaToken,
        citaEstado: citaPayload.citaEstado,
        citaNotas: citaPayload.citaNotas,
        ...trazabilidadGemAlGuardarCc(usoGem, {
          comentarioUsuario: comentarioUsuarioFinal,
          comentarioAgente: respuestaColaboradorFinal,
        }),
        cierreMotivo: estado === 'CERRADA' ? 'CERRADO_AGENTE' : undefined,
        datosEmpresa: empresaFinal,
        datosExtra: {
          seccionServicio: seccionFinal,
          anonimo,
          ...(sexo === 'H' || sexo === 'M' ? { sexo } : {}),
          tipoContacto: tipoContacto || undefined,
          contactoNombres: anonimo ? 'ANÓNIMO' : nombres.trim() || undefined,
          contactoApellidos: anonimo ? '' : apellidos.trim() || undefined,
          contactoNombre: anonimo
            ? 'ANÓNIMO'
            : [nombres, apellidos].filter(Boolean).join(' ').trim() || undefined,
          lugarContacto: geoVinculo?.distrito || distrito,
          distrito: geoVinculo?.distrito || distrito,
          ...(geoVinculo?.municipio ? { municipio: geoVinculo.municipio } : {}),
          ...(geoVinculo?.departamento
            ? { departamento: geoVinculo.departamento }
            : {}),
          ...(geoVinculo?.regionIso ? { regionIso: geoVinculo.regionIso } : {}),
          ...(geoVinculo?.geoId ? { geoId: geoVinculo.geoId } : {}),
          ...(lugarIntl ? { lugarInternacional: lugarIntl } : {}),
          ...(paisCodigo ? { paisCodigo } : {}),
          ...(ubicacionIntl ? { ubicacionInternacional: ubicacionIntl } : {}),
          telefonoTipo: telAnalisis.tipo,
          ...(telAnalisis.troncalIntl ? { troncalIntl: true } : {}),
          correoUsuario: correoUsuario || undefined,
          cuerpoCorreoRemitente: cuerpoCorreoRemitente || undefined,
          origenCaptura: esModoBuzones ? 'SIAC_BUZONES' : 'SIAC_ESCRITORIO',
          fechaMensaje: fechaMensaje || undefined,
          horaMensaje: horaMensaje || undefined,
          denunciaAnonima: seccionFinal.denunciaAnonima === true,
          tramitesCod: seccionFinal.tramitesCod,
          motivos: seccionFinal.motivos,
          motivosCod: seccionFinal.motivosCod,
          motivosJustifican: seccionFinal.motivosJustifican,
          motivosJustificanCod: seccionFinal.motivosJustificanCod,
        },
      })

      // Crea o actualiza (por ROWID) el patrono no registrado; no bloquea la solicitud.
      void guardarPatronoNoRegistradoCc(empresaFinal, agenteEmail)

      let notifyNote = ''
      if (estado === 'DERIVADA_PRESENCIAL' && citaPayload.token && citaPayload.citaProgramadaAt) {
        setMsg('Gestión guardada · preparando seguimiento…')
        const url = urlSeguimientoCita(docG.gestionId, citaPayload.token)
        try {
          await actualizarCitaUrlSeguimientoCc(docG.gestionId, url)
        } catch {
          /* no bloquear */
        }
        try {
          await escribirCitaSeguimientoPublico({
            token: citaPayload.token,
            gestionId: docG.gestionId,
            citaProgramadaAt: citaPayload.citaProgramadaAt,
            sedeId: citaPayload.citaSedeId || '',
            sedeNombre: citaPayload.citaSedeNombre || '',
            tipoServicio,
            estadoCita: 'PROGRAMADA',
          })
        } catch {
          notifyNote = ' · Enlace público pendiente (permisos)'
        }
        setMsg('Gestión guardada · enviando correo…')
        const mail = await notificarGestionCcGas(docG.gestionId, 'cita')
        notifyNote =
          (notifyNote || '') +
          (mail.success
            ? ' · Correo de cita enviado'
            : ' · Gestión guardada (correo de cita pendiente)')
      } else if (estado === 'ABIERTA') {
        if (notificar) {
          setMsg('Gestión guardada · notificando oficina…')
          const mail = await notificarGestionCcGas(docG.gestionId, 'oficina')
          notifyNote = mail.success
            ? ' · Oficina notificada'
            : ' · Gestión guardada (aviso a oficina pendiente)'
        }
        if (correoUsuario.trim() && correoValidoCc(correoUsuario)) {
          setMsg('Gestión guardada · avisando al remitente…')
          const mailR = await notificarGestionCcGas(docG.gestionId, 'trasladoRemitente')
          notifyNote =
            (notifyNote || '') +
            (mailR.success
              ? ' · Remitente avisado'
              : ' · Aviso al remitente pendiente')
        }
      } else if (estado === 'EN_PROCESO') {
        setMsg('Gestión guardada · trasladando al área…')
        const mailA = await notificarGestionCcGas(docG.gestionId, 'trasladoArea')
        notifyNote = mailA.success
          ? ' · Área notificada'
          : ' · Traslado al área pendiente'
        if (correoUsuario.trim() && correoValidoCc(correoUsuario)) {
          const mailR = await notificarGestionCcGas(docG.gestionId, 'trasladoRemitente')
          notifyNote =
            (notifyNote || '') +
            (mailR.success
              ? ' · Remitente avisado'
              : ' · Aviso al remitente pendiente')
        }
      }

      // Cierre Gmail (buzones): si CERRADA, envía el comentario del agente al remitente.
      // La copia queda en Enviados y en el hilo de asesorialaboral@.
      if (esModoBuzones && emailThreadId) {
        const cierreDec = decidirCierreBuzon(estado, {
          forzarLeido: estado === 'CERRADA' || estado === 'DERIVADA_PRESENCIAL',
        })
        try {
          setMsg(
            cierreDec.responderRemitente
              ? 'Enviando respuesta al remitente…'
              : 'Cerrando correo (Gmail)…'
          )
          const cierre = await cerrarCorreoBuzonesCc({
            agenteEmail,
            gestionId: docG.gestionId,
            threadId: emailThreadId,
            responder: cierreDec.responderRemitente,
            marcarLeido: cierreDec.marcarLeido,
            respuesta: cierreDec.responderRemitente ? respuestaColaboradorFinal : undefined,
            para: correoUsuario.trim().toLowerCase(),
          })
          if (cierre.success && cierre.replied) {
            const destino = cierre.to || correoUsuario.trim().toLowerCase()
            const desde = cierre.from || 'asesorialaboral@mtps.gob.sv'
            const copia = cierre.cc ? `, copia a ${cierre.cc}` : ''
            notifyNote =
              (notifyNote || '') +
              ` · Correo enviado a ${destino} desde ${desde}${copia} (queda en Enviados y en el buzón)`
          } else if (cierre.success && cierre.markedRead) {
            notifyNote = (notifyNote || '') + ' · Hilo marcado leído'
          } else {
            notifyNote =
              (notifyNote || '') +
              ` · NO se envió el correo${cierre.message ? `: ${cierre.message}` : ''}`
          }
        } catch (err) {
          const detalle = err instanceof Error ? err.message : ''
          notifyNote =
            (notifyNote || '') +
            ` · NO se envió el correo${detalle ? `: ${detalle}` : ''}`
        }
      }

      setMsg(`Gestión registrada · ${docG.gestionId} · caso ${docG.casoId}${notifyNote}`)
      resetCapturaTrasGuardar()
      onRegistrada?.(docG.gestionId, docG.casoId, civ.keyAtus)
      irInicioFormulario()
    } catch (e) {
      setMsg(null)
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const telMostrado =
    telefonoId ||
    (firmaAniActual() === aniIgnoradoTrasGuardar.current ? '' : telefonoLlamada)
  const mostrarSubcanal = requiereSubcanalMedios(canal)
  const canalesOpciones = esModoBuzones ? CC_CANALES_BUZONES : CC_CANALES_LLAMADA
  const telEsLocal = esTelefonoLocalSv(telMostrado)

  const estaBloqueadoPorPausa = Boolean(
    bloqueadoPausa && esPausaBloqueanteCc(bloqueadoPausa)
  )

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(ev) => void onFinalizar(ev)}
      onChangeCapture={tiempo.iniciarSiNoIniciada}
      className="relative flex h-full flex-col overflow-hidden border border-mtps-line bg-white"
    >
      {/* Área desplazable: el contenido se desplaza aquí, y el pie (reloj flotante +
          «Finalizar gestión») queda fuera, así el reloj nunca tapa campos ni el botón. */}
      <div ref={scrollCapturaRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      {modalCandidatos ? (
        <ModalCandidatosTelCc
          telefono={normalizarTelefonoCc(telMostrado)}
          candidatos={modalCandidatos}
          onElegir={(c) => void aplicarCandidato(c, normalizarTelefonoCc(telMostrado))}
          onCerrar={() => setModalCandidatos(null)}
        />
      ) : null}
      {modalNoContesta ? (
        <ModalNoContestaCc
          onDeAcuerdo={aplicarNoContestaDeAcuerdo}
          onCancelar={cancelarNoContesta}
        />
      ) : null}

      {llamadaRecuperada ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs text-sky-950"
        >
          <div>
            <p className="font-bold uppercase tracking-wide">Registrando una llamada anterior</p>
            <p className="mt-0.5 text-[11px] opacity-90">
              {llamadaRecuperada.telefono || 'Sin teléfono'} ·{' '}
              {fmtFechaHoraLlamadaCc(llamadaRecuperada.startedAt)} ·{' '}
              {fmtDuracionLlamadaCc(llamadaRecuperada.duracionSeg)}
              {llamadaRecuperada.callId ? ` · id ${llamadaRecuperada.callId}` : ''}
            </p>
            <p className="mt-0.5 text-[11px] opacity-80">
              Al finalizar la gestión, esta llamada deja de contar como «sin formulario».
            </p>
          </div>
          {onQuitarLlamadaRecuperada ? (
            <button
              type="button"
              onClick={onQuitarLlamadaRecuperada}
              className="rounded-md border border-sky-400 bg-white px-3 py-1.5 text-xs font-semibold text-sky-950 hover:bg-sky-100"
            >
              Quitar vínculo
            </button>
          ) : null}
        </div>
      ) : null}

      {estaBloqueadoPorPausa && bloqueadoPausa ? (
        <div
          role="alert"
          className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 shadow-sm"
        >
          <div>
            <p className="font-bold uppercase tracking-wide">
              Formulario bloqueado · {bloqueadoPausa.label} ({bloqueadoPausa.estadoAgenteActivo})
            </p>
            <p className="mt-0.5 text-[11px] opacity-90">
              Inicio: {fmtHoraSv(bloqueadoPausa.startedAt)}
              {bloqueadoPausa.limiteMin != null
                ? ` · Límite: ${bloqueadoPausa.limiteMin} min`
                : ''}
              {bloqueadoPausa.detalle ? ` · ${bloqueadoPausa.detalle}` : ''}
            </p>
          </div>
          {onFinalizarPausa ? (
            <button
              type="button"
              onClick={onFinalizarPausa}
              className="rounded-md bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid"
            >
              Finalizar pausa y desbloquear
            </button>
          ) : null}
        </div>
      ) : null}

      <fieldset disabled={estaBloqueadoPorPausa} className="contents">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
          Formulario de captura de datos
        </p>
        <span
          role="timer"
          aria-label="Tiempo de captura de la gestión"
          title={`Tiempo de captura de esta gestión. El objetivo es de ${CC_TIEMPO_OBJETIVO_CAPTURA_MIN} minutos por gestión; si lo pasa, verá un aviso, pero puede seguir escribiendo. Empieza al cargarse la llamada o el correo, o al escribir el primer campo.`}
          className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums ${
            !tiempo.activo
              ? 'border-slate-200 bg-slate-50 text-slate-400'
              : excedido
                ? 'border-red-300 bg-red-50 font-bold text-red-700'
                : 'border-slate-300 bg-white text-slate-700'
          }`}
        >
          ⏱ {formatearMmSs(tiempo.activo ? tiempo.segundos : 0)}
        </span>
      </div>

      {!tiempo.activo ? (
        <p className="-mt-2 text-[11px] text-slate-500">
          Objetivo: {CC_TIEMPO_OBJETIVO_CAPTURA_MIN} min por gestión. El reloj arranca al cargarse la
          llamada o el correo, o al escribir el primer campo.
        </p>
      ) : null}

      {excedido ? (
        <div
          role="alert"
          aria-live="polite"
          className={`rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-950 shadow-sm ${
            tiempo.segundos < CC_TIEMPO_OBJETIVO_CAPTURA_SEG + 6
              ? 'motion-safe:animate-pulse'
              : ''
          }`}
        >
          <span className="font-bold">Esta gestión superó los {CC_TIEMPO_OBJETIVO_CAPTURA_MIN} minutos.</span>{' '}
          Lleva {formatearMmSs(tiempo.segundos)}. Puede seguir capturando; procure cerrarla pronto.
        </div>
      ) : null}

      {emailThreadId ? (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-950">
          Atendiendo correo · thread{' '}
          <code className="font-mono">{emailThreadId.slice(0, 24)}…</code>
          {correoUsuario ? (
            <>
              {' '}
              · <span className="font-medium">{correoUsuario}</span>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2 rounded-lg border border-mtps-line bg-mtps-mist/20 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy/80">
          Datos generales
        </p>
        <p className="text-[11px] leading-snug text-slate-600">
          {esModoBuzones
            ? 'Elija canal Correos o Redes sociales y el subcanal que corresponda.'
            : 'Ingrese el teléfono del contacto (nacional o del extranjero). Use Buscar para ver si ya está registrado. Si es una inspección con DUI, la ficha se crea al finalizar.'}
        </p>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">
              Sexo contacto{forzarNoContesta ? '' : ' *'}
            </span>
            <select id="formulariocapturacc-sexo" name="formulariocapturacc-sexo"
              className={field}
              value={sexo}
              onChange={(e) => setSexo(e.target.value as SexoCiudadano | '')}
              required={!forzarNoContesta}
              aria-required={!forzarNoContesta}
              disabled={forzarNoContesta}
            >
              <option value="">— Seleccione —</option>
              <option value="H">Hombre</option>
              <option value="M">Mujer</option>
            </select>
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm font-medium">
            <input id="formulariocapturacc-forzarnocontesta" name="formulariocapturacc-forzarnocontesta"
              type="checkbox"
              checked={anonimo || forzarNoContesta}
              disabled={forzarNoContesta}
              onChange={(e) => {
                const on = e.target.checked
                setAnonimo(on)
                if (on) {
                  setNombres('ANÓNIMO')
                  setApellidos('CC')
                  setNumero('')
                } else if (nombres === 'ANÓNIMO') {
                  setNombres('')
                  setApellidos('')
                }
              }}
            />
            Anónimo
            {forzarNoContesta ? (
              <span className="text-[11px] font-normal text-slate-500">
                (fijo: No contesta)
              </span>
            ) : null}
          </label>
        </div>

        {!anonimo ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-sm">
                <span className="siac-field-label">Nombres *</span>
                <input id="formulariocapturacc-nombres" name="formulariocapturacc-nombres"
                  className={field}
                  value={nombres}
                  onChange={(e) => setNombres(e.target.value.toUpperCase())}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Apellidos *</span>
                <input id="formulariocapturacc-apellidos" name="formulariocapturacc-apellidos"
                  className={field}
                  value={apellidos}
                  onChange={(e) => setApellidos(e.target.value.toUpperCase())}
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ['telefono', esModoBuzones ? 'Contacto / correo' : 'Teléfono'],
                  ['documento', 'Documento'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`rounded-full px-3 py-1 font-medium ${
                    modoId === id
                      ? 'bg-mtps-navy text-white'
                      : 'border border-mtps-line bg-white text-slate-600'
                  }`}
                  onClick={() => setModoId(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {modoId === 'documento' ? (
              <div className="flex flex-wrap gap-2">
                <select id="formulariocapturacc-tipodoc" name="formulariocapturacc-tipodoc"
                  className={field}
                  value={tipoDoc}
                  onChange={(e) => setTipoDoc(e.target.value as TipoDocumentoAtus)}
                >
                  {TIPOS_DOCUMENTO_ATUS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input id="formulariocapturacc-numero" name="formulariocapturacc-numero"
                  className={`${field} min-w-[8rem] flex-1 font-mono`}
                  placeholder="# Documento"
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void onBuscar()
                    }
                  }}
                />
              </div>
            ) : (
              <div>
                <input id="formulariocapturacc-telmostrado" name="formulariocapturacc-telmostrado"
                  className={`${field} font-mono`}
                  placeholder={
                    esModoBuzones
                      ? 'Correo remitente o teléfono'
                      : 'Ej. 70123456 o +503… / extranjero'
                  }
                  value={esModoBuzones && correoUsuario ? correoUsuario : telMostrado}
                onChange={(e) => {
                  const v = e.target.value
                  if (esModoBuzones && v.includes('@')) setCorreoUsuario(v)
                  else {
                    setTelefonoId(v)
                    if (esTelefonoLocalSv(v)) {
                      setLugarIntl('')
                      setPaisCodigo('')
                      setUbicacionIntl('')
                    }
                  }
                }}
                  onBlur={() => {
                    if (!esModoBuzones) void resolverLugarTelefono(telefonoId || telefonoLlamada)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      if (!esModoBuzones) void onBuscar()
                    }
                  }}
                />
                {lugarIntl || paisCodigo ? (
                  <p className="mt-1 text-[11px] text-slate-600">
                    Internacional · {formatearLugarIntl(lugarIntl, ubicacionIntl)}
                    {paisCodigo ? (
                      <span className="ml-1 font-mono text-slate-500">({paisCodigo})</span>
                    ) : null}
                  </p>
                ) : null}
              </div>
            )}
          </>
        ) : (
          <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-950">
            Contacto anónimo: nombre/documento ocultos. En inspección use además la pestaña
            Denunciante → «Denuncia anónima» si aplica.
          </p>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">
              Tipo contacto{forzarNoContesta ? '' : ' *'}
            </span>
            <select id="formulariocapturacc-tipocontacto" name="formulariocapturacc-tipocontacto"
              className={field}
              value={tipoContacto}
              onChange={(e) => setTipoContacto(e.target.value)}
              required={!forzarNoContesta}
              disabled={forzarNoContesta}
            >
              <option value="">—</option>
              {CC_TIPOS_CONTACTO.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
        {telEsLocal || !telMostrado.trim() ? (
          <SelectGeografiaCc
            key={`geo-${capturaEpoch}`}
            listas={listasGeo}
            value={distrito}
            vinculo={geoVinculo}
            onChange={(d, v) => {
              setDistrito(d)
              setGeoVinculo(v || null)
            }}
            label="Distrito *"
            required={telEsLocal || !lugarIntl}
          />
        ) : (
          <div className="text-sm">
            <span className="siac-field-label">Lugar / país (internacional)</span>
            <p
              className={`${field} border-slate-200 bg-slate-50 font-medium text-slate-800`}
              aria-live="polite"
            >
              {formatearLugarIntl(lugarIntl || distrito, ubicacionIntl) || 'Consultando…'}
              {paisCodigo ? (
                <span className="ml-1 font-mono text-xs font-normal text-slate-500">
                  ({paisCodigo})
                </span>
              ) : null}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!anonimo && !esModoBuzones ? (
            <button
              type="button"
              className="rounded-lg border border-mtps-navy px-3 py-1.5 text-xs font-medium text-mtps-navy hover:bg-white"
              onClick={() => void onBuscar()}
            >
              Buscar
            </button>
          ) : null}
        </div>

        {ciudadano ? (
          <p className="text-xs text-emerald-800">
            Contacto: <strong>{ciudadano.nombreCompleto}</strong>
          </p>
        ) : (
          <p className="text-[11px] text-slate-500">
            Al finalizar se asociará el contacto (por teléfono o como anónimo). En inspección con
            documento del denunciante, se usará ese DUI.
          </p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="siac-field-label">Canal</span>
          <select id="formulariocapturacc-canal" name="formulariocapturacc-canal"
            className={field}
            value={canal}
            disabled={canalBloqueadoPorAni}
            onChange={(e) => setCanal(e.target.value)}
            title={
              canalBloqueadoPorAni
                ? 'Con llamada activa el canal queda en llamada entrante'
                : undefined
            }
          >
            {canalesOpciones.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {canalBloqueadoPorAni ? (
            <span className="mt-0.5 block text-[10px] text-slate-500">
              Fijado por ANI / llamada en curso
            </span>
          ) : null}
        </label>
        {mostrarSubcanal ? (
          <label className="text-sm">
            <span className="siac-field-label">
              {esCanalCorreos(canal) ? 'Buzón (subcanal) *' : 'Subcanal *'}
            </span>
            <select id="formulariocapturacc-subcanal" name="formulariocapturacc-subcanal"
              className={field}
              value={subcanal}
              onChange={(e) => {
                setSubcanal(e.target.value)
                if (e.target.value !== 'OTRAS') setSubcanalOtro('')
              }}
              required
            >
              <option value="">— Seleccione —</option>
              {(esCanalCorreos(canal) ? CC_BUZONES_MEDIOS : CC_SUBCANALES_DIGITALES).map(
                (b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                )
              )}
            </select>
          </label>
        ) : esCanalLlamada(canal) ? (
          <div className="text-sm text-slate-500">
            <span className="siac-field-label">Subcanal</span>
            <p className="mt-1 text-xs">No aplica en llamadas de voz</p>
          </div>
        ) : (
          <label className="text-sm">
            <span className="siac-field-label">Subcanal</span>
            <input id="formulariocapturacc-subcanal-2" name="formulariocapturacc-subcanal-2"
              className={field}
              value={subcanal}
              onChange={(e) => setSubcanal(e.target.value)}
              placeholder="Opcional"
            />
          </label>
        )}
        {esCanalRedes(canal) && subcanal === 'OTRAS' ? (
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Especifique subcanal *</span>
            <input id="formulariocapturacc-subcanalotro" name="formulariocapturacc-subcanalotro"
              className={field}
              value={subcanalOtro}
              onChange={(e) => setSubcanalOtro(e.target.value.toUpperCase())}
              placeholder="Otro medio / red"
              required
            />
          </label>
        ) : null}
        <label className="text-sm sm:col-span-2">
          <span className="siac-field-label">Tipo de servicio *</span>
          <select id="formulariocapturacc-tiposervicio" name="formulariocapturacc-tiposervicio"
            className={field}
            value={tipoServicio}
            required
            onChange={(e) => {
              const t = e.target.value
              setTipoServicio(t)
              setDatosEmpresa(null)
              setSeccion({ tipo: t })
            }}
          >
            {CC_TIPOS_SERVICIO.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {mostrarSubcanal ? (
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Correo / Usuario Red Social</span>
            <input id="formulariocapturacc-correousuario" name="formulariocapturacc-correousuario"
              className={field}
              type="text"
              value={correoUsuario}
              onChange={(e) => setCorreoUsuario(e.target.value)}
              placeholder="remitente@example.com / @UsuarioRedSocial"
            />
          </label>
        ) : null}
        {esModoBuzones ? (
          <>
            <label className="text-sm">
              <span className="siac-field-label">Fecha recibido</span>
              <input id="formulariocapturacc-fechamensaje" name="formulariocapturacc-fechamensaje"
                className={field}
                type="date"
                value={fechaMensaje}
                onChange={(e) => setFechaMensaje(e.target.value)}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Hora recibido</span>
              <input id="formulariocapturacc-horamensaje" name="formulariocapturacc-horamensaje"
                className={field}
                type="time"
                value={horaMensaje}
                onChange={(e) => setHoraMensaje(e.target.value)}
                step={60}
              />
            </label>
          </>
        ) : null}
      </div>

      <SeccionServicioCcForm
        key={`seccion-${capturaEpoch}`}
        tipoServicio={tipoServicio}
        value={seccion}
        datosEmpresa={datosEmpresa}
        prefillDenunciante={prefillDenunciante}
        onDenuncianteIdentificado={onDenuncianteIdentificado}
        onChange={(s, emp) => {
          setSeccion(s)
          setDatosEmpresa(emp)
          // CONMUTADOR: al salir de OTRO, limpiar comentarios (no aplican)
          const t = String(s.tipoLlamada || '')
            .trim()
            .toUpperCase()
          if (
            panelParaTipoServicio(tipoServicio) === 'conmutador' &&
            t &&
            t !== 'OTRO'
          ) {
            setComentarioUsuario('')
            setRespuestaColaborador('')
          }
        }}
      />

      {conmutadorPideComentario ? (
        <>
          <label className="text-sm">
            <span className="siac-field-label">Comentario del usuario *</span>
            <textarea id="formulariocapturacc-comentariousuario" name="formulariocapturacc-comentariousuario"
              className={`${field} min-h-[4rem]`}
              value={comentarioUsuario}
              onChange={(e) => setComentarioUsuario(e.target.value)}
              required
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Comentario del agente *</span>
            <textarea id="formulariocapturacc-respuestacolaborador" name="formulariocapturacc-respuestacolaborador"
              className={`${field} min-h-[4rem]`}
              value={respuestaColaborador}
              onChange={(e) => setRespuestaColaborador(e.target.value)}
              required
              placeholder="Texto que se envía al remitente al cerrar (CERRADA) o al área en traslados"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void revisarEnGem()}
              className="rounded-lg border border-mtps-navy px-3 py-1.5 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist"
              title="Copia solo los comentarios, el tipo, los trámites y los motivos (sin datos personales) y abre el Gem de calidad"
            >
              Revisar en Gem
            </button>
            {avisoGem ? <span className="text-[11px] text-slate-600">{avisoGem}</span> : null}
            {usoGem.veces > 0 ? (
              <span className="text-[11px] text-slate-500">Gem abierto {usoGem.veces} {usoGem.veces === 1 ? 'vez' : 'veces'}</span>
            ) : null}
          </div>
          {esModoBuzones && estado === 'CERRADA' ? (
            <p className="rounded border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-950">
              Al finalizar, este texto se envía solo al remitente. La copia queda en Enviados
              y en el hilo de asesorialaboral@mtps.gob.sv. No hace falta pegarlo en Gmail.
            </p>
          ) : null}
        </>
      ) : (
        <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          Conmutador: no se piden comentarios para «{seccion?.tipoLlamada || '…'}». Solo la opción{' '}
          <strong>OTRO</strong> habilita comentario del usuario y del agente.
        </p>
      )}

      <label className="text-sm">
        <span className="siac-field-label">Estado al cerrar captura</span>
        <select id="formulariocapturacc-estado" name="formulariocapturacc-estado" className={field} value={estado} onChange={(e) => setEstado(e.target.value)}>
          {estadosCierre.map((s) => (
            <option key={s.codigo} value={s.codigo}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      {estado === 'ABIERTA' ? (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-900/80">
            Oficina vinculada al trámite
          </p>
          {oficinaBusy ? (
            <p className="text-xs text-slate-600">Resolviendo oficina…</p>
          ) : oficinaResuelta ? (
            <dl className="grid gap-1 text-xs text-slate-800">
              <div>
                <dt className="inline font-medium">Oficina: </dt>
                <dd className="inline">
                  {oficinaResuelta.oficinaNombre}
                  {oficinaResuelta.oficinaCod
                    ? ` (${oficinaResuelta.oficinaCod})`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="inline font-medium">Correo: </dt>
                <dd className="inline">
                  {oficinaResuelta.correoOficina || 'Sin correo configurado'}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-amber-900">
              No se encontró oficina para el trámite/servicio. Puede guardar abierta y
              notificar manualmente.
            </p>
          )}
          <label className="flex items-center gap-2 text-xs">
            <input id="formulariocapturacc-notificaroficina" name="formulariocapturacc-notificaroficina"
              type="checkbox"
              checked={notificarOficina}
              onChange={(e) => setNotificarOficina(e.target.checked)}
              disabled={!oficinaResuelta?.correoOficina}
            />
            Notificar oficina por correo
          </label>
          <p className="text-[11px] leading-snug text-amber-950/80">
            Además se enviará aviso al remitente ({correoUsuario || 'sin correo de contacto'})
            informando que su caso quedó en el área correspondiente.
          </p>
        </div>
      ) : null}

      {estado === 'EN_PROCESO' ? (
        <div className="space-y-2 rounded-lg border border-violet-200 bg-violet-50/70 px-3 py-2 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-950/80">
            Traslado EN_PROCESO · correos institucionales
          </p>
          <p className="text-[11px] leading-snug text-violet-950/80">
            Seleccione correos ya vinculados o digite otros @{dominioInst}. Se les envía el
            comentario del agente y la información del remitente. La gestión queda abierta hasta
            respuesta del área. Al remitente: {TEXTO_AVISO_TRASLADO_REMITENTE.slice(0, 90)}…
          </p>
          <div className="max-h-40 space-y-1 overflow-y-auto rounded border border-violet-100 bg-white px-2 py-1.5">
            {opcionesCorreoInst.length ? (
              opcionesCorreoInst.map((op) => {
                const checked = correosTrasladoSel.includes(op.email)
                return (
                  <label
                    key={op.email}
                    className="flex cursor-pointer items-start gap-2 text-xs text-slate-800"
                  >
                    <input id={`formulariocapturacc-checked-${op.email}`} name={`formulariocapturacc-checked-${op.email}`}
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      onChange={() => toggleCorreoTraslado(op.email)}
                    />
                    <span>
                      <span className="font-medium">{op.label}</span>
                      <span className="ml-1 font-mono text-[10px] text-slate-500">{op.email}</span>
                    </span>
                  </label>
                )
              })
            ) : (
              <p className="text-[11px] text-slate-500">
                Cargando correos vinculados… o digite uno abajo.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[14rem] flex-1 text-xs">
              <span className="siac-field-label">Agregar correo institucional</span>
              <input id="formulariocapturacc-correotrasladomanual" name="formulariocapturacc-correotrasladomanual"
                className={field}
                type="email"
                placeholder={`ejemplo@${dominioInst}`}
                value={correoTrasladoManual}
                onChange={(e) => setCorreoTrasladoManual(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    agregarCorreoTrasladoManual()
                  }
                }}
              />
            </label>
            <button
              type="button"
              className="rounded border border-violet-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-violet-950 hover:bg-violet-100"
              onClick={agregarCorreoTrasladoManual}
            >
              Vincular
            </button>
          </div>
          {correosTrasladoSel.length ? (
            <p className="text-[10px] text-violet-900">
              Destinatarios ({correosTrasladoSel.length}): {correosTrasladoSel.join(', ')}
            </p>
          ) : (
            <p className="text-[10px] font-medium text-red-700">
              Debe elegir o digitar al menos un correo.
            </p>
          )}
        </div>
      ) : null}

      {estado === 'DERIVADA_PRESENCIAL' ? (
        <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-900/80">
            Cita presencial
          </p>
          <p className="text-[11px] text-sky-950/80">
            Queda en proceso hasta la fecha de la cita. Se envía correo al ciudadano con
            enlace de seguimiento.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">
              <span className="siac-field-label">Fecha *</span>
              <input id="formulariocapturacc-citafecha" name="formulariocapturacc-citafecha"
                className={field}
                type="date"
                value={citaFecha}
                onChange={(e) => setCitaFecha(e.target.value)}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Hora *</span>
              <input id="formulariocapturacc-citahora" name="formulariocapturacc-citahora"
                className={field}
                type="time"
                value={citaHora}
                onChange={(e) => setCitaHora(e.target.value)}
                step={60}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Sede *</span>
              <select id="formulariocapturacc-citasedeid" name="formulariocapturacc-citasedeid"
                className={field}
                value={citaSedeId}
                onChange={(e) => setCitaSedeId(e.target.value)}
              >
                <option value="">Seleccione sede…</option>
                {(sedes || []).map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Correo de seguimiento *</span>
              <input id="formulariocapturacc-citaemail" name="formulariocapturacc-citaemail"
                className={field}
                type="email"
                value={citaEmail}
                onChange={(e) => setCitaEmail(e.target.value)}
                placeholder="ciudadano@example.com"
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Notas de la cita (opcional)</span>
              <textarea id="formulariocapturacc-citanotas" name="formulariocapturacc-citanotas"
                className={`${field} min-h-[2.5rem]`}
                value={citaNotas}
                onChange={(e) => setCitaNotas(e.target.value)}
              />
            </label>
          </div>
          {citaFecha && citaHora ? (
            <p className="rounded border border-sky-300/60 bg-white/70 px-2 py-1 text-[11px] font-medium text-sky-950">
              En proceso hasta {citaFecha} {citaHora}
            </p>
          ) : null}
        </div>
      ) : null}

      {err ? (
        <p
          role="alert"
          className="sticky bottom-0 z-10 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {err}
        </p>
      ) : null}
      {msg ? (
        <p
          role="status"
          className={`sticky bottom-0 z-10 border px-3 py-2 text-sm ${
            busy
              ? 'border-sky-200 bg-sky-50 text-sky-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          {busy ? (
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-600 border-t-transparent"
                aria-hidden
              />
              {msg}
            </span>
          ) : (
            msg
          )}
        </p>
      ) : null}

      </fieldset>
      </div>

      <div className="shrink-0 border-t border-mtps-line bg-white px-3 pb-2 pt-2">
        {!ciudadano && !busy ? (
          <p className="mb-1.5 text-[11px] text-slate-500">
            Puede finalizar sin búsqueda previa: se creará/asociará la ficha al guardar
            (teléfono, documento o anónimo).
          </p>
        ) : null}
        <div className="flex items-stretch gap-2">
        <button
          type="submit"
          disabled={busy || estaBloqueadoPorPausa}
          aria-busy={busy}
          className="min-w-0 flex-1 rounded-lg bg-mtps-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:cursor-not-allowed disabled:opacity-60"
        >
          {estaBloqueadoPorPausa
            ? 'Formulario bloqueado por pausa activa'
            : busy
              ? 'Registrando gestión…'
              : 'Finalizar gestión'}
        </button>
        <RelojFlotanteCapturaCc
          activo={tiempo.activo}
          segundos={tiempo.segundos}
          excedido={excedido}
        />
        </div>
      </div>
    </form>
  )
}
