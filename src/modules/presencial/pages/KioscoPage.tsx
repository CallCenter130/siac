import { useEffect, useMemo, useRef, useState } from 'react'
import { DEVICE_GATE_ENABLED, useIdentity, useUiCopy } from '@/core'
import type { SiacDevice } from '@/types/siac'
import type { ColaState, Turno } from '@/types/turnos'
import { MaintenanceGate, MtpsLogo } from '@/modules/shared-ui'
import { parsearDuiLector } from '../api/duiPdf417'
import { consultarEspejoAtus, ESPEJO_ATUS_ENABLED } from '../api/atusEspejo'
import { crearTurno } from '../api/turnos'
import { SelectorSedeCola } from '../components/SelectorSedeCola'
import { TecladoNumerico } from '../components/TecladoNumerico'
import { BotoneraServicios } from '../components/BotoneraServicios'
import { QrConsultaTurno } from '../components/QrConsultaTurno'
import { useDeviceGate } from '../hooks/useDeviceGate'
import { GeoSedeBloqueo } from '../components/GeoSedeBloqueo'
import { useVerificacionGeoSede } from '../hooks/useVerificacionGeoSede'
import { claveZona, zonaLabelOf } from '@/modules/mantenimiento/lib/tvAnuncio'
import {
  useOfertaSede,
  useSedesActivas,
  useSeleccionRecordada,
  type ServicioDisponible,
} from '../hooks/useCatalogoPresencial'
import { resolverColaRegistro } from '../lib/colaRegistro'
import {
  TIPOS_DOCUMENTO_ATUS,
  construirKeyAtus,
  etiquetaTipoDocumento,
  normalizarNumeroDocumento,
  numeroDocumentoValido,
  pareceDui,
  type TipoDocumentoAtus,
} from '../lib/documentoIdentidad'

const SEGUNDOS_COMPROBANTE = 25
/** Ignora una segunda lectura del mismo documento (lector PDF417 a veces dispara dos veces). */
const MS_ANTIRREBOTE_DOC = 5_000

/**
 * Lookup ATUS Web App (Anyone) — apagado en prod (`VITE_ATUS_LOOKUP_ENABLED=N`).
 * Identificación kiosco: espejo Firestore (`VITE_ATUS_ESPEJO_ENABLED=S`).
 */

function useRelojKiosco() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setAhora(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return {
    hora: ahora.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' }),
    fecha: ahora.toLocaleDateString('es-SV', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
  }
}

/** Vista amigable 00000000-0 cuando el tipo es DUI. */
function formatearDuiVista(raw: string): string {
  const d = raw.replace(/\D/g, '')
  if (!d) return ''
  if (d.length <= 8) return d
  return `${d.slice(0, 8)}-${d.slice(8, 9)}`
}

function filtrarPorAlcance(oferta: ServicioDisponible[], device: SiacDevice | null): ServicioDisponible[] {
  if (!device) return oferta
  const alcance = device.alcanceKiosco || 'SEDE'
  if (alcance === 'ZONA') {
    const zonaDevice = claveZona(device.edificio, device.nivel)
    return oferta.filter((s) => claveZona(s.cola.edificio, s.cola.nivel) === zonaDevice)
  }
  if (alcance === 'COLA') {
    const permitidas = device.colaIds?.length ? device.colaIds : device.colaId ? [device.colaId] : []
    if (!permitidas.length) return []
    return oferta.filter((s) => permitidas.includes(s.cola.colaId))
  }
  return oferta
}

type Ciudadano = {
  tipoDoc: TipoDocumentoAtus
  docNorm: string
  keyAtus: string
  nombre?: string
  /** Miss en espejo o espejo apagado: pasa por REG + colaDestinoId. */
  requiereRegistro: boolean
  duiVerificado: boolean
  /** Resultado espejo: hit implícito si !requiereRegistro; miss/error/disabled si requiereRegistro. */
  espejoMotivo?: 'not_found' | 'error' | 'disabled'
  aviso?: string
}

type Comprobante = { turno: Turno; estado: ColaState; servicioNombre?: string }

export function KioscoPage() {
  const gate = useDeviceGate('KIOSCO')
  const { identity } = useIdentity()
  const { t } = useUiCopy()
  const { hora, fecha } = useRelojKiosco()
  const device = gate.status === 'open' ? gate.device : null
  const docInputRef = useRef<HTMLInputElement>(null)

  const [sedeManual, setSedeManual] = useSeleccionRecordada('kiosco.sede')
  const sedeId = device?.sedeId || (!DEVICE_GATE_ENABLED ? sedeManual : '')

  const { sedes } = useSedesActivas()
  const geo = useVerificacionGeoSede(device?.sedeId, sedes, {
    enabled: Boolean(device?.sedeId),
    modulo: 'KIOSCO',
    deviceCode: device?.deviceCode,
  })
  const { oferta, colas, loading: ofertaLoading, error: ofertaError } = useOfertaSede(sedeId)
  /** Menú público: sin el servicio de registro (ese ticket se emite por rama). */
  const servicios = useMemo(
    () =>
      filtrarPorAlcance(oferta, device).filter(
        (s) => !/registro\s*(de\s*)?usuario/i.test(s.nombre)
      ),
    [oferta, device]
  )
  const colaRegistro = useMemo(() => resolverColaRegistro(colas, oferta), [colas, oferta])

  const sedeNombre = sedes.find((s) => s.sedeId === sedeId)?.nombre || ''
  const ministerio = t('app.ministerio', 'Ministerio de Trabajo y Previsión Social')
  const etiquetaPantalla =
    device?.etiqueta || (sedeNombre ? `Kiosco · ${sedeNombre}` : 'Kiosco')

  const [docRaw, setDocRaw] = useState('')
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus | null>(null)
  /** Usuario forzó «Otro documento» aunque la nomenclatura parezca DUI. */
  const [forzarOtroTipo, setForzarOtroTipo] = useState(false)
  const [errorDoc, setErrorDoc] = useState<string | null>(null)
  const [consultandoEspejo, setConsultandoEspejo] = useState(false)
  const [ciudadano, setCiudadano] = useState<Ciudadano | null>(null)
  const ultimoDoc = useRef<{ key: string; ts: number }>({ key: '', ts: 0 })

  const [prioridad, setPrioridad] = useState(false)
  const [emitiendo, setEmitiendo] = useState(false)
  const [errorEmision, setErrorEmision] = useState<string | null>(null)
  const [comprobante, setComprobante] = useState<Comprobante | null>(null)
  const [restante, setRestante] = useState(SEGUNDOS_COMPROBANTE)

  const esDui = tipoDoc === 'DUI-' || (!forzarOtroTipo && !tipoDoc && pareceDui(docRaw))
  const mostrarBotonesTipo = forzarOtroTipo || (Boolean(docRaw.trim()) && !pareceDui(docRaw) && !tipoDoc)
  const tipoEfectivo: TipoDocumentoAtus | null =
    tipoDoc || (pareceDui(docRaw) && !forzarOtroTipo ? 'DUI-' : null)

  useEffect(() => {
    if (!comprobante) return
    setRestante(SEGUNDOS_COMPROBANTE)
    const id = window.setInterval(() => {
      setRestante((s) => {
        if (s <= 1) {
          setComprobante(null)
          setCiudadano(null)
          setDocRaw('')
          setTipoDoc(null)
          setForzarOtroTipo(false)
          return SEGUNDOS_COMPROBANTE
        }
        return s - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [comprobante])

  useEffect(() => {
    if (sedeId && !ciudadano && !comprobante) {
      docInputRef.current?.focus()
    }
  }, [sedeId, ciudadano, comprobante])

  function reiniciarIdentidad() {
    setCiudadano(null)
    setDocRaw('')
    setTipoDoc(null)
    setForzarOtroTipo(false)
    setErrorDoc(null)
    setErrorEmision(null)
    setConsultandoEspejo(false)
  }

  async function confirmarDocumento() {
    if (consultandoEspejo) return
    const raw = docRaw.trim()
    if (!raw) {
      setErrorDoc(t('kiosco.docVacio', 'Ingresa tu número de documento.'))
      return
    }

    let tipo: TipoDocumentoAtus | null = tipoEfectivo
    let nombre: string | undefined

    // PDF417: si parece DUI, parsear nombres en memoria (no se persisten salvo nombre corto).
    if (pareceDui(raw) && !forzarOtroTipo) {
      const datos = parsearDuiLector(raw)
      tipo = 'DUI-'
      nombre = datos.nombreCompleto
      setDocRaw(datos.dui)
    }

    if (!tipo) {
      setErrorDoc(
        t(
          'kiosco.eligeTipoDoc',
          'Selecciona el tipo de documento (DUI, Residencia, DCA o Pasaporte).'
        )
      )
      setForzarOtroTipo(true)
      return
    }

    const docNorm = normalizarNumeroDocumento(tipo, pareceDui(raw) && tipo === 'DUI-' ? raw : docRaw)
    if (!numeroDocumentoValido(tipo, docNorm)) {
      setErrorDoc(
        tipo === 'DUI-'
          ? t('kiosco.duiInvalido', 'Ingresa un DUI válido de 9 dígitos (con o sin guion).')
          : t('kiosco.docInvalido', 'Ingresa un número de documento válido.')
      )
      return
    }

    const keyAtus = construirKeyAtus(tipo, docNorm)
    const ahora = Date.now()
    if (ultimoDoc.current.key === keyAtus && ahora - ultimoDoc.current.ts < MS_ANTIRREBOTE_DOC) {
      return
    }
    ultimoDoc.current = { key: keyAtus, ts: ahora }

    setTipoDoc(tipo)
    setDocRaw(docNorm)
    setErrorDoc(null)

    // Espejo Firestore: hit → turno directo; miss / error / apagado → REG + destino.
    if (ESPEJO_ATUS_ENABLED) {
      setConsultandoEspejo(true)
      try {
        const espejo = await consultarEspejoAtus(keyAtus)
        if (espejo.encontrado) {
          setCiudadano({
            tipoDoc: tipo,
            docNorm,
            keyAtus,
            nombre: espejo.nombre || nombre,
            requiereRegistro: false,
            duiVerificado: true,
            aviso: t(
              'kiosco.avisoIdentificado',
              'Identificado en ATUS. Elija su trámite: el turno irá directo a esa ventanilla.'
            ),
          })
          return
        }
        const motivo = espejo.motivo || 'not_found'
        setCiudadano({
          tipoDoc: tipo,
          docNorm,
          keyAtus,
          nombre,
          requiereRegistro: true,
          duiVerificado: false,
          espejoMotivo: motivo,
          aviso:
            motivo === 'error'
              ? t(
                  'kiosco.avisoEspejoError',
                  'No se pudo verificar el registro ahora. Elija su trámite: pasará por Registro de Usuario y con el mismo número lo enviarán a la ventanilla correspondiente.'
                )
              : t(
                  'kiosco.avisoTemporalReg',
                  'No aparece registrado en ATUS. Elija su trámite: pasará por Registro de Usuario y con el mismo número lo enviarán a la ventanilla correspondiente.'
                ),
        })
        return
      } finally {
        setConsultandoEspejo(false)
      }
    }

    setCiudadano({
      tipoDoc: tipo,
      docNorm,
      keyAtus,
      nombre,
      requiereRegistro: true,
      duiVerificado: false,
      espejoMotivo: 'disabled',
      aviso: t(
        'kiosco.avisoTemporalReg',
        'Tras elegir su trámite, pasará por Registro de Usuario. Con el mismo número lo enviarán a la ventanilla correspondiente.'
      ),
    })
  }

  async function emitir(servicio: ServicioDisponible) {
    if (emitiendo || !ciudadano) return

    // Temporal / no identificado: siempre cola REG con destino del servicio elegido.
    if (ciudadano.requiereRegistro) {
      if (!colaRegistro) {
        setErrorEmision(
          t(
            'kiosco.sinColaRegistro',
            'No hay cola «Registro de Usuario» en esta sede. Sin ella el kiosco no puede emitir si el ciudadano no está en el espejo ATUS. En Organización → Colas debe existir una cola activa con ese nombre (ej. COLA-SSCENT-RU) y disposición al servicio Registro.'
          )
        )
        return
      }
      const cola = colaRegistro.cola
      const servicioRegId = colaRegistro.servicioId || 'SRV-REG-USUARIO'
      setEmitiendo(true)
      setErrorEmision(null)
      try {
        const dest = servicio.cola
        const resultado = await crearTurno({
          sedeId,
          colaId: cola.colaId,
          servicioId: servicioRegId,
          prefijo: cola.prefijoTicket || cola.codigo,
          prioridad,
          // Zona del trámite destino (no la de REG): ticket y TV recepción orientan al edificio correcto.
          edificio: dest.edificio,
          nivel: dest.nivel,
          zonaLabel: dest.zonaLabel || zonaLabelOf(dest.edificio, dest.nivel) || servicio.nombre,
          ciudadanoNombre: ciudadano.nombre,
          ciudadanoDui: ciudadano.tipoDoc === 'DUI-' ? ciudadano.docNorm : undefined,
          ciudadanoTipoDoc: ciudadano.tipoDoc,
          ciudadanoDocNorm: ciudadano.docNorm,
          ciudadanoKeyAtus: ciudadano.keyAtus,
          requiereRegistro: true,
          duiVerificado: ciudadano.duiVerificado,
          colaDestinoId: servicio.cola.colaId,
          servicioDestinoId: servicio.servicioId,
          origenDeviceCode: device?.deviceCode,
        })
        setComprobante({
          ...resultado,
          servicioNombre: servicio.nombre,
        })
        setPrioridad(false)
      } catch (err: unknown) {
        setErrorEmision(err instanceof Error ? err.message : 'No se pudo emitir el turno')
      } finally {
        setEmitiendo(false)
      }
      return
    }

    // Identificado en espejo ATUS: turno directo a la cola del servicio.
    setEmitiendo(true)
    setErrorEmision(null)
    try {
      const resultado = await crearTurno({
        sedeId,
        colaId: servicio.cola.colaId,
        servicioId: servicio.servicioId,
        prefijo: servicio.cola.prefijoTicket || servicio.cola.codigo,
        prioridad,
        edificio: servicio.cola.edificio,
        nivel: servicio.cola.nivel,
        zonaLabel: servicio.cola.zonaLabel,
        ciudadanoNombre: ciudadano.nombre,
        ciudadanoDui: ciudadano.tipoDoc === 'DUI-' ? ciudadano.docNorm : undefined,
        ciudadanoTipoDoc: ciudadano.tipoDoc,
        ciudadanoDocNorm: ciudadano.docNorm,
        ciudadanoKeyAtus: ciudadano.keyAtus,
        requiereRegistro: false,
        duiVerificado: ciudadano.duiVerificado,
        origenDeviceCode: device?.deviceCode,
      })
      setComprobante({ ...resultado, servicioNombre: servicio.nombre })
      setPrioridad(false)
    } catch (err: unknown) {
      setErrorEmision(err instanceof Error ? err.message : 'No se pudo emitir el turno')
    } finally {
      setEmitiendo(false)
    }
  }

  function reiniciar() {
    setComprobante(null)
    reiniciarIdentidad()
    setPrioridad(false)
  }

  function digitoTeclado(d: string) {
    setDocRaw((prev) => {
      if (tipoEfectivo && tipoEfectivo !== 'DUI-') {
        return (prev + d).slice(0, 20)
      }
      const digits = prev.replace(/\D/g, '')
      if (digits.length >= 9) return prev
      return digits + d
    })
    setErrorDoc(null)
  }

  function borrarTeclado() {
    setDocRaw((prev) => {
      if (tipoEfectivo && tipoEfectivo !== 'DUI-') return prev.slice(0, -1)
      const digits = prev.replace(/\D/g, '')
      return digits.slice(0, -1)
    })
  }

  if (gate.status === 'loading') {
    return <p className="p-6 text-sm text-slate-500">Validando dispositivo…</p>
  }
  if (gate.status === 'denied') {
    return (
      <div className="m-6 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">Kiosco — acceso denegado</p>
        <p className="mt-1">{gate.reason}</p>
      </div>
    )
  }

  if (device && (geo.status === 'loading' || geo.bloqueado)) {
    return <GeoSedeBloqueo geo={geo} titulo="Kiosco" />
  }

  return (
    <MaintenanceGate>
      <div className="flex min-h-screen flex-col bg-mtps-mist">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 bg-mtps-navy px-8 py-3 text-white">
          <div className="flex min-w-0 items-center gap-4">
            <MtpsLogo className="h-12" variant="dark" />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold leading-tight text-white sm:text-lg">
                {identity.nombreOficial || 'Sistema Integral de Atención al Ciudadano'}
              </p>
              <p className="truncate text-sm text-white/70">
                {etiquetaPantalla} — {ministerio}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="font-display text-lg font-bold uppercase leading-none tracking-wide tabular-nums sm:text-xl">
              {hora}
            </p>
            <p className="text-xs capitalize text-white/70 sm:text-sm">{fecha}</p>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 p-6">
          {!sedeId ? (
            <section className="siac-form-panel">
              <h1 className="siac-section-title">Configura este kiosco</h1>
              {device ? (
                <p className="text-sm text-amber-900">
                  El dispositivo <code>{device.deviceCode}</code> no tiene sede asignada. Corregilo en
                  Mantenimiento → Dispositivos.
                </p>
              ) : (
                <>
                  <p className="text-sm text-slate-600">
                    Elige la sede cuya oferta de servicios mostrará esta pantalla, o abrí el link con{' '}
                    <code>?d=CODIGO</code> desde Mantenimiento → Dispositivos (queda vinculado en este
                    equipo).
                    {DEVICE_GATE_ENABLED
                      ? ' El gate está activo: hace falta el link con ?d=.'
                      : ''}
                  </p>
                  <SelectorSedeCola sedeId={sedeManual} onSede={setSedeManual} conCola={false} />
                </>
              )}
            </section>
          ) : comprobante ? (
            <section className="rounded-lg border border-mtps-line bg-mtps-paper p-8 text-center shadow-sm">
              <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
                {t('kiosco.tuTurno', 'Tu turno')}
              </p>
              <p className="my-4 font-display text-7xl font-bold text-mtps-navy">
                {comprobante.turno.codigo}
              </p>

              {comprobante.turno.requiereRegistro ? (
                <div className="mx-auto max-w-lg space-y-2 rounded bg-amber-50 px-4 py-3 text-base text-amber-900">
                  <p className="font-semibold">
                    {t(
                      'kiosco.paseRegistro',
                      'Diríjase a Registro de Usuario (Atención al Usuario).'
                    )}
                  </p>
                  {comprobante.servicioNombre ? (
                    <p className="text-sm">
                      Después lo enviarán a:{' '}
                      <strong>{comprobante.servicioNombre}</strong>
                      {' '}con este mismo número.
                    </p>
                  ) : (
                    <p className="text-sm">
                      Con este mismo número lo enviarán después a la ventanilla de su trámite.
                    </p>
                  )}
                </div>
              ) : null}

              {comprobante.turno.ciudadanoKeyAtus ? (
                <p className="mt-3 text-xs text-slate-500">
                  Doc. {comprobante.turno.ciudadanoKeyAtus}
                </p>
              ) : null}

              {comprobante.turno.zonaLabel || comprobante.turno.edificio ? (
                <p className="mt-3 text-lg text-mtps-ink">
                  <span className="font-medium text-slate-500">
                    {t('kiosco.dirigirse', 'Diríjase a')}:{' '}
                  </span>
                  {comprobante.turno.zonaLabel ||
                    `Edificio ${comprobante.turno.edificio} · Nivel ${comprobante.turno.nivel}`}
                </p>
              ) : null}

              <p className="mt-3 text-lg text-mtps-ink">
                <span className="font-medium text-slate-500">
                  {t('kiosco.personasAntes', 'Personas antes que usted')}:{' '}
                </span>
                {Math.max(0, comprobante.estado.espera.length - 1)}
              </p>

              {comprobante.turno.prioridad ? (
                <p className="mt-3 inline-block rounded bg-mtps-priority/10 px-3 py-1 text-sm font-bold text-mtps-priority">
                  Atención preferencial
                </p>
              ) : null}

              <p className="mt-6 text-sm text-slate-500">
                {t('kiosco.conserve', 'Conserva tu número y espera a ser llamado en pantalla.')}
              </p>

              <div className="mt-4 flex justify-center">
                <QrConsultaTurno turnoId={comprobante.turno.turnoId} tamano={132} />
              </div>

              <button
                type="button"
                className="mt-6 rounded bg-mtps-navy px-6 py-3 text-lg font-semibold text-white hover:bg-mtps-navy-mid"
                onClick={reiniciar}
              >
                {t('kiosco.otroTurno', 'Tomar otro turno')} ({restante})
              </button>
            </section>
          ) : !ciudadano ? (
            <section className="mx-auto max-w-xl space-y-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-mtps-navy/70">
                  Paso 1 de 2
                </p>
                <h1 className="font-display text-3xl font-bold text-mtps-navy">
                  {t('kiosco.identificate', 'Identifícate con tu documento')}
                </h1>
                <p className="mt-2 text-lg text-slate-600">
                  {t(
                    'kiosco.docInstruccion',
                    'Acerca el código de barras de tu DUI al lector, o digita el número. Si usas otro documento, elige el tipo.'
                  )}
                </p>
              </div>

              <form
                className="siac-form-panel space-y-4 border-2 border-mtps-navy/20"
                onSubmit={(e) => {
                  e.preventDefault()
                  void confirmarDocumento()
                }}
              >
                <div className="rounded bg-mtps-mist/80 px-3 py-2 text-sm text-slate-700">
                  <p className="font-semibold text-mtps-navy">
                    {t('kiosco.lectorTitulo', 'Lector de código de barras (PDF417)')}
                  </p>
                  <p className="mt-0.5">
                    {t(
                      'kiosco.lectorAyuda',
                      'El campo está listo para el lector (escribe solo y confirma con Enter). Si no hay lector, use el teclado.'
                    )}
                  </p>
                </div>

                {mostrarBotonesTipo || tipoDoc ? (
                  <div className="space-y-2">
                    <p className="siac-field-label">Tipo de documento</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TIPOS_DOCUMENTO_ATUS.map((td) => (
                        <button
                          key={td.value}
                          type="button"
                          title={td.hint}
                          onClick={() => {
                            setTipoDoc(td.value)
                            setForzarOtroTipo(true)
                            setErrorDoc(null)
                            docInputRef.current?.focus()
                          }}
                          className={`rounded border px-2 py-2 text-sm font-semibold transition ${
                            tipoEfectivo === td.value
                              ? 'border-mtps-navy bg-mtps-navy text-white'
                              : 'border-mtps-line bg-white text-mtps-ink hover:border-mtps-navy/50'
                          }`}
                        >
                          {td.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <label className="block text-sm">
                  <span className="siac-field-label">
                    {tipoEfectivo
                      ? `${etiquetaTipoDocumento(tipoEfectivo)} — escanee o digite`
                      : t('kiosco.duiLabel', 'Documento — escanee o digite')}
                  </span>
                  <input id="kioscopage-docraw" name="kioscopage-docraw"
                    ref={docInputRef}
                    className="mt-1 w-full rounded border-2 border-mtps-navy/40 px-3 py-4 text-center font-display text-3xl tracking-widest focus:border-mtps-navy focus:outline-none focus:ring-2 focus:ring-mtps-navy/30"
                    inputMode={esDui ? 'none' : 'text'}
                    autoComplete="off"
                    autoFocus
                    placeholder={esDui ? '00000000-0' : 'Número de documento'}
                    value={docRaw}
                    onChange={(e) => {
                      const v = e.target.value
                      setDocRaw(v)
                      setErrorDoc(null)
                      if (!forzarOtroTipo && pareceDui(v)) {
                        setTipoDoc('DUI-')
                      } else if (!forzarOtroTipo && v.trim() && !pareceDui(v)) {
                        setTipoDoc(null)
                      }
                    }}
                    disabled={emitiendo || consultandoEspejo}
                    aria-label="Documento de identidad"
                  />
                  {esDui && docRaw.replace(/\D/g, '').length >= 8 ? (
                    <p className="mt-1 text-center text-sm text-slate-500">
                      {formatearDuiVista(docRaw)}
                    </p>
                  ) : null}
                </label>
                {errorDoc ? <p className="text-sm text-red-700">{errorDoc}</p> : null}
                {consultandoEspejo ? (
                  <p className="text-sm text-mtps-navy">
                    {t('kiosco.consultandoEspejo', 'Verificando registro…')}
                  </p>
                ) : null}

                {esDui ? (
                  <TecladoNumerico
                    disabled={emitiendo || consultandoEspejo}
                    enterDisabled={!docRaw.trim() || consultandoEspejo}
                    onDigito={digitoTeclado}
                    onBorrar={borrarTeclado}
                    onLimpiar={() => {
                      setDocRaw('')
                      setErrorDoc(null)
                      docInputRef.current?.focus()
                    }}
                    onEnter={() => void confirmarDocumento()}
                  />
                ) : (
                  <TecladoNumerico
                    disabled={emitiendo || consultandoEspejo}
                    enterDisabled={!docRaw.trim() || !tipoEfectivo || consultandoEspejo}
                    onDigito={digitoTeclado}
                    onBorrar={borrarTeclado}
                    onLimpiar={() => {
                      setDocRaw('')
                      setErrorDoc(null)
                      docInputRef.current?.focus()
                    }}
                    onEnter={() => void confirmarDocumento()}
                  />
                )}

                {!forzarOtroTipo && pareceDui(docRaw) ? (
                  <button
                    type="button"
                    className="w-full text-sm text-slate-500 underline"
                    onClick={() => {
                      setForzarOtroTipo(true)
                      setTipoDoc(null)
                    }}
                  >
                    {t('kiosco.otroDocumento', 'Usar otro tipo de documento')}
                  </button>
                ) : null}

                <button
                  type="submit"
                  disabled={emitiendo || consultandoEspejo || !docRaw.trim()}
                  className="w-full rounded bg-mtps-navy px-4 py-3 text-lg font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
                >
                  {consultandoEspejo
                    ? t('kiosco.consultandoEspejo', 'Verificando registro…')
                    : t('kiosco.continuar', 'Continuar')}
                </button>
              </form>
            </section>
          ) : (
            <section className="space-y-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold uppercase tracking-wide text-mtps-navy/70">
                    Paso 2 de 2
                  </p>
                  <h1 className="font-display text-3xl font-bold text-mtps-navy sm:text-4xl">
                    {t('kiosco.titulo', 'Toma tu turno')}
                  </h1>
                  <p className="mt-1 text-lg text-slate-600">
                    {t('kiosco.instruccion', '¿Qué trámite necesitas realizar?')}
                  </p>
                </div>

                <aside
                  className={`w-full shrink-0 rounded-lg border-2 px-4 py-3 lg:max-w-sm ${
                    ciudadano.requiereRegistro
                      ? 'border-amber-300/80 bg-amber-50'
                      : 'border-emerald-300/80 bg-emerald-50'
                  }`}
                  aria-label={t('kiosco.confirmarDatos', 'Confirme sus datos')}
                >
                  <p
                    className={`text-xs font-bold uppercase tracking-wide ${
                      ciudadano.requiereRegistro ? 'text-amber-900/70' : 'text-emerald-900/70'
                    }`}
                  >
                    {ciudadano.requiereRegistro
                      ? t('kiosco.estadoAtusNoReg', 'ATUS · No registrado')
                      : t('kiosco.estadoAtusOk', 'ATUS · Identificado')}
                  </p>
                  {ciudadano.nombre ? (
                    <p className="mt-1 font-display text-xl font-semibold leading-snug text-mtps-navy sm:text-2xl">
                      {ciudadano.nombre}
                    </p>
                  ) : null}
                  <p className="mt-1 text-lg font-semibold tabular-nums text-slate-800 sm:text-xl">
                    <span className="text-mtps-navy">{etiquetaTipoDocumento(ciudadano.tipoDoc)}</span>{' '}
                    {ciudadano.tipoDoc === 'DUI-'
                      ? formatearDuiVista(ciudadano.docNorm)
                      : ciudadano.docNorm}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-500">{ciudadano.keyAtus}</p>
                  <p
                    className={`mt-2 text-sm leading-snug ${
                      ciudadano.requiereRegistro ? 'text-amber-950' : 'text-emerald-950'
                    }`}
                  >
                    {ciudadano.requiereRegistro
                      ? t(
                          'kiosco.hintRegConServicio',
                          'Al elegir el trámite, el ticket irá primero a Registro; después lo enviarán a esa ventanilla con el mismo número.'
                        )
                      : t(
                          'kiosco.hintDirectoServicio',
                          'Al elegir el trámite, el ticket irá directo a esa ventanilla.'
                        )}
                  </p>
                  <button
                    type="button"
                    className="mt-2 text-base font-medium text-mtps-navy underline underline-offset-2 hover:text-mtps-navy-mid"
                    onClick={reiniciarIdentidad}
                  >
                    {t('kiosco.cambiarDocumento', 'Cambiar documento')}
                  </button>
                </aside>
              </div>

              {ciudadano.aviso ? (
                <p
                  className={
                    ciudadano.espejoMotivo === 'error'
                      ? 'rounded border border-orange-200 bg-orange-50 px-3 py-2 text-base text-orange-950'
                      : ciudadano.requiereRegistro
                        ? 'rounded border border-amber-200 bg-amber-50 px-3 py-2 text-base text-amber-900'
                        : 'rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-base text-emerald-900'
                  }
                  role="status"
                >
                  {ciudadano.aviso}
                </p>
              ) : null}

              <label className="inline-flex items-center gap-2 rounded border border-mtps-line bg-mtps-paper px-3 py-2 text-sm">
                <input id="kioscopage-prioridad" name="kioscopage-prioridad"
                  type="checkbox"
                  className="h-5 w-5"
                  checked={prioridad}
                  onChange={(e) => setPrioridad(e.target.checked)}
                />
                {t('kiosco.prioridad', 'Atención preferencial (adulto mayor, embarazo, discapacidad)')}
              </label>

              {errorEmision ? (
                <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  {errorEmision}
                </p>
              ) : null}
              {ofertaError ? (
                <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  {ofertaError}
                </p>
              ) : null}

              {ofertaLoading ? (
                <p className="text-sm text-slate-500">Cargando servicios…</p>
              ) : servicios.length === 0 ? (
                <div className="siac-form-panel">
                  <p className="text-sm text-slate-600">
                    {device
                      ? t(
                          'kiosco.sinServicios',
                          'Esta sede aún no tiene servicios disponibles. Solicita apoyo al personal.'
                        )
                      : t(
                          'kiosco.sinServiciosAdmin',
                          'Esta sede aún no tiene trámites en kiosco. Falta la disposición (servicio → cola) en Organización; marcar la sede en el catálogo no alcanza.'
                        )}
                  </p>
                  {!device ? (
                    <SelectorSedeCola sedeId={sedeManual} onSede={setSedeManual} conCola={false} />
                  ) : null}
                </div>
              ) : (
                <BotoneraServicios
                  servicios={servicios}
                  disabled={emitiendo}
                  requiereRegistro={ciudadano.requiereRegistro}
                  leyendaRegistro={t(
                    'kiosco.servicioDestinoReg',
                    'Destino tras registro · mismo número'
                  )}
                  leyendaDirecto={t('kiosco.servicioDirecto', 'Turno directo a esta cola')}
                  onSelect={(s) => void emitir(s)}
                />
              )}

              {emitiendo ? (
                <p className="text-sm text-slate-500">{t('kiosco.emitiendo', 'Generando tu turno…')}</p>
              ) : null}
            </section>
          )}
        </main>
      </div>
    </MaintenanceGate>
  )
}
