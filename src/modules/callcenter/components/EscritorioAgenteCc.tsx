import { useCallback, useEffect, useRef, useState } from 'react'
import type { CiudadanoDoc } from '@/types/siac'
import { canAccessBuzonesCc, useAuth } from '@/core'
import { FormularioCapturaCc } from './FormularioCapturaCc'
import { TarjetaKpiAgenteCc } from './TarjetaKpiAgenteCc'
import { PanelHistorialAgenteCc } from './PanelHistorialAgenteCc'
import { PanelAlertasCc } from './PanelAlertasCc'
import { ListaGestionesCc } from './ListaGestionesCc'
import { PanelOmniIzqCc, type OmniTabCc } from './PanelOmniIzqCc'
import { PanelMensajesCc } from './PanelMensajesCc'
import { PanelEstadoOperativoCc } from './PanelEstadoOperativoCc'
import { normalizarTelefonoCc } from '../lib/identidadCc'
import {
  LLAMADA_INICIAL,
  metaFaseLlamada,
  sonarAlertaLlamadaCc,
  type EstadoLlamadaCc,
} from '../lib/faseLlamadaCc'
import {
  prefillDesdeLlamadaCc,
  type PrefillLlamadaCc,
} from '../lib/llamadasSinFormularioCc'
import {
  cerrarLlamadaDiaCc,
  cerrarLlamadasAbiertasAgenteCc,
  fechaSvHoy,
  marcarLlamadaAtendidaCc,
  type LlamadaDiaCc,
  registrarInicioLlamadaCc,
  vincularGestionALlamadaCc,
  msStaleLlamadaCc,
} from '../api/llamadasDiaCc'
import {
  finalizarPausaCc,
  subscribePausasDiaAgenteCc,
} from '../api/pausasCc'
import {
  calcularExcedidoSeg,
  duracionPausaSeg,
  bolsaDeRegistroCc,
  esPausaBloqueanteCc,
  fmtDuracionSeg,
  fmtHoraSv,
  fmtLimiteMinMmSs,
  textoBolsaFraccionCc,
  pausaVigenteCc,
  type PausaRegistroCc,
} from '../lib/pausasCc'
import type { PrefillCorreoCc } from '../lib/prefillCorreoCc'
import {
  asegurarAperturaBuzonDia,
  fetchBuzonDiaCc,
  type BuzonDiaCc,
} from '../api/buzonDiaCc'
import {
  guardarSnapshotEscritorioCc,
  leerSnapshotEscritorioCc,
  limpiarSnapshotEscritorioCc,
} from '../lib/persistenciaEscritorioCc'
import { useDmsBridge } from '../hooks/useDmsBridge'
import { AvisoExtensionBridge } from './AvisoExtensionBridge'
import { useEvidenciaLlamadaEntrante } from '../hooks/useEvidenciaLlamadaEntrante'
import { loadSiacOperativo } from '@/modules/mantenimiento/api/siacOperativo'
import { useSiacPaneLayoutOptional, type SiacCols } from '../lib/siacPaneLayout'
import { useKpiAgenteLiveCc } from '../hooks/useKpiAgenteLiveCc'

type Vista = 'escritorio' | 'mis' | 'mensajes'

type Props = {
  agenteEmail: string
  pausasHoy?: PausaRegistroCc[]
  correoTabToken?: number
}

function parseAttendEmail(data: unknown): PrefillCorreoCc | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.type !== 'MTPS_CC_ATTEND_EMAIL') return null
  const payload = (d.payload || d) as Record<string, unknown>
  return {
    emailThreadId: String(payload.id || payload.emailThreadId || ''),
    emailRemitente: String(payload.emailRemitente || payload.de || ''),
    nombreRemitente: String(payload.nombreRemitente || ''),
    asunto: String(payload.asunto || ''),
    cuerpo: String(payload.cuerpo || payload.resumen || ''),
    buzon: String(payload.buzon || ''),
    buzonBadge: String(payload.buzonBadge || ''),
    fechaRecibido: String(payload.fechaRecibido || '').slice(0, 10) || undefined,
    horaRecibido: String(payload.horaRecibido || '').slice(0, 5) || undefined,
  }
}

function estadoInicialEscritorio(): {
  llamada: EstadoLlamadaCc
  telefonoCaptura: string
  llamadaFsId: string | null
  atendidaUi: boolean
  alertaKey: string
} {
  const snap = typeof sessionStorage !== 'undefined' ? leerSnapshotEscritorioCc() : null
  if (!snap) {
    return {
      llamada: LLAMADA_INICIAL,
      telefonoCaptura: '',
      llamadaFsId: null,
      atendidaUi: false,
      alertaKey: '',
    }
  }
  return {
    llamada: snap.llamada,
    telefonoCaptura: snap.telefonoCaptura,
    llamadaFsId: snap.llamadaFsId,
    atendidaUi: snap.atendidaUi,
    alertaKey: snap.alertaKey,
  }
}

/**
 * Escritorio 3 columnas — espejo CRM:
 * izq Llamada|Buzones + historial ciudadano · centro captura · der mis registros hoy | alertas.
 */
export function EscritorioAgenteCc({
  agenteEmail,
  pausasHoy: pausasHoyProp,
  correoTabToken = 0,
}: Props) {
  const auth = useAuth()
  const evidencia = useEvidenciaLlamadaEntrante()
  const puedeBuzones = canAccessBuzonesCc(auth.profile?.roles)
  const paneLayout = useSiacPaneLayoutOptional()
  const cols: SiacCols = paneLayout?.cols ?? 3
  const init = useRef(estadoInicialEscritorio()).current
  const [vista, setVista] = useState<Vista>('escritorio')
  const [omniTab, setOmniTab] = useState<OmniTabCc>('llamada')
  const [llamada, setLlamada] = useState<EstadoLlamadaCc>(init.llamada)
  const [keyHistorial, setKeyHistorial] = useState('')
  const [refreshHist, setRefreshHist] = useState(0)
  const [refreshLista, setRefreshLista] = useState(0)
  const kpiAgente = useKpiAgenteLiveCc(agenteEmail, { refreshToken: refreshLista })
  const [telefonoCaptura, setTelefonoCaptura] = useState(init.telefonoCaptura)
  const [prefillCorreo, setPrefillCorreo] = useState<PrefillCorreoCc | null>(null)
  /** Llamada ya terminada sin formulario que se cargó en la captura («Registrar en formulario»). */
  const [llamadaRecuperada, setLlamadaRecuperada] = useState<PrefillLlamadaCc | null>(null)
  const llamadaRecuperadaRef = useRef<PrefillLlamadaCc | null>(null)
  llamadaRecuperadaRef.current = llamadaRecuperada
  const [buzonDia, setBuzonDia] = useState<BuzonDiaCc | null>(null)
  const [pausasHoyLocal, setPausasHoyLocal] = useState<PausaRegistroCc[]>([])
  const [nowPausaMs, setNowPausaMs] = useState(() => Date.now())
  const titleBase = useRef(
    typeof document !== 'undefined' ? document.title : 'SIAC Call Center'
  )
  const ultimaAlertaCallId = useRef(init.alertaKey)
  const llamadaFsId = useRef<string | null>(init.llamadaFsId)
  const atendidaUiRef = useRef(init.atendidaUi)
  const llamadaRef = useRef(llamada)
  const telefonoCapturaRef = useRef(telefonoCaptura)
  llamadaRef.current = llamada
  telefonoCapturaRef.current = telefonoCaptura

  const pausasHoy = pausasHoyProp ?? pausasHoyLocal
  const pausaActiva = pausaVigenteCc(pausasHoy)
  const pausaBloqueante = esPausaBloqueanteCc(pausaActiva) ? pausaActiva : null

  useEffect(() => {
    if (pausasHoyProp !== undefined) return
    const email = agenteEmail.trim().toLowerCase()
    if (!email) {
      setPausasHoyLocal([])
      return
    }
    return subscribePausasDiaAgenteCc(
      email,
      (rows) => setPausasHoyLocal(rows),
      undefined,
      fechaSvHoy()
    )
  }, [agenteEmail, pausasHoyProp])

  useEffect(() => {
    if (correoTabToken > 0 && puedeBuzones) {
      setOmniTab('buzones')
      setVista('escritorio')
    }
  }, [correoTabToken, puedeBuzones])

  useEffect(() => {
    if (!pausaActiva) return
    const id = window.setInterval(() => setNowPausaMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [pausaActiva])

  // Evidencia de llamada entrante en pausa: el estado sale de la pausa vigente en SIAC
  // (antes lo leía la extensión desde la planta; desde el bridge 1.5.0 ya no).
  const { onEstadoPlanta } = evidencia
  const pausaEvidenciaId =
    pausaActiva && pausaActiva.categoria === 'PAUSA' ? pausaActiva.id : ''
  useEffect(() => {
    if (pausaActiva && pausaEvidenciaId) {
      const desde = Date.parse(pausaActiva.startedAt)
      onEstadoPlanta({
        estadoAgente: 'pausa',
        tipoPausa: pausaActiva.label || String(pausaActiva.tipo || ''),
        estadoDesde: pausaActiva.startedAt,
        estadoDesdeMs: Number.isFinite(desde) ? desde : null,
        extension: '',
      })
    } else {
      onEstadoPlanta({
        estadoAgente: 'disponible',
        tipoPausa: '',
        estadoDesde: '',
        estadoDesdeMs: null,
        extension: '',
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar la pausa vigente
  }, [pausaEvidenciaId, onEstadoPlanta])

  const finalizarPausaActual = useCallback(() => {
    if (!pausaActiva) return
    void finalizarPausaCc({
      pausaId: pausaActiva.id,
      cerradoPorEmail: agenteEmail,
    }).catch(() => undefined)
  }, [pausaActiva, agenteEmail])

  const onAplicarAni = useCallback((tel: string) => {
    const n = normalizarTelefonoCc(tel) || tel.trim()
    setTelefonoCaptura(n)
    setOmniTab('llamada')
    setVista('escritorio')
  }, [])

  const marcarAtendiendo = useCallback(() => {
    setLlamada((prev) => (prev.enCurso ? { ...prev, fase: 'ATENDIENDO' } : prev))
    atendidaUiRef.current = true
    const id = llamadaFsId.current
    if (id) void marcarLlamadaAtendidaCc(id).catch(() => undefined)
  }, [])

  const { status: bridgeStatus } = useDmsBridge({
    enabled: vista === 'escritorio' || vista === 'mis',
    onCallStart: (call) => {
      // La pausa sale del registro de SIAC (efecto de abajo), no del texto de la planta (efecto de arriba).
      evidencia.onLlamadaEntrante(
        { ...call, estadoAgente: '', tipoPausa: '', estadoDesdeMs: null },
        llamadaRef.current
      )
      // Si llega otra llamada distinta, cerrar la abierta en FS antes de abrir la nueva.
      const prevId = llamadaFsId.current
      const prevTel = llamadaRef.current.telefono
      const sameTel =
        prevTel &&
        normalizarTelefonoCc(prevTel) === normalizarTelefonoCc(call.telefono)
      if (prevId && llamadaRef.current.enCurso && !sameTel) {
        void cerrarLlamadaDiaCc({
          llamadaId: prevId,
          atendidaUi: atendidaUiRef.current,
        }).catch(() => undefined)
        llamadaFsId.current = null
      }
      atendidaUiRef.current = false
      // Entró una llamada nueva: la captura pasa a ser de esa llamada, no de la recuperada.
      setLlamadaRecuperada(null)
      setLlamada((prev) => {
        const sameCall =
          prev.enCurso &&
          normalizarTelefonoCc(prev.telefono) === normalizarTelefonoCc(call.telefono)
        return {
          telefono: call.telefono,
          callId: call.callId || (sameCall ? prev.callId : '') || '',
          extension:
            call.extension ||
            (sameCall ? prev.extension : '') ||
            prev.extension ||
            '',
          enCurso: true,
          iniciadoEn: sameCall && prev.iniciadoEn ? prev.iniciadoEn : Date.now(),
          origen: call.origen,
          tipoNumero: call.tipoNumero || (sameCall ? prev.tipoNumero : undefined),
          fase: prev.fase === 'ATENDIENDO' && sameCall ? 'ATENDIENDO' : 'ENTRANTE',
        }
      })
      onAplicarAni(call.telefono)
    },
    onCallEnd: () => {
      const prev = llamadaRef.current
      evidencia.onLlamadaFin(
        prev.enCurso || prev.fase === 'ENTRANTE' || prev.fase === 'ATENDIENDO'
      )
      setLlamada((prev) => {
        if (!prev.enCurso && prev.fase !== 'ENTRANTE' && prev.fase !== 'ATENDIENDO') {
          return prev
        }
        return {
          ...prev,
          enCurso: false,
          iniciadoEn: null,
          fase: 'FINALIZADA',
        }
      })
    },
  })

  // Al abrir escritorio: cerrar fantasmas propias (>45 min) que quedaron sin FIN.
  useEffect(() => {
    const email = agenteEmail.trim().toLowerCase()
    if (!email) return
    void cerrarLlamadasAbiertasAgenteCc({
      agenteEmail: email,
      soloStaleMs: msStaleLlamadaCc(),
      exceptoId: llamadaFsId.current || undefined,
    }).catch(() => undefined)
  }, [agenteEmail])

  // Si la planta no mandó extensión, usar default de config operativa
  useEffect(() => {
    if (!llamada.enCurso || llamada.extension.trim()) return
    let cancelled = false
    void loadSiacOperativo()
      .then((cfg) => {
        if (cancelled) return
        const ext = String(cfg.dmsExtensionDefault || '').trim()
        if (!ext) return
        setLlamada((prev) =>
          prev.enCurso && !prev.extension.trim() ? { ...prev, extension: ext } : prev
        )
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [llamada.enCurso, llamada.extension])

  // Persistir llamada activa (sobrevive page reload de Vite)
  useEffect(() => {
    const key =
      llamada.enCurso && llamada.iniciadoEn
        ? `${llamada.callId}|${llamada.telefono}|${llamada.iniciadoEn}`
        : ultimaAlertaCallId.current
    guardarSnapshotEscritorioCc({
      llamada,
      telefonoCaptura,
      llamadaFsId: llamadaFsId.current,
      atendidaUi: atendidaUiRef.current,
      alertaKey: key,
    })
  }, [llamada, telefonoCaptura])

  // Registrar inicio en Firestore al entrar llamada (DMS o simulación)
  useEffect(() => {
    if (llamada.fase !== 'ENTRANTE' || !llamada.enCurso || !llamada.iniciadoEn) return
    if (!agenteEmail.trim() || !llamada.telefono.trim()) return
    const key = `${llamada.callId}|${llamada.telefono}|${llamada.iniciadoEn}`
    if (ultimaAlertaCallId.current === key && llamadaFsId.current) return
    const yaRegistrada = ultimaAlertaCallId.current === key
    ultimaAlertaCallId.current = key
    if (!yaRegistrada) sonarAlertaLlamadaCc()
    if (!yaRegistrada) atendidaUiRef.current = false
    void registrarInicioLlamadaCc({
      agenteEmail,
      telefono: llamada.telefono,
      callId: llamada.callId,
      extension: llamada.extension,
      origen: llamada.origen,
      startedAtMs: llamada.iniciadoEn,
    })
      .then((id) => {
        llamadaFsId.current = id
        guardarSnapshotEscritorioCc({
          llamada: llamadaRef.current,
          telefonoCaptura: telefonoCapturaRef.current,
          llamadaFsId: id,
          atendidaUi: atendidaUiRef.current,
          alertaKey: key,
        })
      })
      .catch(() => undefined)
  }, [
    llamada.fase,
    llamada.enCurso,
    llamada.callId,
    llamada.telefono,
    llamada.iniciadoEn,
    llamada.extension,
    llamada.origen,
    agenteEmail,
  ])

  // Cerrar llamada en FS al finalizar → alimenta mini dashboard
  useEffect(() => {
    if (llamada.fase !== 'FINALIZADA') return
    const id = llamadaFsId.current
    if (id) {
      void cerrarLlamadaDiaCc({
        llamadaId: id,
        atendidaUi: atendidaUiRef.current,
      })
        .then(() => {
          llamadaFsId.current = null
          limpiarSnapshotEscritorioCc()
          setRefreshLista((n) => n + 1)
        })
        .catch(() => undefined)
    } else {
      limpiarSnapshotEscritorioCc()
    }
    const t = window.setTimeout(() => {
      setLlamada((prev) =>
        prev.fase === 'FINALIZADA'
          ? {
              ...LLAMADA_INICIAL,
              extension: prev.extension,
              fase: 'DISPONIBLE',
            }
          : prev
      )
      setTelefonoCaptura('')
    }, 8000)
    return () => window.clearTimeout(t)
  }, [llamada.fase])

  // ENTRANTE → ATENDIENDO a los 4 s (solo UI; no marca «contestada» sola)
  useEffect(() => {
    if (llamada.fase !== 'ENTRANTE' || !llamada.enCurso) return
    const id = window.setTimeout(() => {
      setLlamada((prev) =>
        prev.fase === 'ENTRANTE' && prev.enCurso
          ? { ...prev, fase: 'ATENDIENDO' }
          : prev
      )
    }, 4000)
    return () => window.clearTimeout(id)
  }, [llamada.fase, llamada.enCurso, llamada.iniciadoEn])

  // Título de pestaña parpadea en ENTRANTE
  useEffect(() => {
    const base = titleBase.current
    if (llamada.fase !== 'ENTRANTE' || !llamada.telefono) {
      document.title = base
      return
    }
    let on = true
    const id = window.setInterval(() => {
      document.title = on ? `☎ LLAMADA ${llamada.telefono}` : base
      on = !on
    }, 700)
    return () => {
      window.clearInterval(id)
      document.title = base
    }
  }, [llamada.fase, llamada.telefono])

  const onIdentificado = useCallback((c: CiudadanoDoc | null) => {
    setKeyHistorial(c?.keyAtus || '')
  }, [])

  const onRegistrarLlamadaPendiente = useCallback((l: LlamadaDiaCc) => {
    setLlamadaRecuperada(prefillDesdeLlamadaCc(l))
    setOmniTab('llamada')
    setVista('escritorio')
  }, [])

  const onAtenderCorreo = useCallback((pre: PrefillCorreoCc) => {
    setPrefillCorreo(pre)
    setOmniTab('buzones')
    setVista('escritorio')
  }, [])

  const onConteoPendientes = useCallback(
    (c: {
      filtro: 'general' | 'asesoria' | 'sugerencias'
      total: number
      asesoria: number
      sugerencias: number
    }) => {
      if (c.filtro !== 'general' || !agenteEmail.trim()) return
      void asegurarAperturaBuzonDia({
        inbox: { total: c.total, asesoria: c.asesoria, buzon: c.sugerencias },
        actorEmail: agenteEmail,
      })
        .then(setBuzonDia)
        .catch(() => undefined)
    },
    [agenteEmail]
  )

  useEffect(() => {
    if (!puedeBuzones) return
    void fetchBuzonDiaCc()
      .then((d) => setBuzonDia(d))
      .catch(() => undefined)
  }, [puedeBuzones, refreshLista])

  useEffect(() => {
    if (!puedeBuzones && omniTab === 'buzones') setOmniTab('llamada')
  }, [puedeBuzones, omniTab])

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (!puedeBuzones) return
      const pre = parseAttendEmail(ev.data)
      if (!pre) return
      onAtenderCorreo(pre)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [puedeBuzones, onAtenderCorreo])

  const faseMeta = metaFaseLlamada(llamada.fase)
  const mostrarBanner =
    vista === 'escritorio' &&
    (llamada.fase === 'ENTRANTE' || llamada.fase === 'ATENDIENDO')

  return (
    <div className="flex flex-col gap-3">
      <AvisoExtensionBridge status={bridgeStatus} />
      {mostrarBanner ? (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 px-4 py-3 ${faseMeta.className} ${
            llamada.fase === 'ENTRANTE' ? 'animate-pulse' : ''
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
              {faseMeta.label}
            </p>
            <p className="font-mono text-xl font-bold tabular-nums">
              {normalizarTelefonoCc(llamada.telefono) || llamada.telefono || '—'}
            </p>
            <p className="text-xs opacity-90">{faseMeta.hint}</p>
          </div>
          {llamada.fase === 'ENTRANTE' ? (
            <button
              type="button"
              className="rounded-md bg-amber-950 px-4 py-2 text-sm font-semibold text-white"
              onClick={marcarAtendiendo}
            >
              Estoy atendiendo
            </button>
          ) : null}
        </div>
      ) : null}

      {pausaBloqueante && vista === 'escritorio' ? (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 px-4 py-3 ${
            calcularExcedidoSeg(
              duracionPausaSeg(pausaBloqueante, nowPausaMs),
              pausaBloqueante.limiteMin
            ) > 0
              ? 'border-rose-400 bg-rose-50 text-rose-950'
              : 'border-amber-400 bg-amber-50 text-amber-950'
          }`}
        >
          <div>
            <p className="text-xs font-bold uppercase tracking-wide">
              Pausa activa · {pausaBloqueante.label} ({pausaBloqueante.estadoAgenteActivo})
            </p>
            <p className="mt-0.5 text-xs opacity-90">
              Inicio: {fmtHoraSv(pausaBloqueante.startedAt)} · Tiempo:{' '}
              <strong className="font-mono tabular-nums">
                {fmtDuracionSeg(duracionPausaSeg(pausaBloqueante, nowPausaMs))}
              </strong>
              {pausaBloqueante.limiteMin != null
                ? ` / ${fmtLimiteMinMmSs(pausaBloqueante.limiteMin)}`
                : ''}
              {bolsaDeRegistroCc(pausaBloqueante, nowPausaMs) ? (
                <span className="ml-1 font-semibold">
                  · {textoBolsaFraccionCc(bolsaDeRegistroCc(pausaBloqueante, nowPausaMs)!)}
                </span>
              ) : null}
              {pausaBloqueante.detalle ? ` · ${pausaBloqueante.detalle}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={finalizarPausaActual}
            className="rounded-md bg-mtps-navy px-4 py-2 text-xs font-semibold text-white hover:bg-mtps-navy-mid"
          >
            Finalizar pausa
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b border-mtps-line">
        {(
          [
            { id: 'escritorio' as const, label: 'Escritorio' },
            { id: 'mis' as const, label: 'Mis gestiones' },
            { id: 'mensajes' as const, label: 'Mensajes' },
          ] satisfies { id: Vista; label: string }[]
        ).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setVista(id)}
            className={`px-4 py-2 text-sm transition-colors ${
              vista === id
                ? 'border-b-2 border-mtps-navy font-semibold text-mtps-navy'
                : 'text-slate-600 hover:text-mtps-navy'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {vista === 'escritorio' ? (
        <div
          className={
            cols === 1
              ? 'grid min-h-[70vh] grid-cols-1 gap-3'
              : 'grid min-h-[70vh] grid-cols-12 gap-3'
          }
        >
          <div
            className={
              cols === 3 ? 'col-span-3' : cols === 2 ? 'col-span-4' : 'col-span-1'
            }
          >
            <PanelOmniIzqCc
              tab={omniTab}
              onTabChange={setOmniTab}
              llamada={llamada}
              onLlamadaChange={setLlamada}
              onAplicarAni={onAplicarAni}
              bridgeStatus={bridgeStatus}
              keyHistorial={keyHistorial}
              refreshHistorial={refreshHist}
              canAccessBuzones={puedeBuzones}
              agenteEmail={agenteEmail}
              onAtenderCorreo={onAtenderCorreo}
              onConteoPendientes={onConteoPendientes}
            />
          </div>
          <div
            className={
              cols === 3
                ? 'col-span-6 min-h-[32rem]'
                : cols === 2
                  ? 'col-span-8 min-h-[32rem]'
                  : 'col-span-1 min-h-[32rem]'
            }
          >
            <div className="flex h-full min-h-0 flex-col gap-2">
              <TarjetaKpiAgenteCc kpi={kpiAgente} variant="captura" />
              <div className="min-h-0 min-w-0 flex-1">
            <FormularioCapturaCc
              agenteEmail={agenteEmail}
              telefonoLlamada={telefonoCaptura || llamada.telefono}
              callId={llamada.callId}
              llamadaEnCurso={llamada.enCurso}
              origenOmni={omniTab}
              prefillCorreo={prefillCorreo}
              onPrefillConsumido={() => setPrefillCorreo(null)}
              llamadaRecuperada={llamadaRecuperada}
              onQuitarLlamadaRecuperada={() => setLlamadaRecuperada(null)}
              getLlamadaDiaId={() => llamadaFsId.current}
              onIdentificado={onIdentificado}
              bloqueadoPausa={pausaBloqueante}
              onFinalizarPausa={finalizarPausaActual}
              onRegistrada={(gid, _caso, key) => {
                const recuperada = llamadaRecuperadaRef.current
                if (recuperada) {
                  // Llamada anterior registrada a posteriori: solo se vincula ESA llamada.
                  // No se tocan la llamada en curso ni las abiertas del colaborador.
                  setLlamadaRecuperada(null)
                  if (key) setKeyHistorial(key)
                  setRefreshHist((n) => n + 1)
                  setRefreshLista((n) => n + 1)
                  if (gid) {
                    void vincularGestionALlamadaCc(recuperada.llamadaId, gid).catch(
                      () => undefined
                    )
                  }
                  return
                }
                evidencia.onGestionCerrada()
                if (key) setKeyHistorial(key)
                setRefreshHist((n) => n + 1)
                setRefreshLista((n) => n + 1)
                atendidaUiRef.current = true
                const lid = llamadaFsId.current
                const enLlamada = omniTab === 'llamada'
                const hayLlamadaActiva =
                  enLlamada &&
                  (llamada.enCurso ||
                    llamada.fase === 'ENTRANTE' ||
                    llamada.fase === 'ATENDIENDO')
                // Al registrar gestión: cerrar todas las abiertas del agente (incluye huérfanas).
                void cerrarLlamadasAbiertasAgenteCc({
                  agenteEmail,
                  atendidaUi: true,
                  gestionId: gid,
                }).catch(() => undefined)
                if (lid && gid && !hayLlamadaActiva) {
                  void vincularGestionALlamadaCc(lid, gid).catch(() => undefined)
                }
                llamadaFsId.current = null
                limpiarSnapshotEscritorioCc()
                if (enLlamada) {
                  setTelefonoCaptura('')
                  if (hayLlamadaActiva) {
                    setLlamada((prev) => ({
                      ...prev,
                      enCurso: false,
                      iniciadoEn: null,
                      fase: 'FINALIZADA',
                    }))
                  } else {
                    setLlamada((prev) => ({
                      ...LLAMADA_INICIAL,
                      extension: prev.extension,
                    }))
                  }
                }
              }}
            />
              </div>
            </div>
          </div>
          <div
            className={
              cols === 3
                ? 'col-span-3 flex flex-col gap-3'
                : cols === 2
                  ? 'col-span-12 flex flex-col gap-3 sm:flex-row sm:items-start'
                  : 'col-span-1 flex flex-col gap-3'
            }
          >
            <div className={cols === 2 ? 'min-w-0 flex-1' : undefined}>
              <PanelEstadoOperativoCc
                llamada={llamada}
                onMarcarAtendiendo={marcarAtendiendo}
                pausaActiva={pausaActiva}
                onFinalizarPausa={finalizarPausaActual}
              />
            </div>
            <div
              className={
                cols === 2 ? 'min-h-[14rem] min-w-0 flex-1' : 'min-h-[14rem] flex-1'
              }
            >
              <PanelHistorialAgenteCc
                agenteEmail={agenteEmail}
                refreshToken={refreshLista}
                buzonDia={buzonDia}
                kpi={kpiAgente}
                onRegistrarLlamada={onRegistrarLlamadaPendiente}
                llamadaEnCurso={llamada.enCurso}
              />
            </div>
            <div
              className={
                cols === 2 ? 'min-h-[10rem] min-w-0 flex-1' : 'min-h-[10rem]'
              }
            >
              <PanelAlertasCc />
            </div>
          </div>
        </div>
      ) : null}

      {vista === 'mis' ? (
        <ListaGestionesCc
          agenteEmail={agenteEmail}
          refreshToken={refreshLista}
          onAtenderCorreo={onAtenderCorreo}
        />
      ) : null}

      {vista === 'mensajes' ? <PanelMensajesCc agenteEmail={agenteEmail} /> : null}
    </div>
  )
}
