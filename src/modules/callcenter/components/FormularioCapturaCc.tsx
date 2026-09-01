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
  actualizarCamposGestionCc,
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
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'
import {
  analizarTelefonoCc,
  CC_TIPOS_CONTACTO,
  construirKeyTel,
  esTelefonoLocalSv,
  lookupPaisTelefonoCc,
  normalizarTelefonoCc,
} from '../lib/identidadCc'
import { construirKeyMail, identificadoCapturaCc } from '../lib/identidadCorreoCc'
import {
  formatearLugarIntl,
  nombrePaisDesdeListas,
} from '@/modules/mantenimiento/lib/seedPaisesIso'
import type { PrefillCorreoCc } from '../lib/prefillCorreoCc'
import {
  citaProgramadaAtIso,
  emailValido,
  escribirCitaSeguimientoPublico,
  generarCitaToken,
  urlSeguimientoCita,
} from '../lib/citaPresencialCc'
import { notificarGestionCcGas } from '../lib/notificarCc'
import {
  resolverOficinaCc,
  type OficinaResueltaCc,
} from '../lib/resolverOficinaCc'
import { nombreRankingColaborador } from '../lib/gestionesDiaCc'
import { ModalCandidatosTelCc } from './ModalCandidatosTelCc'
import { SeccionServicioCcForm } from './SeccionServicioCcForm'
import { SelectGeografiaCc, type GeoVinculoCc } from './SelectGeografiaCc'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type ModoId = 'documento' | 'telefono'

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
  onIdentificado?: (ciudadano: CiudadanoDoc | null) => void
  onRegistrada?: (gestionId: string, casoId?: string, keyAtus?: string) => void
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
  onIdentificado,
  onRegistrada,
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
  const { opciones: estadosCierre, defaultCodigo: estadoCierreDefault } = useEstadosCierreCc()
  const [err, setErr] = useState<string | null>(null)

  const formRef = useRef<HTMLFormElement>(null)
  const ultimoAniBuscado = useRef('')
  const ultimoPrefillId = useRef('')
  const estadoDefaultAplicado = useRef(false)
  /** Tras guardar, no rellenar el teléfono de la misma llamada/ANI. */
  const aniIgnoradoTrasGuardar = useRef('')
  const [capturaEpoch, setCapturaEpoch] = useState(0)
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

  useEffect(() => {
    const raw = telefonoLlamada.trim()
    if (!raw) return
    if (firmaAniActual() === aniIgnoradoTrasGuardar.current) return
    const analisis = analizarTelefonoCc(raw)
    // Solo aplicar ANI completo (SV 8 / 503… / internacional ≥8 dígitos)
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
    if (ultimoAniBuscado.current === tel) return
    ultimoAniBuscado.current = tel
    void buscarTelefono(tel, true)
    void resolverLugarTelefono(raw)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ANI / callId
  }, [telefonoLlamada, callId])

  useEffect(() => {
    if (!prefillCorreo) return
    const id =
      prefillCorreo.emailThreadId ||
      `${prefillCorreo.emailRemitente || ''}|${prefillCorreo.asunto || ''}`
    if (!id || ultimoPrefillId.current === id) return
    ultimoPrefillId.current = id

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
  }, [prefillCorreo, onPrefillConsumido])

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

  function resetCapturaTrasGuardar() {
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
    setCapturaEpoch((n) => n + 1)
    formRef.current?.scrollTo({ top: 0 })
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
        sexo: sexo || undefined,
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
        sexo: sexo || undefined,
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
      sexo: sexo || undefined,
      correo: correoUsuario || undefined,
      altaSiFalta: true,
      agenteEmail,
    })
    aplicarCiudadano(result.ciudadano)
    return result.ciudadano
  }

  function validarSeccion(): string | null {
    const panel = panelParaTipoServicio(tipoServicio)
    if (panel === 'inspeccion') {
      if (!datosEmpresa?.personeria?.trim()) {
        return 'Inspección: seleccione personería (NATURAL / JURÍDICA)'
      }
      if (!datosEmpresa?.patrono?.trim()) {
        return datosEmpresa.personeria.toUpperCase().includes('NATURAL')
          ? 'Inspección: indique el DUI del patrono'
          : 'Inspección: indique el NIT del patrono'
      }
      if (!datosEmpresa?.nombre?.trim() || !datosEmpresa?.direccion?.trim()) {
        return 'Inspección: nombre y dirección de empresa (casa matriz) son obligatorios'
      }
      if (!(datosEmpresa.tipoLugarDenuncia || datosEmpresa.lugarDenuncia)?.trim()) {
        return 'Inspección: seleccione lugar denunciado (CASA MATRIZ / SUCURSAL)'
      }
      if (!datosEmpresa.distritoDenuncia?.trim()) {
        return 'Inspección: seleccione el distrito del lugar de denuncia'
      }
      if (!seccion?.denunciaAnonima) {
        const du = seccion?.datosUsuario
        if (!du?.nombre?.trim()) {
          return 'Inspección: nombre del denunciante obligatorio (o marque denuncia anónima)'
        }
        if (!du?.dui?.trim()) {
          return 'Inspección: DUI/documento del denunciante obligatorio (o marque denuncia anónima)'
        }
        if (!du?.celular?.trim() && !du?.fijo?.trim()) {
          return 'Inspección: teléfono del denunciante obligatorio (o marque denuncia anónima)'
        }
        if (!du?.distritoResidencia?.trim()) {
          return 'Inspección: distrito de residencia del denunciante obligatorio (o marque denuncia anónima)'
        }
      }
    }
    if (panel === 'conmutador') {
      const tipo = (seccion?.tipoLlamada || '').toUpperCase()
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
    setErr(null)
    setMsg(null)

    if (!agenteEmail.trim()) {
      setErr('Sesión de agente no disponible. Vuelva a iniciar sesión.')
      return
    }
    if (!distrito.trim()) {
      setErr(
        esTelefonoLocalSv(telefonoId || telefonoLlamada)
          ? 'Indique el distrito de donde llama'
          : 'Indique el lugar / país de contacto'
      )
      return
    }
    if (!comentarioUsuario.trim() || !respuestaColaborador.trim()) {
      setErr('Complete comentario del usuario y respuesta del colaborador')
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

      const docG = await registrarGestionCc({
        keyAtus: civ.keyAtus,
        canal,
        subcanal: sub || undefined,
        tipoServicio,
        servicios: serviciosResumen,
        comentarioUsuario,
        respuestaColaborador,
        telefonoLlamada: telefonoLlamada || telefonoId || undefined,
        callId: callId || undefined,
        emailThreadId: emailThreadId || undefined,
        estado,
        prioridad: estado === 'DERIVADA_PRESENCIAL' ? 'URGENTE' : 'NORMAL',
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
        citaProgramadaAt: citaPayload.citaProgramadaAt,
        citaSedeId: citaPayload.citaSedeId,
        citaSedeNombre: citaPayload.citaSedeNombre,
        citaEmailSeguimiento: citaPayload.citaEmailSeguimiento,
        citaToken: citaPayload.citaToken,
        citaEstado: citaPayload.citaEstado,
        citaNotas: citaPayload.citaNotas,
        cierreMotivo: estado === 'CERRADA' ? 'CERRADO_AGENTE' : undefined,
        datosEmpresa,
        datosExtra: {
          seccionServicio: seccionFinal,
          anonimo,
          tipoContacto: tipoContacto || undefined,
          lugarContacto: distrito,
          distrito,
          municipio: geoVinculo?.municipio || undefined,
          departamento: geoVinculo?.departamento || undefined,
          ...(lugarIntl ? { lugarInternacional: lugarIntl } : {}),
          ...(paisCodigo ? { paisCodigo } : {}),
          ...(ubicacionIntl ? { ubicacionInternacional: ubicacionIntl } : {}),
          telefonoTipo: telAnalisis.tipo,
          correoUsuario: correoUsuario || undefined,
          origenCaptura: esModoBuzones ? 'SIAC_BUZONES' : 'SIAC_ESCRITORIO',
          fechaMensaje: fechaMensaje || undefined,
          horaMensaje: horaMensaje || undefined,
          denunciaAnonima: seccionFinal.denunciaAnonima === true,
          tramitesCod: seccionFinal.tramitesCod,
          motivos: seccionFinal.motivos,
          motivosCod: seccionFinal.motivosCod,
        },
      })

      let notifyNote = ''
      if (estado === 'DERIVADA_PRESENCIAL' && citaPayload.token && citaPayload.citaProgramadaAt) {
        setMsg('Gestión guardada · preparando seguimiento…')
        const url = urlSeguimientoCita(docG.gestionId, citaPayload.token)
        try {
          await actualizarCamposGestionCc(docG.gestionId, { citaUrlSeguimiento: url })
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
      } else if (estado === 'ABIERTA' && notificar) {
        setMsg('Gestión guardada · notificando oficina…')
        const mail = await notificarGestionCcGas(docG.gestionId, 'oficina')
        notifyNote = mail.success
          ? ' · Oficina notificada'
          : ' · Gestión guardada (aviso a oficina pendiente)'
      }

      setMsg(`Gestión registrada · ${docG.gestionId} · caso ${docG.casoId}${notifyNote}`)
      resetCapturaTrasGuardar()
      onRegistrada?.(docG.gestionId, docG.casoId, civ.keyAtus)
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

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(ev) => void onFinalizar(ev)}
      className="relative flex h-full flex-col gap-3 overflow-y-auto border border-mtps-line bg-white p-3"
    >
      {modalCandidatos ? (
        <ModalCandidatosTelCc
          telefono={normalizarTelefonoCc(telMostrado)}
          candidatos={modalCandidatos}
          onElegir={(c) => void aplicarCandidato(c, normalizarTelefonoCc(telMostrado))}
          onCerrar={() => setModalCandidatos(null)}
        />
      ) : null}

      <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
        Formulario de captura de datos
      </p>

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
            <span className="siac-field-label">Sexo contacto</span>
            <select
              className={field}
              value={sexo}
              onChange={(e) => setSexo(e.target.value as SexoCiudadano | '')}
            >
              <option value="">— Seleccione —</option>
              <option value="H">Hombre</option>
              <option value="M">Mujer</option>
            </select>
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={anonimo}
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
          </label>
        </div>

        {!anonimo ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-sm">
                <span className="siac-field-label">Nombres *</span>
                <input
                  className={field}
                  value={nombres}
                  onChange={(e) => setNombres(e.target.value.toUpperCase())}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Apellidos *</span>
                <input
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
                <select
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
                <input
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
                <input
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
            <span className="siac-field-label">Tipo contacto</span>
            <select
              className={field}
              value={tipoContacto}
              onChange={(e) => setTipoContacto(e.target.value)}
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
          <select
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
            <select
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
            <input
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
            <input
              className={field}
              value={subcanalOtro}
              onChange={(e) => setSubcanalOtro(e.target.value.toUpperCase())}
              placeholder="Otro medio / red"
              required
            />
          </label>
        ) : null}
        <label className="text-sm sm:col-span-2">
          <span className="siac-field-label">Tipo de servicio</span>
          <select
            className={field}
            value={tipoServicio}
            onChange={(e) => {
              setTipoServicio(e.target.value)
              setSeccion(null)
              setDatosEmpresa(null)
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
            <input
              className={field}
              type="text"
              value={correoUsuario}
              onChange={(e) => setCorreoUsuario(e.target.value)}
              placeholder="remitente@dominio.com / @UsuarioRedSocial"
            />
          </label>
        ) : null}
        {esModoBuzones ? (
          <>
            <label className="text-sm">
              <span className="siac-field-label">Fecha recibido</span>
              <input
                className={field}
                type="date"
                value={fechaMensaje}
                onChange={(e) => setFechaMensaje(e.target.value)}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Hora recibido</span>
              <input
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
        }}
      />

      <label className="text-sm">
        <span className="siac-field-label">Comentario del usuario *</span>
        <textarea
          className={`${field} min-h-[4rem]`}
          value={comentarioUsuario}
          onChange={(e) => setComentarioUsuario(e.target.value)}
          required
        />
      </label>
      <label className="text-sm">
        <span className="siac-field-label">Respuesta del colaborador *</span>
        <textarea
          className={`${field} min-h-[4rem]`}
          value={respuestaColaborador}
          onChange={(e) => setRespuestaColaborador(e.target.value)}
          required
        />
      </label>

      <label className="text-sm">
        <span className="siac-field-label">Estado al cerrar captura</span>
        <select className={field} value={estado} onChange={(e) => setEstado(e.target.value)}>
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
            <input
              type="checkbox"
              checked={notificarOficina}
              onChange={(e) => setNotificarOficina(e.target.checked)}
              disabled={!oficinaResuelta?.correoOficina}
            />
            Notificar oficina por correo
          </label>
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
              <input
                className={field}
                type="date"
                value={citaFecha}
                onChange={(e) => setCitaFecha(e.target.value)}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Hora *</span>
              <input
                className={field}
                type="time"
                value={citaHora}
                onChange={(e) => setCitaHora(e.target.value)}
                step={60}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Sede *</span>
              <select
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
              <input
                className={field}
                type="email"
                value={citaEmail}
                onChange={(e) => setCitaEmail(e.target.value)}
                placeholder="ciudadano@correo.com"
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Notas de la cita (opcional)</span>
              <textarea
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
          className="sticky bottom-16 z-10 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {err}
        </p>
      ) : null}
      {msg ? (
        <p
          role="status"
          className={`sticky bottom-16 z-10 border px-3 py-2 text-sm ${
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

      <div className="sticky bottom-0 z-10 -mx-3 mt-auto border-t border-mtps-line bg-white px-3 pb-1 pt-2">
        {!ciudadano && !busy ? (
          <p className="mb-1.5 text-[11px] text-slate-500">
            Puede finalizar sin búsqueda previa: se creará/asociará la ficha al guardar
            (teléfono, documento o anónimo).
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="w-full rounded-lg bg-mtps-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? 'Registrando gestión…' : 'Finalizar gestión'}
        </button>
      </div>
    </form>
  )
}
