import { useEffect, useMemo, useRef, useState } from 'react'
import type { CiudadanoDoc, ListaMaestraDoc } from '@/types/siac'
import type { Turno } from '@/types/turnos'
import { fetchListasMaestras } from '@/modules/mantenimiento/api/catalog'
import { listasPorCategoria } from '@/modules/mantenimiento/lib/catalogoUnificado'
import { BotoneraServicios } from '@/modules/presencial/components/BotoneraServicios'
import { QrConsultaTurno } from '@/modules/presencial/components/QrConsultaTurno'
import {
  useOfertaSede,
  useSedesActivas,
  useSeleccionRecordada,
  type ServicioDisponible,
} from '@/modules/presencial/hooks/useCatalogoPresencial'
import {
  TIPOS_DOCUMENTO_ATUS,
  construirKeyAtus,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import {
  etiquetaCamposFaltantes,
  faltantesVisitante,
} from '@/modules/presencial/lib/camposVisitante'
import {
  crearTurno,
  fechaOperativa,
  fetchTurnosDelDia,
  reencolarTurno,
  type TurnoEmitido,
} from '@/modules/presencial/api/turnos'
import { buscarCiudadano, upsertCiudadano, type ResultadoBusquedaCiudadano } from '../api/ciudadanos'
import {
  leerVinculo,
  olvidarVinculo,
  recordarVinculo,
  vinculoAplica,
  type AmbitoVinculo,
} from '../lib/vinculoAtus'
import { partirNombreParaFormulario } from '../lib/fichaVisitante'
import { PAISES_CA } from '../lib/homologacionAtus'
import { PAISES_ISO_ES } from '@/modules/mantenimiento/lib/seedPaisesIso'
import { comentarioObligatorio, registrarGestion } from '../api/gestiones'
import { resolverTramiteParaServicio } from '@/modules/mantenimiento/lib/catalogoUnificado'
import {
  agruparDistritosCc,
  distritosCcDesdeListas,
} from '@/modules/callcenter/lib/geografiaCc'
import { TimelineCiudadano } from '@/modules/casos'
import { AtencionColectivaPanel, type MiembroPoolColectivo } from './AtencionColectivaPanel'

/** Si aún no hay categoría ESTADO_CIVIL en listas maestras. */
const ESTADOS_CIVIL_FALLBACK = [
  { codLista: 'SOLTERO', lista: 'Soltero/a' },
  { codLista: 'CASADO', lista: 'Casado/a' },
  { codLista: 'ACOMPANADO', lista: 'Acompañado/a' },
  { codLista: 'DIVORCIADO', lista: 'Divorciado/a' },
  { codLista: 'SEPARADO', lista: 'Separado/a' },
  { codLista: 'VIUDO', lista: 'Viudo/a' },
] as const

/** Comprobante que el agente muestra al visitante (mismo patrón del kiosco). */
type ComprobanteAtus = {
  codigo: string
  turnoId: string
  reencolado: boolean
  servicioNombre: string
  colaNombre: string
  personasAntes: number
  zonaLabel?: string
  edificio?: string
  nivel?: string
  keyAtus: string
  nombre: string
}

export type FormularioAtusSiacProps = {
  /** Turno en mano (Ventanilla REG). null = recepción directa /atus */
  turno?: Turno | null
  sedeIdInicial?: string
  currentEmail?: string
  currentUid?: string
  canWrite?: boolean
  /** Montado dentro de Ventanilla: sede heredada y presentación compacta. */
  integradoEnVentanilla?: boolean
  /** Tras resolver un servicio o guardar una gestión. */
  onResuelto?: (info: {
    turnoId?: string
    keyAtus: string
    gestionId?: string
    tipo: 'servicio' | 'gestion'
  }) => void
  /**
   * true desde que hay comprobante hasta «Siguiente visitante».
   * Ventanilla lo usa para no desmontar el formulario al limpiar el turno.
   */
  onComprobanteVisible?: (visible: boolean) => void
  /** false: puede completar campos vacíos, no cambiar nombres ya guardados. */
  puedeModificarFicha?: boolean
}

type Pestana = 'atencion' | 'visitante' | 'historial'

/**
 * Formulario ATUS-SIAC (componente autónomo).
 * Montajes: /atus (turno=null) y panel Ventanilla cuando cola = REG.
 */
export function FormularioAtusSiac({
  turno = null,
  sedeIdInicial = '',
  currentEmail,
  currentUid,
  canWrite = true,
  integradoEnVentanilla = false,
  onResuelto,
  onComprobanteVisible,
  puedeModificarFicha = false,
}: FormularioAtusSiacProps) {
  const { sedes } = useSedesActivas()
  const [sedeId, setSedeId] = useSeleccionRecordada('atus.sede', sedeIdInicial || '')

  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus>('DUI-')
  const [numero, setNumero] = useState('')
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [sexo, setSexo] = useState('')
  const [telefono, setTelefono] = useState('')
  const [correo, setCorreo] = useState('')
  const [caracteristica, setCaracteristica] = useState('NINGUNA')
  const [paisId, setPaisId] = useState('')
  const [datosAdicionalesAbiertos, setDatosAdicionalesAbiertos] = useState(false)
  const [fechaNacimiento, setFechaNacimiento] = useState('')
  const [estadoCivil, setEstadoCivil] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [municipio, setMunicipio] = useState('')
  const [distrito, setDistrito] = useState('')
  const [geoId, setGeoId] = useState('')
  const [direccion, setDireccion] = useState('')
  const [areaServicio, setAreaServicio] = useState('')
  const [ticketCorreccion, setTicketCorreccion] = useState('')
  const [ciudadano, setCiudadano] = useState<CiudadanoDoc | null>(null)
  const [buscado, setBuscado] = useState(false)
  /** Origen del último hit: padron | espejo | null (no encontrado) */
  const [origenBusqueda, setOrigenBusqueda] = useState<'padron' | 'espejo' | null>(null)
  const [avisoReglas, setAvisoReglas] = useState<string | null>(null)

  const [pestana, setPestana] = useState<Pestana>('atencion')
  const [prioridad, setPrioridad] = useState(false)
  /** Ticket colectivo: reutiliza el formulario ATUS + pool. */
  const [colectivo, setColectivo] = useState(false)
  const [colectivoModal, setColectivoModal] = useState(false)
  const [poolColectivo, setPoolColectivo] = useState<MiembroPoolColectivo[]>([])

  const [listas, setListas] = useState<ListaMaestraDoc[]>([])
  const [tramiteCod, setTramiteCod] = useState('')
  const [oficinaCod, setOficinaCod] = useState('')
  const [proviene, setProviene] = useState('')
  const [telContacto, setTelContacto] = useState('')
  const [emailContacto, setEmailContacto] = useState('')
  const [comentario, setComentario] = useState('')
  const [tipoAudiencia, setTipoAudiencia] = useState('')
  const [fechaDocumento, setFechaDocumento] = useState('')
  const [refDocumento, setRefDocumento] = useState('')
  const [remitente, setRemitente] = useState('')
  const [destinatario, setDestinatario] = useState('')
  const [asunto, setAsunto] = useState('')
  const [tipoCorr, setTipoCorr] = useState('')

  const [busy, setBusy] = useState(false)
  /** Cierra la carrera del doble clic: setBusy es asíncrono. */
  const envioRef = useRef(false)
  const envioGen = useRef(0)
  const [msg, setMsg] = useState<string | null>(null)
  /** Tono explícito del aviso — no deducirlo del texto. */
  const [msgTono, setMsgTono] = useState<'ok' | 'warn'>('warn')

  function avisoOk(texto: string) {
    setMsgTono('ok')
    setMsg(texto)
  }

  function avisoWarn(texto: string) {
    setMsgTono('warn')
    setMsg(texto)
  }

  function ocuparEnvio(): boolean {
    if (envioRef.current) return false
    envioRef.current = true
    envioGen.current += 1
    setBusy(true)
    return true
  }

  function liberarEnvio(gen?: number) {
    if (gen !== undefined && envioGen.current !== gen) return
    envioRef.current = false
    setBusy(false)
  }

  function anunciarBusqueda(r: ResultadoBusquedaCiudadano, etiquetaDoc: string) {
    if (r.avisoPadron) {
      const extra = r.ciudadano
        ? ` Hay datos en el espejo (${r.ciudadano.keyAtus}); verifique antes de guardar.`
        : ' Tampoco hay ficha en el espejo. No registre al visitante como nuevo hasta que el padrón responda.'
      avisoWarn(r.avisoPadron + extra)
      return
    }
    if (r.ciudadano && r.fuente === 'espejo') {
      avisoWarn(
        `Encontrado en espejo ATUS · ${r.ciudadano.keyAtus}. Verifique nombres/apellidos, complete sexo y guarde.`
      )
      return
    }
    if (r.ciudadano) {
      avisoOk(`Identificado en padrón · ${r.ciudadano.nombreCompleto}`)
      return
    }
    avisoWarn(
      `El documento ${etiquetaDoc} no existe. Complete y guarde los datos del visitante.`
    )
  }
  const ambitoVinculo: AmbitoVinculo = integradoEnVentanilla ? 'ventanilla' : 'atus'

  /** Persiste el vínculo del visitante identificado (sobrevive a recargar y cambiar de pantalla). */
  function persistirVinculo(r: ResultadoBusquedaCiudadano, turnoId: string | undefined) {
    if (!r.ciudadano || r.fuente === 'ninguno' || !r.ciudadano.tipoDoc || !r.ciudadano.docNorm) return
    recordarVinculo(ambitoVinculo, {
      keyAtus: r.ciudadano.keyAtus,
      tipoDoc: r.ciudadano.tipoDoc as TipoDocumentoAtus,
      docNorm: r.ciudadano.docNorm,
      fuente: r.fuente,
      enAtus: r.ciudadano.origen === 'ATUS_LEGACY',
      turnoId,
    })
  }

  const [comprobante, setComprobante] = useState<ComprobanteAtus | null>(null)
  /** Conserva el turnoId aunque se cierre el comprobante para vincular la bitácora. */
  const [ultimoTurnoId, setUltimoTurnoId] = useState<string | undefined>()

  const { oferta, loading: ofertaLoading, error: ofertaError } = useOfertaSede(sedeId)
  const servicios = useMemo(
    () => oferta.filter((s) => !/registro\s*(de\s*)?usuario/i.test(s.nombre)),
    [oferta]
  )

  useEffect(() => {
    void fetchListasMaestras()
      .then(setListas)
      .catch(() => setListas([]))
  }, [])

  useEffect(() => {
    if (
      sedeIdInicial &&
      ((!sedeId && !integradoEnVentanilla) || (integradoEnVentanilla && sedeId !== sedeIdInicial))
    ) {
      setSedeId(sedeIdInicial)
    }
  }, [sedeIdInicial, sedeId, setSedeId, integradoEnVentanilla])

  // Al llamar un turno REG: coloca el documento y consulta padrón/espejo automáticamente.
  // Sin documento en el turno (o sin turno): restaura el visitante ya vinculado en esta pestaña.
  useEffect(() => {
    const turnoId = turno?.turnoId
    const vinculo = leerVinculo(ambitoVinculo)
    if (!turno && (numero.trim() || ciudadano || !vinculoAplica(vinculo, undefined))) return
    let cancelled = false
    const tipoTurno = (turno?.ciudadanoTipoDoc as TipoDocumentoAtus | undefined) || 'DUI-'
    const docTurno = turno ? turno.ciudadanoDocNorm || turno.ciudadanoDui || '' : ''
    const keyTurno = turno?.ciudadanoKeyAtus || ''
    const usarVinculo = !keyTurno && !docTurno && vinculoAplica(vinculo, turnoId)
    const tipo = usarVinculo && vinculo ? vinculo.tipoDoc : tipoTurno
    const docNorm = usarVinculo && vinculo ? vinculo.docNorm : docTurno
    const keyConsulta = usarVinculo && vinculo ? vinculo.keyAtus : keyTurno
    setTipoDoc(tipo)
    setNumero(docNorm)

    if (turno?.ciudadanoNombre) {
      const partes = partirNombreParaFormulario(turno.ciudadanoNombre)
      setNombres(partes.nombres)
      setApellidos(partes.apellidos)
    }

    if (turno && !keyConsulta && !docNorm) {
      setCiudadano(null)
      setBuscado(false)
      setOrigenBusqueda(null)
      avisoWarn(`El turno ${turno.codigo} no contiene documento. Ingréselo para buscar o registrar.`)
      return
    }

    const gen = ++envioGen.current
    envioRef.current = true
    setBusy(true)
    avisoWarn(usarVinculo || !turno ? 'Recuperando visitante vinculado…' : 'Consultando documento del turno…')
    void buscarCiudadano(keyConsulta ? { keyAtus: keyConsulta } : { tipoDoc: tipo, numero: docNorm })
      .then((r) => {
        if (cancelled) return
        setBuscado(true)
        setAvisoReglas(r.avisoPadron || null)
        if (r.ciudadano) {
          aplicarCiudadano(r.ciudadano)
          setOrigenBusqueda(r.fuente === 'espejo' ? 'espejo' : 'padron')
          persistirVinculo(r, turnoId)
        } else {
          setCiudadano(null)
          setOrigenBusqueda(null)
        }
        anunciarBusqueda(r, docNorm || keyConsulta || '')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setBuscado(true)
        setCiudadano(null)
        setOrigenBusqueda(null)
        avisoWarn(err instanceof Error ? err.message : 'No se pudo consultar el documento del turno')
      })
      .finally(() => {
        if (!cancelled) liberarEnvio(gen)
      })

    return () => {
      cancelled = true
      if (envioGen.current === gen) {
        envioRef.current = false
        setBusy(false)
      }
    }
    // Solo al cambiar de turno: incluir `turno` re-consultaría en cada refresco del snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turno?.turnoId])

  const tramites = useMemo(() => listasPorCategoria(listas, 'LIST_TRAM'), [listas])
  const direcciones = useMemo(() => listasPorCategoria(listas, 'LIST_DIREC'), [listas])
  const audiencias = useMemo(() => listasPorCategoria(listas, 'LIST_AUDI'), [listas])
  const tiposCorr = useMemo(() => listasPorCategoria(listas, 'TIPO_CORR'), [listas])
  const sexos = useMemo(() => {
    const fromDb = listasPorCategoria(listas, 'SEXO')
    if (fromDb.length > 0) return fromDb
    // Fallback hasta que corra seed:atus-listas
    return [
      { codCategoria: 'SEXO', categoria: 'SEXO', codLista: 'H', lista: 'HOMBRE', orden: 1, activo: true },
      { codCategoria: 'SEXO', categoria: 'SEXO', codLista: 'M', lista: 'MUJER', orden: 2, activo: true },
    ] as ListaMaestraDoc[]
  }, [listas])
  const caracteristicas = useMemo(() => listasPorCategoria(listas, 'CARACTERISTICA'), [listas])
  const estadosCivil = useMemo(() => {
    const fromDb = listasPorCategoria(listas, 'ESTADO_CIVIL')
    return fromDb.length > 0 ? fromDb : [...ESTADOS_CIVIL_FALLBACK]
  }, [listas])
  const geoGrupos = useMemo(
    () => agruparDistritosCc(distritosCcDesdeListas(listas)),
    [listas],
  )
  const municipiosGeo = useMemo(() => {
    const g = geoGrupos.find((x) => x.departamento === departamento)
    return g?.municipios || []
  }, [geoGrupos, departamento])
  const distritosGeo = useMemo(() => {
    const m = municipiosGeo.find((x) => x.municipio === municipio)
    return m?.distritos || []
  }, [municipiosGeo, municipio])

  const tramite = tramites.find((t) => t.codLista === tramiteCod)
  const valorExtra = (tramite?.valorExtra || '').toUpperCase()
  const requiereSeleccionDir = !tramite?.direccionVinculada
  const comOblig = comentarioObligatorio(tramiteCod)

  useEffect(() => {
    if (!tramite) return
    if (tramite.direccionVinculada) {
      setOficinaCod(tramite.direccionVinculada)
    } else {
      setOficinaCod('')
    }
    if (valorExtra !== 'AUDIENCIA') setTipoAudiencia('')
    if (valorExtra !== 'CORRESPONDENCIA') {
      setFechaDocumento('')
      setRefDocumento('')
      setRemitente('')
      setDestinatario('')
      setAsunto('')
      setTipoCorr('')
    }
    // `tramite` se recalcula en cada render; las deps son sus campos relevantes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tramiteCod, tramite?.direccionVinculada, valorExtra])

  function aplicarCiudadano(c: CiudadanoDoc) {
    setCiudadano(c)
    setTipoDoc((c.tipoDoc as TipoDocumentoAtus) || 'DUI-')
    setNumero(c.docNorm)
    setNombres(c.nombres)
    setApellidos(c.apellidos)
    setSexo(c.sexo || '')
    setTelefono(c.telefono || '')
    setCorreo(c.correo || '')
    setCaracteristica(c.caracteristica || 'NINGUNA')
    setPaisId(c.paisId || '')
    setFechaNacimiento(c.fechaNacimiento || '')
    setEstadoCivil(c.estadoCivil || '')
    setDepartamento(c.departamento || '')
    setMunicipio(c.municipio || '')
    setDistrito(c.distrito || '')
    setGeoId(c.geoId || '')
    setDireccion(c.direccion || '')
    setAreaServicio(c.areaServicio || '')
    setTelContacto(c.telefono || '')
    setEmailContacto(c.correo || '')
    if (
      c.fechaNacimiento ||
      c.estadoCivil ||
      c.departamento ||
      c.direccion ||
      c.areaServicio
    ) {
      setDatosAdicionalesAbiertos(true)
    }
  }

  function limpiarVisitante() {
    olvidarVinculo(ambitoVinculo)
    setCiudadano(null)
    setBuscado(false)
    setOrigenBusqueda(null)
    setAvisoReglas(null)
    setNumero('')
    setNombres('')
    setApellidos('')
    setSexo('')
    setTelefono('')
    setCorreo('')
    setCaracteristica('NINGUNA')
    setPaisId('')
    setFechaNacimiento('')
    setEstadoCivil('')
    setDepartamento('')
    setMunicipio('')
    setDistrito('')
    setGeoId('')
    setDireccion('')
    setAreaServicio('')
    setDatosAdicionalesAbiertos(false)
    setTicketCorreccion('')
    setMsg(null)
  }

  function siguienteVisitante() {
    onComprobanteVisible?.(false)
    setComprobante(null)
    setUltimoTurnoId(undefined)
    limpiarVisitante()
    setTramiteCod('')
    setProviene('')
    setComentario('')
    setTipoAudiencia('')
    setFechaDocumento('')
    setRefDocumento('')
    setRemitente('')
    setDestinatario('')
    setAsunto('')
    setTipoCorr('')
    setPrioridad(false)
    setPestana('atencion')
  }

  function solicitarColectivo(activar: boolean) {
    if (activar) {
      setColectivoModal(true)
      return
    }
    setColectivo(false)
    setPoolColectivo([])
  }

  function confirmarColectivo() {
    setColectivo(true)
    setColectivoModal(false)
    avisoOk(
      'Ticket colectivo activo. El primer DUI que agregue será el representante (máx. 40).'
    )
  }

  async function buscar() {
    if (!ocuparEnvio()) return
    setMsg(null)
    setBuscado(false)
    setOrigenBusqueda(null)
    try {
      if (!numero.trim()) {
        avisoWarn('Ingrese el número de documento')
        return
      }
      const docNorm = normalizarNumeroDocumento(tipoDoc, numero)
      if (!numeroDocumentoValido(tipoDoc, docNorm)) {
        avisoWarn('Número de documento inválido para el tipo seleccionado')
        return
      }

      const result = await buscarCiudadano({ tipoDoc, numero })
      setBuscado(true)
      setAvisoReglas(result.avisoPadron || null)
      if (result.ciudadano) {
        aplicarCiudadano(result.ciudadano)
        setOrigenBusqueda(result.fuente === 'espejo' ? 'espejo' : 'padron')
        persistirVinculo(result, turno?.turnoId)
      } else if (!result.avisoPadron) {
        setCiudadano(null)
        setNombres('')
        setApellidos('')
        setSexo('')
        setTelefono('')
        setCorreo('')
        setCaracteristica('NINGUNA')
        setOrigenBusqueda(null)
      } else {
        setCiudadano(null)
        setOrigenBusqueda(null)
      }
      if (!result.ciudadano && !result.avisoPadron) {
        avisoWarn('No existe en el padrón ni en el espejo. Complete los datos para registrarlo.')
      } else {
        anunciarBusqueda(result, docNorm)
      }
    } catch (err: unknown) {
      setBuscado(true)
      setCiudadano(null)
      setOrigenBusqueda(null)
      avisoWarn(err instanceof Error ? err.message : 'Error al buscar')
    } finally {
      liberarEnvio()
    }
  }

  async function asegurarCiudadano(): Promise<CiudadanoDoc> {
    if (!canWrite) throw new Error('Sin permiso de escritura')
    if (tipoDoc !== 'DUI-' && !paisId.trim()) throw new Error('Seleccione el país')
    if (ciudadano && origenBusqueda === 'padron' && !puedeModificarFicha) {
      const mismosNombres = ciudadano.nombres === nombres.trim().toUpperCase()
      const mismosApellidos = ciudadano.apellidos === apellidos.trim().toUpperCase()
      if (!mismosNombres || !mismosApellidos) {
        throw new Error(
          'No puede cambiar nombres o apellidos ya guardados. Pida la corrección a un supervisor.'
        )
      }
    }
    return upsertCiudadano(
      {
        tipoDoc,
        numero,
        nombres,
        apellidos,
        sexo: sexo || undefined,
        telefono: telefono || undefined,
        correo: correo || undefined,
        caracteristica: caracteristica || undefined,
        paisId: tipoDoc === 'DUI-' ? undefined : paisId,
        fechaNacimiento: fechaNacimiento || undefined,
        estadoCivil: estadoCivil || undefined,
        departamento: departamento || undefined,
        municipio: municipio || undefined,
        distrito: distrito || undefined,
        geoId: geoId || undefined,
        direccion: direccion || undefined,
        areaServicio: areaServicio || undefined,
        vinculadoAtus: ciudadano?.origen === 'ATUS_LEGACY',
      },
      {
        email: currentEmail,
        uid: currentUid,
        ticket: ticketCorreccion || undefined,
      }
    )
  }

  /** Mínimo para guardar ficha: documento + nombres + apellidos + sexo. */
  const datosVisitanteMinimos = Boolean(
    numero.trim() &&
      nombres.trim() &&
      apellidos.trim() &&
      String(sexo || '').trim() &&
      (tipoDoc === 'DUI-' || paisId.trim())
  )
  /** Ficha en padrón + documento; campos restantes se validan por servicio. */
  const visitanteListo = Boolean(
    ciudadano &&
      origenBusqueda === 'padron' &&
      numero.trim() &&
      nombres.trim() &&
      String(sexo || '').trim()
  )

  const puedeGestionColectiva = Boolean(
    colectivo &&
      visitanteListo &&
      ciudadano &&
      tipoDoc === 'DUI-' &&
      poolColectivo.length < 40 &&
      !poolColectivo.some((p) => p.keyAtus === ciudadano.keyAtus)
  )

  function agregarGestionColectiva() {
    if (!colectivo) {
      avisoWarn('Active primero el switch «Ticket colectivo»')
      return
    }
    if (!visitanteListo || !ciudadano) {
      avisoWarn('Identifique y guarde el visitante en ATUS antes de agregarlo al pool')
      return
    }
    if (tipoDoc !== 'DUI-') {
      avisoWarn('La atención colectiva solo admite DUI')
      return
    }
    if (poolColectivo.length >= 40) {
      avisoWarn('Máximo 40 DUIs por grupo')
      return
    }
    if (poolColectivo.some((p) => p.keyAtus === ciudadano.keyAtus)) {
      avisoWarn(`${ciudadano.nombreCompleto} ya está en el pool`)
      return
    }
    const esRep = poolColectivo.length === 0
    setPoolColectivo((prev) => [
      ...prev,
      {
        keyAtus: ciudadano.keyAtus,
        docNorm: ciudadano.docNorm,
        nombreCompleto: ciudadano.nombreCompleto,
        fuente: 'padron',
        esRepresentante: esRep,
      },
    ])
    avisoOk(
      esRep
        ? `Representante agregado: ${ciudadano.nombreCompleto}. Continúe con los demás DUIs.`
        : `Agregado al pool: ${ciudadano.nombreCompleto} (${poolColectivo.length + 1}/40)`
    )
    limpiarVisitante()
  }

  const datosFormVisitante = useMemo(
    () => ({
      documento: numero,
      nombres,
      apellidos,
      sexo,
    }),
    [numero, nombres, apellidos, sexo]
  )

  /** Qué le falta al agente para poder usar la botonera. */
  const pendienteVisitante = useMemo(() => {
    if (visitanteListo) return null
    const faltan: string[] = []
    if (!numero.trim()) faltan.push('documento')
    if (!nombres.trim()) faltan.push('nombres')
    if (!apellidos.trim()) faltan.push('apellidos')
    if (!String(sexo || '').trim()) faltan.push('sexo')
    if (faltan.length) {
      return `Complete ${faltan.join(', ')} y pulse «Guardar datos del visitante» para habilitar los servicios.`
    }
    return 'Pulse «Guardar datos del visitante» para habilitar los servicios.'
  }, [visitanteListo, numero, nombres, apellidos, sexo])

  /** Qué le falta para poder emitir el turno / registrar la gestión. */
  const pendienteGestion = useMemo(() => {
    if (!visitanteListo) return pendienteVisitante
    if (!tramiteCod) return 'Seleccione el trámite para guardar la bitácora.'
    return null
  }, [visitanteListo, pendienteVisitante, tramiteCod])

  function mensajeErrorFirestore(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err || '')
    if (/Unsupported field value:\s*undefined/i.test(raw)) {
      return 'Hay un campo vacío en el turno. Recargá Ventanilla e intentá de nuevo.'
    }
    if (/permission-denied|Missing or insufficient permissions/i.test(raw)) {
      return (
        'Firestore rechazó la escritura (ciudadanos, gestiones o métricas). ' +
        'Desplegá las rules: Actions → «Deploy SIAC — Firestore rules/indexes (manual)» → Run workflow.'
      )
    }
    return raw || 'No se pudieron guardar los datos'
  }

  /** Guarda únicamente la ficha personal (`ciudadanos` + versión + espejo). */
  async function guardarDatosVisitante() {
    setMsg(null)
    if (!datosVisitanteMinimos) {
      avisoWarn('Complete documento, nombres, apellidos y sexo')
      return
    }
    const docNormPrev = normalizarNumeroDocumento(tipoDoc, numero)
    if (!numeroDocumentoValido(tipoDoc, docNormPrev)) {
      avisoWarn('Número de documento inválido para el tipo seleccionado')
      return
    }
    if (!ocuparEnvio()) return
    try {
      // Si aún no buscaron, marcamos buscado para no bloquear el alta manual.
      setBuscado(true)
      const civ = await asegurarCiudadano()
      setCiudadano(civ)
      setOrigenBusqueda('padron')
      persistirVinculo({ ciudadano: civ, fuente: 'padron' }, turno?.turnoId)
      if (colectivo) {
        avisoOk(
          `Visitante guardado: ${civ.nombreCompleto}. Pulse «Gestión colectiva» para agregarlo al pool.`
        )
      } else {
        avisoOk(
          `Visitante guardado: ${civ.nombreCompleto} (${civ.keyAtus}). Ya puede elegir el servicio en la pestaña Atención.`
        )
        setPestana('atencion')
      }
    } catch (err: unknown) {
      avisoWarn(mensajeErrorFirestore(err))
    } finally {
      liberarEnvio()
    }
  }

  async function resolverTurno(
    civ: CiudadanoDoc,
    servicio: ServicioDisponible
  ): Promise<ComprobanteAtus> {
    // El ticket del kiosco puede venir anónimo: al reencolar le adjuntamos la identidad.
    const identidad = {
      ciudadanoNombre: civ.nombreCompleto,
      ciudadanoTipoDoc: civ.tipoDoc,
      ciudadanoDocNorm: civ.docNorm,
      ciudadanoKeyAtus: civ.keyAtus,
      ciudadanoDui: civ.tipoDoc === 'DUI-' ? civ.docNorm : undefined,
    }

    const base = {
      servicioNombre: servicio.nombre,
      colaNombre: servicio.cola.nombre,
      keyAtus: civ.keyAtus,
      nombre: civ.nombreCompleto,
      zonaLabel: servicio.cola.zonaLabel,
      edificio: servicio.cola.edificio,
      nivel: servicio.cola.nivel,
    }

    // Si hay turno en mano (REG) → reencolar (conserva el número)
    if (turno?.turnoId) {
      const t = await reencolarTurno(turno.turnoId, servicio.cola.colaId, identidad, {
        uid: currentUid,
        email: currentEmail,
      })
      return {
        ...base,
        codigo: t.codigo,
        turnoId: t.turnoId,
        reencolado: true,
        personasAntes: 0,
        zonaLabel: t.zonaLabel || base.zonaLabel,
        edificio: t.edificio || base.edificio,
        nivel: t.nivel || base.nivel,
      }
    }

    // Buscar turno REG activo del mismo keyAtus hoy (kiosco ya emitió)
    if (sedeId) {
      const fecha = fechaOperativa()
      const colasUnicas = Array.from(new Set(oferta.map((s) => s.cola.colaId)))
      for (const colaId of colasUnicas) {
        const delDia = await fetchTurnosDelDia(sedeId, colaId, fecha)
        const candidato = delDia.find(
          (t) =>
            t.ciudadanoKeyAtus === civ.keyAtus &&
            (t.estado === 'ESPERA' || t.estado === 'LLAMADO' || t.estado === 'ATENDIENDO') &&
            (t.requiereRegistro || /REG|RU/i.test(t.colaId))
        )
        if (candidato) {
          const t = await reencolarTurno(candidato.turnoId, servicio.cola.colaId, identidad, {
            uid: currentUid,
            email: currentEmail,
          })
          return {
            ...base,
            codigo: t.codigo,
            turnoId: t.turnoId,
            reencolado: true,
            personasAntes: 0,
            zonaLabel: t.zonaLabel || base.zonaLabel,
            edificio: t.edificio || base.edificio,
            nivel: t.nivel || base.nivel,
          }
        }
      }
    }

    // Sin ticket previo → crear turno nuevo (igual que el kiosco)
    const emitido: TurnoEmitido = await crearTurno({
      sedeId,
      colaId: servicio.cola.colaId,
      servicioId: servicio.servicioId,
      prefijo: servicio.cola.prefijoTicket || servicio.cola.codigo,
      prioridad,
      edificio: servicio.cola.edificio,
      nivel: servicio.cola.nivel,
      zonaLabel: servicio.cola.zonaLabel,
      ciudadanoNombre: civ.nombreCompleto,
      ciudadanoDui: civ.tipoDoc === 'DUI-' ? civ.docNorm : undefined,
      ciudadanoTipoDoc: civ.tipoDoc,
      ciudadanoDocNorm: civ.docNorm,
      ciudadanoKeyAtus: civ.keyAtus,
      requiereRegistro: false,
      duiVerificado: true,
    })
    return {
      ...base,
      codigo: emitido.turno.codigo,
      turnoId: emitido.turno.turnoId,
      reencolado: false,
      personasAntes: Math.max(0, emitido.estado.espera.length - 1),
      zonaLabel: emitido.turno.zonaLabel || base.zonaLabel,
      edificio: emitido.turno.edificio || base.edificio,
      nivel: emitido.turno.nivel || base.nivel,
    }
  }

  /** Un clic en el servicio = emitir/reencolar (mismo patrón del kiosco). */
  async function asignarServicio(servicio: ServicioDisponible) {
    if (!sedeId) {
      avisoWarn('Seleccione sede')
      return
    }
    if (!ciudadano || origenBusqueda !== 'padron') {
      avisoWarn('Guarde primero los datos del visitante')
      return
    }
    const faltan = faltantesVisitante(datosFormVisitante, servicio.camposRequeridos)
    if (faltan.length) {
      avisoWarn(
        `${etiquetaCamposFaltantes(faltan)} para el servicio «${servicio.nombre}».`
      )
      return
    }

    if (!ocuparEnvio()) return
    setMsg(null)
    try {
      const civ = await asegurarCiudadano()
      setCiudadano(civ)
      const comp = await resolverTurno(civ, servicio)
      setComprobante(comp)
      setUltimoTurnoId(comp.turnoId)
      onComprobanteVisible?.(true)
      const puente = resolverTramiteParaServicio(servicio, listas)
      if (puente) {
        setTramiteCod(puente.tramiteCod)
      }
      avisoOk(
        comp.reencolado
          ? `Reencolado ${comp.codigo} → ${comp.colaNombre}. Informe este número al visitante.`
          : `Turno ${comp.codigo} emitido. Informe este número al visitante.`
      )
      onResuelto?.({ turnoId: comp.turnoId, keyAtus: comp.keyAtus, tipo: 'servicio' })
    } catch (err: unknown) {
      avisoWarn(mensajeErrorFirestore(err))
    } finally {
      liberarEnvio()
    }
  }

  /** Solo bitácora (pestaña Visitante). El turno ya se emite al tocar el servicio. */
  async function guardarGestion() {
    if (!tramiteCod) {
      avisoWarn('Seleccione trámite')
      return
    }
    if (!ciudadano || origenBusqueda !== 'padron') {
      avisoWarn('Guarde primero los datos del visitante')
      return
    }
    if (!currentEmail?.trim()) {
      avisoWarn('No hay sesión de agente. Vuelva a entrar antes de guardar la gestión.')
      return
    }
    if (!ocuparEnvio()) return

    setMsg(null)
    try {
      const civ = ciudadano
      const dir = direcciones.find((d) => d.codLista === oficinaCod)
      const audi = audiencias.find((a) => a.codLista === tipoAudiencia)
      const tc = tiposCorr.find((c) => c.codLista === tipoCorr)

      const gestion = await registrarGestion({
        keyAtus: civ.keyAtus,
        tramiteCod,
        tramiteNombre: tramite?.lista || tramiteCod,
        valorExtra,
        oficinaCod: oficinaCod || undefined,
        oficinaNombre: dir?.lista,
        unidadId: dir?.unidadId,
        proviene,
        telefonoContacto: telContacto || telefono,
        emailContacto: emailContacto || correo,
        comentario,
        tipoAudienciaCod: tipoAudiencia || undefined,
        tipoAudienciaNombre: audi?.lista,
        fechaDocumento: fechaDocumento || undefined,
        referenciaDocumento: refDocumento || undefined,
        remitente: remitente || undefined,
        destinatario: destinatario || undefined,
        asunto: asunto || undefined,
        tipoCorrespondenciaCod: tipoCorr || undefined,
        tipoCorrespondenciaNombre: tc?.lista,
        turnoId: ultimoTurnoId || turno?.turnoId,
        casoId: turno?.casoId,
        sedeId,
        agenteEmail: currentEmail.trim(),
      })

      avisoOk(`Gestión registrada · ${gestion.gestionId}`)
      onResuelto?.({
        turnoId: ultimoTurnoId || turno?.turnoId,
        keyAtus: civ.keyAtus,
        gestionId: gestion.gestionId,
        tipo: 'gestion',
      })
    } catch (err: unknown) {
      avisoWarn(mensajeErrorFirestore(err))
    } finally {
      liberarEnvio()
    }
  }

  const keyPreview = useMemo(() => {
    try {
      if (!numero.trim()) return ''
      const n = normalizarNumeroDocumento(tipoDoc, numero)
      if (!numeroDocumentoValido(tipoDoc, n)) return ''
      return construirKeyAtus(tipoDoc, n)
    } catch {
      return ''
    }
  }, [tipoDoc, numero])

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between rounded-lg border border-mtps-navy/15 bg-mtps-mist/50 px-3 py-2">
        <h2 className="font-display text-base font-bold text-mtps-navy">ATUS-SIAC</h2>
        <span className="text-xs text-slate-500">Registro y gestión de visitantes</span>
      </header>

      {comprobante ? (
        <section className="rounded-2xl border-2 border-mtps-navy bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
            {comprobante.reencolado ? 'Turno reencolado — informe al visitante' : 'Turno emitido — informe al visitante'}
          </p>
          <p className="my-3 font-display text-6xl font-bold text-mtps-navy">{comprobante.codigo}</p>
          <p className="text-base font-semibold uppercase text-mtps-navy">{comprobante.nombre}</p>
          <p className="mt-1 text-sm text-slate-600">
            {comprobante.servicioNombre} → {comprobante.colaNombre}
          </p>
          {comprobante.zonaLabel || comprobante.edificio ? (
            <p className="mt-2 text-sm text-mtps-ink">
              Diríjase a:{' '}
              <strong>
                {comprobante.zonaLabel ||
                  `Edificio ${comprobante.edificio} · Nivel ${comprobante.nivel}`}
              </strong>
            </p>
          ) : null}
          {!comprobante.reencolado ? (
            <p className="mt-2 text-sm text-slate-600">
              Personas antes: <strong>{comprobante.personasAntes}</strong>
            </p>
          ) : (
            <p className="mt-2 text-sm text-amber-900">
              Conserva el mismo número. Ya está en la cola de destino.
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">Doc. {comprobante.keyAtus}</p>

          <div className="mt-4 flex justify-center">
            <QrConsultaTurno
              turnoId={comprobante.turnoId}
              tamano={120}
              leyenda="Muestre este código al visitante para que siga su turno desde el celular"
            />
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="rounded-xl bg-mtps-navy px-5 py-3 text-sm font-bold text-white hover:bg-mtps-navy-mid"
              onClick={siguienteVisitante}
            >
              Siguiente visitante
            </button>
            <button
              type="button"
              className="rounded-xl border border-mtps-line bg-white px-5 py-3 text-sm font-semibold text-mtps-navy hover:bg-slate-50"
              onClick={() => {
                setComprobante(null)
                setPestana('visitante')
              }}
            >
              Agregar bitácora (opcional)
            </button>
          </div>
        </section>
      ) : null}

      {!comprobante ? (
        <>
      <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-mtps-navy/20 pb-2">
          <h3 className="font-display text-base font-bold text-mtps-navy">Datos del Visitante</h3>
          {!integradoEnVentanilla ? (
            <label className="text-xs">
              <span className="siac-field-label">Sede</span>
              <select id="formularioatussiac-sedeid" name="formularioatussiac-sedeid"
                className="ml-2 rounded border border-slate-300 bg-white px-2 py-1"
                value={sedeId}
                onChange={(e) => setSedeId(e.target.value)}
                disabled={busy || Boolean(turno)}
              >
                <option value="">Seleccione sede</option>
                {sedes.map((s) => (
                  <option key={s.sedeId} value={s.sedeId}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Tipo documento *</span>
            <select id="formularioatussiac-tipodoc" name="formularioatussiac-tipodoc"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              value={tipoDoc}
              onChange={(e) => {
                const siguiente = e.target.value as TipoDocumentoAtus
                setTipoDoc(siguiente)
                if (siguiente === 'DUI-') setPaisId('')
              }}
              disabled={busy}
            >
              {TIPOS_DOCUMENTO_ATUS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Documento de identidad *</span>
            <input id="formularioatussiac-numero" name="formularioatussiac-numero"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              value={numero}
              onChange={(e) => {
                setNumero(e.target.value)
                setBuscado(false)
                setOrigenBusqueda(null)
                setCiudadano(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void buscar()
                }
              }}
              disabled={busy}
              required
              placeholder="Ej. 000000012"
            />
          </label>
          {tipoDoc !== 'DUI-' ? (
            <label className="text-sm sm:col-start-2">
              <span className="siac-field-label">País *</span>
              <select
                id="formularioatussiac-pais"
                name="formularioatussiac-pais"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                value={paisId}
                onChange={(e) => setPaisId(e.target.value)}
                disabled={busy || !canWrite}
              >
                <option value="">Seleccione país</option>
                {tipoDoc === 'DCA-'
                  ? PAISES_CA.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))
                  : PAISES_ISO_ES.map(([id, nombre]) => (
                      <option key={id} value={id}>
                        {nombre}
                      </option>
                    ))}
              </select>
            </label>
          ) : null}
          <label className="text-sm">
            <span className="siac-field-label">Nombres *</span>
            <input id="formularioatussiac-nombres" name="formularioatussiac-nombres"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
              value={nombres}
              onChange={(e) => setNombres(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Apellidos *</span>
            <input id="formularioatussiac-apellidos" name="formularioatussiac-apellidos"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Sexo *</span>
            <select id="formularioatussiac-sexo" name="formularioatussiac-sexo"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              value={sexo}
              onChange={(e) => setSexo(e.target.value)}
              disabled={busy || !canWrite}
            >
              <option value="">—</option>
              {sexos.map((s) => (
                <option key={s.codLista} value={s.codLista}>
                  {s.lista}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Característica (opcional)</span>
            <select id="formularioatussiac-caracteristica" name="formularioatussiac-caracteristica"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              value={caracteristica}
              onChange={(e) => setCaracteristica(e.target.value)}
              disabled={busy || !canWrite}
            >
              {caracteristicas.map((c) => (
                <option key={c.codLista} value={c.codLista}>
                  {c.lista}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Teléfono (opcional)</span>
            <input id="formularioatussiac-telefono" name="formularioatussiac-telefono"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Correo electrónico (opcional)</span>
            <input id="formularioatussiac-correo" name="formularioatussiac-correo"
              type="email"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
        </div>

        <details
          className="mt-3 rounded-lg border border-mtps-line bg-slate-50/80 open:bg-white"
          open={datosAdicionalesAbiertos}
          onToggle={(e) => setDatosAdicionalesAbiertos((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold uppercase tracking-wide text-mtps-navy">
            Datos personales adicionales
            <span className="ml-2 text-[11px] font-normal normal-case tracking-normal text-slate-500">
              (opcional)
            </span>
          </summary>
          <div className="space-y-3 border-t border-mtps-line px-3 py-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="siac-field-label">Fecha de nacimiento</span>
                <input
                  id="formularioatussiac-fechanacimiento"
                  name="formularioatussiac-fechanacimiento"
                  type="date"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={fechaNacimiento}
                  onChange={(e) => setFechaNacimiento(e.target.value)}
                  disabled={busy || !canWrite}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Estado civil</span>
                <select
                  id="formularioatussiac-estadocivil"
                  name="formularioatussiac-estadocivil"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={estadoCivil}
                  onChange={(e) => setEstadoCivil(e.target.value)}
                  disabled={busy || !canWrite}
                >
                  <option value="">—</option>
                  {estadosCivil.map((e) => (
                    <option key={e.codLista} value={e.codLista}>
                      {e.lista}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-sm">
                <span className="siac-field-label">Departamento</span>
                <select
                  id="formularioatussiac-departamento"
                  name="formularioatussiac-departamento"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={departamento}
                  onChange={(e) => {
                    setDepartamento(e.target.value)
                    setMunicipio('')
                    setDistrito('')
                    setGeoId('')
                  }}
                  disabled={busy || !canWrite}
                >
                  <option value="">—</option>
                  {geoGrupos.map((g) => (
                    <option key={g.departamento} value={g.departamento}>
                      {g.departamento}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Municipio</span>
                <select
                  id="formularioatussiac-municipio"
                  name="formularioatussiac-municipio"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={municipio}
                  onChange={(e) => {
                    setMunicipio(e.target.value)
                    setDistrito('')
                    setGeoId('')
                  }}
                  disabled={busy || !canWrite || !departamento}
                >
                  <option value="">—</option>
                  {municipiosGeo.map((m) => (
                    <option key={m.municipio} value={m.municipio}>
                      {m.municipio}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Distrito</span>
                <select
                  id="formularioatussiac-distrito"
                  name="formularioatussiac-distrito"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={distrito}
                  onChange={(e) => {
                    const nombre = e.target.value
                    setDistrito(nombre)
                    const hit = distritosGeo.find((d) => d.distrito === nombre)
                    setGeoId(hit?.geoId || '')
                  }}
                  disabled={busy || !canWrite || !municipio}
                >
                  <option value="">—</option>
                  {distritosGeo.map((d) => (
                    <option key={d.codLista || d.distrito} value={d.distrito}>
                      {d.distrito}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="siac-field-label">Dirección</span>
                <input
                  id="formularioatussiac-direccion"
                  name="formularioatussiac-direccion"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  disabled={busy || !canWrite}
                  maxLength={200}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Área servicio</span>
                <input
                  id="formularioatussiac-areaservicio"
                  name="formularioatussiac-areaservicio"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={areaServicio}
                  onChange={(e) => setAreaServicio(e.target.value)}
                  disabled={busy || !canWrite}
                  maxLength={120}
                />
              </label>
            </div>
          </div>
        </details>

        {keyPreview ? (
          <p className="mt-2 font-mono text-xs text-slate-500">KEY_ATUS · {keyPreview}</p>
        ) : null}

        {ciudadano && origenBusqueda === 'padron' ? (
          <label className="mt-3 block text-sm">
            <span className="siac-field-label">Ticket de corrección *</span>
            <input
              id="formularioatussiac-ticket"
              name="formularioatussiac-ticket"
              className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 font-mono"
              value={ticketCorreccion}
              onChange={(e) => setTicketCorreccion(e.target.value.toUpperCase())}
              disabled={busy || !canWrite}
              placeholder="SIAC-AAAA-MM-NNNN"
            />
          </label>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-lg border border-mtps-navy px-4 py-2 text-sm font-semibold text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            disabled={busy || !numero.trim()}
            onClick={() => void buscar()}
          >
            {busy ? 'Buscando…' : 'Buscar'}
          </button>
          <button
            type="button"
            className="rounded-lg border border-amber-400 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50"
            disabled={busy}
            onClick={limpiarVisitante}
          >
            Limpiar
          </button>
          <button
            type="button"
            className="rounded-lg bg-mtps-navy px-4 py-2 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy || !canWrite || !datosVisitanteMinimos}
            onClick={() => void guardarDatosVisitante()}
          >
            {ciudadano && origenBusqueda === 'padron'
              ? 'Actualizar datos del visitante'
              : 'Guardar datos del visitante'}
          </button>
          <button
            type="button"
            className="rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-900 disabled:opacity-40"
            disabled={busy || !canWrite || !puedeGestionColectiva}
            title={
              !colectivo
                ? 'Active Ticket colectivo'
                : !visitanteListo
                  ? 'Identifique/guarde el visitante primero'
                  : poolColectivo.some((p) => p.keyAtus === ciudadano?.keyAtus)
                    ? 'Ya está en el pool'
                    : 'Agregar al pool colectivo'
            }
            onClick={agregarGestionColectiva}
          >
            Gestión colectiva
          </button>
          <label className="ml-auto flex cursor-pointer items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-950">
            <input id="formularioatussiac-colectivo" name="formularioatussiac-colectivo"
              type="checkbox"
              className="h-4 w-4 accent-sky-800"
              checked={colectivo}
              onChange={(e) => solicitarColectivo(e.target.checked)}
              disabled={busy || !canWrite}
            />
            Ticket colectivo
            {colectivo && poolColectivo.length > 0 ? (
              <span className="text-[10px] font-normal text-sky-700">({poolColectivo.length}/40)</span>
            ) : null}
          </label>
        </div>

        {buscado && ciudadano && origenBusqueda === 'padron' ? (
          <p className="mt-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-950" role="status">
            Ficha en padrón · {ciudadano.nombreCompleto} ({ciudadano.keyAtus})
            {ciudadano.origen === 'ATUS_LEGACY' ? ' · Vinculado con ATUS' : ''}
          </p>
        ) : null}
        {buscado && ciudadano && origenBusqueda === 'espejo' ? (
          <p className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950" role="status">
            Existe en espejo ATUS · {ciudadano.nombreCompleto} ({ciudadano.keyAtus}). Verifique nombres/apellidos, complete sexo y guarde.
          </p>
        ) : null}
        {avisoReglas ? (
          <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="alert">
            {avisoReglas}
          </p>
        ) : null}
      </section>

      <div className="flex gap-1 rounded-xl border border-mtps-line bg-slate-50 p-1">
        <button
          type="button"
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            pestana === 'atencion' ? 'bg-mtps-navy text-white' : 'text-mtps-navy hover:bg-white'
          }`}
          onClick={() => setPestana('atencion')}
        >
          Atención
        </button>
        <button
          type="button"
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            pestana === 'visitante' ? 'bg-mtps-navy text-white' : 'text-mtps-navy hover:bg-white'
          }`}
          onClick={() => setPestana('visitante')}
        >
          Visitante
        </button>
        <button
          type="button"
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${
            pestana === 'historial' ? 'bg-mtps-navy text-white' : 'text-mtps-navy hover:bg-white'
          }`}
          onClick={() => setPestana('historial')}
        >
          Historial
        </button>
      </div>

      {pestana === 'atencion' ? (
        <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-display text-base font-bold text-mtps-navy">Servicios de la sede</h3>
          {colectivo ? (
            <>
              <p className="mb-2 rounded border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
                Modo colectivo activo: identifique cada DUI arriba, pulse «Gestión colectiva» para el pool,
                indique empresa y servicio, y emita el grupo.
              </p>
              <AtencionColectivaPanel
                sedeId={sedeId}
                servicios={servicios}
                pool={poolColectivo}
                onPoolChange={setPoolColectivo}
                canWrite={canWrite}
                busy={busy}
                onBusy={setBusy}
                onOk={avisoOk}
                onWarn={avisoWarn}
                onEmitido={() => setPoolColectivo([])}
              />
            </>
          ) : !visitanteListo ? (
            <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              {pendienteVisitante}
            </p>
          ) : (
            <>
              <label className="mb-3 flex items-center gap-2 text-sm">
                <input id="formularioatussiac-prioridad" name="formularioatussiac-prioridad"
                  type="checkbox"
                  checked={prioridad}
                  onChange={(e) => setPrioridad(e.target.checked)}
                  disabled={busy}
                />
                Atención preferencial
              </label>
              <p className="mb-2 text-xs text-slate-500">
                Un toque emite el turno (igual que el kiosco) y muestra el código para informar al visitante.
              </p>
              <BotoneraServicios
                servicios={servicios}
                loading={ofertaLoading}
                error={ofertaError}
                disabled={busy || !canWrite}
                requiereRegistro={false}
                leyendaDirecto={turno ? 'Reencolar a esta cola' : 'Emitir turno a esta cola'}
                onSelect={(s) => void asignarServicio(s)}
              />
              {busy ? <p className="mt-2 text-sm text-slate-500">Generando turno…</p> : null}
            </>
          )}
        </section>
      ) : null}

      {colectivoModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="colectivo-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-mtps-line bg-white p-5 shadow-xl">
            <h3 id="colectivo-modal-title" className="font-display text-lg font-bold text-mtps-navy">
              Ticket colectivo
            </h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
              <li>
                El <strong>primer DUI</strong> que agregue con «Gestión colectiva» será el{' '}
                <strong>representante</strong> del grupo (puede cambiarlo después en el pool).
              </li>
              <li>
                Puede registrar hasta <strong>40 DUIs</strong> por lote.
              </li>
              <li>
                Use el formulario ATUS de arriba para buscar o registrar cada persona; no hay campos
                duplicados.
              </li>
              <li>Al final indique empresa, elija el servicio y emita el grupo.</li>
            </ul>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                onClick={() => setColectivoModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white"
                onClick={confirmarColectivo}
              >
                Entendido, activar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pestana === 'visitante' ? (
        <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-display text-base font-bold text-mtps-navy">Datos de la visita</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Trámite *</span>
              <select id="formularioatussiac-tramitecod" name="formularioatussiac-tramitecod"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                value={tramiteCod}
                onChange={(e) => setTramiteCod(e.target.value)}
                disabled={busy}
              >
                <option value="">Seleccione trámite</option>
                {tramites.map((t) => (
                  <option key={t.codLista} value={t.codLista}>
                    {t.lista}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Oficina / Dirección *</span>
              <select id="formularioatussiac-oficinacod" name="formularioatussiac-oficinacod"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                value={oficinaCod}
                onChange={(e) => setOficinaCod(e.target.value)}
                disabled={busy || !requiereSeleccionDir}
              >
                <option value="">
                  {requiereSeleccionDir ? 'Seleccione dirección' : 'Preseleccionada por trámite'}
                </option>
                {direcciones.map((d) => (
                  <option key={d.codLista} value={d.codLista}>
                    {d.lista}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Proviene</span>
              <input id="formularioatussiac-proviene" name="formularioatussiac-proviene"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                value={proviene}
                onChange={(e) => setProviene(e.target.value)}
                disabled={busy}
                placeholder="Institución / dependencia de origen"
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Teléfono contacto (opcional)</span>
              <input id="formularioatussiac-telcontacto" name="formularioatussiac-telcontacto"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={telContacto}
                onChange={(e) => setTelContacto(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Email contacto (opcional)</span>
              <input id="formularioatussiac-emailcontacto" name="formularioatussiac-emailcontacto"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={emailContacto}
                onChange={(e) => setEmailContacto(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">
                Comentario {comOblig ? '*' : '(opcional en visitas de cola)'}
              </span>
              <textarea id="formularioatussiac-comentario" name="formularioatussiac-comentario"
                className="min-h-[5rem] w-full rounded-lg border border-slate-300 px-3 py-2"
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                disabled={busy}
                required={comOblig}
              />
            </label>

            {valorExtra === 'AUDIENCIA' ? (
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Tipo de audiencia *</span>
                <select id="formularioatussiac-tipoaudiencia" name="formularioatussiac-tipoaudiencia"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  value={tipoAudiencia}
                  onChange={(e) => setTipoAudiencia(e.target.value)}
                  disabled={busy}
                >
                  <option value="">Seleccione</option>
                  {audiencias.map((a) => (
                    <option key={a.codLista} value={a.codLista}>
                      {a.lista}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {valorExtra === 'CORRESPONDENCIA' ? (
              <div className="siac-form-panel sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <p className="siac-field-label sm:col-span-2">Detalles de correspondencia</p>
                <label className="text-sm">
                  <span className="siac-field-label">Fecha documento</span>
                  <input id="formularioatussiac-fechadocumento" name="formularioatussiac-fechadocumento"
                    type="date"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={fechaDocumento}
                    onChange={(e) => setFechaDocumento(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  <span className="siac-field-label">Referencia</span>
                  <input id="formularioatussiac-refdocumento" name="formularioatussiac-refdocumento"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={refDocumento}
                    onChange={(e) => setRefDocumento(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  <span className="siac-field-label">Remitente *</span>
                  <input id="formularioatussiac-remitente" name="formularioatussiac-remitente"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                    value={remitente}
                    onChange={(e) => setRemitente(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  <span className="siac-field-label">Destinatario *</span>
                  <input id="formularioatussiac-destinatario" name="formularioatussiac-destinatario"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                    value={destinatario}
                    onChange={(e) => setDestinatario(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm sm:col-span-2">
                  <span className="siac-field-label">Asunto *</span>
                  <input id="formularioatussiac-asunto" name="formularioatussiac-asunto"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                    value={asunto}
                    onChange={(e) => setAsunto(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm sm:col-span-2">
                  <span className="siac-field-label">Tipo correspondencia *</span>
                  <select id="formularioatussiac-tipocorr" name="formularioatussiac-tipocorr"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    value={tipoCorr}
                    onChange={(e) => setTipoCorr(e.target.value)}
                    disabled={busy}
                  >
                    <option value="">Seleccione</option>
                    {tiposCorr.map((c) => (
                      <option key={c.codLista} value={c.codLista}>
                        {c.lista}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="mt-4 w-full rounded-xl bg-mtps-navy px-4 py-3 text-sm font-bold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            disabled={busy || !canWrite || !visitanteListo || !tramiteCod}
            onClick={() => void guardarGestion()}
          >
            {busy ? 'Procesando…' : 'Guardar gestión de visitante'}
          </button>
          {pendienteGestion ? (
            <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              {pendienteGestion}
            </p>
          ) : null}
        </section>
      ) : null}

      {pestana === 'historial' ? (
        <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
          <h3 className="mb-1 font-display text-base font-bold text-mtps-navy">
            Historial del ciudadano
          </h3>
          <p className="mb-3 text-xs text-slate-500">
            Gestiones de ATUS y de SIAC (turnos, gestiones y casos) del mismo documento, de la más reciente a la más antigua.
          </p>
          <TimelineCiudadano
            keyAtus={
              ciudadano?.keyAtus ||
              (numeroDocumentoValido(tipoDoc, numero) ? construirKeyAtus(tipoDoc, numero) : undefined)
            }
          />
        </section>
      ) : null}
        </>
      ) : null}

      {msg ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            msgTono === 'ok'
              ? 'border-emerald-300 bg-emerald-50 font-medium text-emerald-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
          role="status"
        >
          {msg}
        </p>
      ) : null}

    </div>
  )
}
