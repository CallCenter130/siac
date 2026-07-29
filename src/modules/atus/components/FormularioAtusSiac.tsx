import { useEffect, useMemo, useState } from 'react'
import { useIdentity } from '@/core'
import type { CiudadanoDoc, ListaMaestraDoc } from '@/types/siac'
import type { Turno } from '@/types/turnos'
import { MtpsLogo } from '@/modules/shared-ui'
import { fetchListasMaestras } from '@/modules/mantenimiento/api/catalog'
import { BotoneraServicios } from '@/modules/presencial/components/BotoneraServicios'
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
import { crearTurno, fechaOperativa, fetchTurnosDelDia, reencolarTurno } from '@/modules/presencial/api/turnos'
import { buscarCiudadano, upsertCiudadano } from '../api/ciudadanos'
import { comentarioObligatorio, registrarGestion } from '../api/gestiones'

export type FormularioAtusSiacProps = {
  /** Turno en mano (Ventanilla REG). null = recepción directa /atus */
  turno?: Turno | null
  sedeIdInicial?: string
  currentEmail?: string
  canWrite?: boolean
  /** Tras resolver (emitir/reencolar + gestión). */
  onResuelto?: (info: { turnoId?: string; keyAtus: string; gestionId?: string }) => void
}

type Pestana = 'atencion' | 'visitante'

function listasPorCategoria(listas: ListaMaestraDoc[], cat: string) {
  return listas
    .filter((l) => l.codCategoria === cat && l.activo !== false)
    .sort((a, b) => a.orden - b.orden || a.lista.localeCompare(b.lista))
}

/**
 * Formulario ATUS-SIAC (componente autónomo).
 * Montajes: /atus (turno=null) y panel Ventanilla cuando cola = REG.
 */
export function FormularioAtusSiac({
  turno = null,
  sedeIdInicial = '',
  currentEmail,
  canWrite = true,
  onResuelto,
}: FormularioAtusSiacProps) {
  const { identity } = useIdentity()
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
  const [ciudadano, setCiudadano] = useState<CiudadanoDoc | null>(null)
  const [buscado, setBuscado] = useState(false)
  /** Origen del último hit: padron | espejo | null (no encontrado) */
  const [origenBusqueda, setOrigenBusqueda] = useState<'padron' | 'espejo' | null>(null)

  const [pestana, setPestana] = useState<Pestana>('atencion')
  const [prioridad, setPrioridad] = useState(false)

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
  const [msg, setMsg] = useState<string | null>(null)
  const [servicioSel, setServicioSel] = useState<ServicioDisponible | null>(null)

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
    if (sedeIdInicial && !sedeId) setSedeId(sedeIdInicial)
  }, [sedeIdInicial, sedeId, setSedeId])

  // Prefill desde turno llamado (Fase 2 kiosco → REG)
  useEffect(() => {
    if (!turno) return
    if (turno.ciudadanoTipoDoc) {
      setTipoDoc(turno.ciudadanoTipoDoc as TipoDocumentoAtus)
    }
    if (turno.ciudadanoDocNorm) setNumero(turno.ciudadanoDocNorm)
    if (turno.ciudadanoNombre) {
      const parts = turno.ciudadanoNombre.trim().split(/\s+/)
      if (parts.length >= 2) {
        setNombres(parts.slice(0, Math.ceil(parts.length / 2)).join(' '))
        setApellidos(parts.slice(Math.ceil(parts.length / 2)).join(' '))
      } else {
        setNombres(turno.ciudadanoNombre)
      }
    }
    if (turno.ciudadanoKeyAtus) {
      void buscarCiudadano({ keyAtus: turno.ciudadanoKeyAtus }).then((r) => {
        if (r.ciudadano) {
          aplicarCiudadano(r.ciudadano)
          setOrigenBusqueda(r.fuente === 'espejo' ? 'espejo' : 'padron')
        }
        setBuscado(true)
      })
    }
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
    setTelContacto(c.telefono || '')
    setEmailContacto(c.correo || '')
  }

  function limpiarVisitante() {
    setCiudadano(null)
    setBuscado(false)
    setOrigenBusqueda(null)
    setNumero('')
    setNombres('')
    setApellidos('')
    setSexo('')
    setTelefono('')
    setCorreo('')
    setCaracteristica('NINGUNA')
    setServicioSel(null)
    setMsg(null)
  }

  async function buscar() {
    setBusy(true)
    setMsg(null)
    setBuscado(false)
    setOrigenBusqueda(null)
    try {
      if (!numero.trim()) {
        setMsg('Ingrese el número de documento')
        return
      }
      const docNorm = normalizarNumeroDocumento(tipoDoc, numero)
      if (!numeroDocumentoValido(tipoDoc, docNorm)) {
        setMsg('Número de documento inválido para el tipo seleccionado')
        return
      }

      const result = await buscarCiudadano({ tipoDoc, numero })
      setBuscado(true)
      if (result.ciudadano) {
        aplicarCiudadano(result.ciudadano)
        setOrigenBusqueda(result.fuente === 'espejo' ? 'espejo' : 'padron')
        setMsg(
          result.fuente === 'espejo'
            ? `Encontrado en espejo ATUS · ${result.ciudadano.keyAtus}. Verifique nombres/apellidos y complete sexo.`
            : `Identificado en padrón · ${result.ciudadano.nombreCompleto}`
        )
      } else {
        setCiudadano(null)
        setNombres('')
        setApellidos('')
        setSexo('')
        setTelefono('')
        setCorreo('')
        setCaracteristica('NINGUNA')
        setOrigenBusqueda(null)
        setMsg('No existe en el padrón ni en el espejo. Complete los datos para registrarlo.')
      }
    } catch (err: unknown) {
      setBuscado(true)
      setCiudadano(null)
      setOrigenBusqueda(null)
      setMsg(err instanceof Error ? err.message : 'Error al buscar')
    } finally {
      setBusy(false)
    }
  }

  async function asegurarCiudadano(): Promise<CiudadanoDoc> {
    if (!canWrite) throw new Error('Sin permiso de escritura')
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
      },
      currentEmail
    )
  }

  async function resolverTurno(
    civ: CiudadanoDoc,
    servicio: ServicioDisponible
  ): Promise<{ turnoId: string; reencolado: boolean }> {
    // Si hay turno en mano (REG) → reencolar
    if (turno?.turnoId) {
      const t = await reencolarTurno(turno.turnoId, servicio.cola.colaId)
      return { turnoId: t.turnoId, reencolado: true }
    }

    // Buscar turno REG activo del mismo keyAtus hoy (kiosco ya emitió)
    if (sedeId) {
      const fecha = fechaOperativa()
      // Escaneo acotado: colas de la sede vía oferta (incluye REG si existe)
      const colasUnicas = Array.from(new Set(oferta.map((s) => s.cola.colaId)))
      for (const colaId of colasUnicas) {
        if (!/REG|RU|registro/i.test(colaId) && !/registro/i.test(colaId)) {
          // también revisar por nombre de cola
        }
        const delDia = await fetchTurnosDelDia(sedeId, colaId, fecha)
        const candidato = delDia.find(
          (t) =>
            t.ciudadanoKeyAtus === civ.keyAtus &&
            (t.estado === 'ESPERA' || t.estado === 'LLAMADO' || t.estado === 'ATENDIENDO') &&
            (t.requiereRegistro || /REG|RU/i.test(t.colaId))
        )
        if (candidato) {
          const t = await reencolarTurno(candidato.turnoId, servicio.cola.colaId)
          return { turnoId: t.turnoId, reencolado: true }
        }
      }
    }

    // Sin ticket previo → crear turno nuevo (Fase 1 / walk-in)
    const emitido = await crearTurno({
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
    return { turnoId: emitido.turno.turnoId, reencolado: false }
  }

  async function enviar() {
    if (!sedeId) {
      setMsg('Seleccione sede')
      return
    }
    if (!servicioSel && valorExtra !== 'CORRESPONDENCIA' && !['V_PERS', 'V_COLAB', 'PROVEEDORES', 'CFL'].includes(tramiteCod)) {
      // Bitácora pura puede no requerir botonera; el resto sí
      if (!['CORRESPONDENCIA', 'V_PERS', 'V_COLAB', 'PROVEEDORES', 'CFL'].includes(tramiteCod)) {
        setMsg('Seleccione un servicio en la pestaña Atención')
        setPestana('atencion')
        return
      }
    }
    if (!tramiteCod) {
      setMsg('Seleccione trámite en la pestaña Visitante')
      setPestana('visitante')
      return
    }

    setBusy(true)
    setMsg(null)
    try {
      const civ = await asegurarCiudadano()
      setCiudadano(civ)

      const dir = direcciones.find((d) => d.codLista === oficinaCod)
      const audi = audiencias.find((a) => a.codLista === tipoAudiencia)
      const tc = tiposCorr.find((c) => c.codLista === tipoCorr)

      let turnoId: string | undefined
      let reencolado = false
      if (servicioSel) {
        const r = await resolverTurno(civ, servicioSel)
        turnoId = r.turnoId
        reencolado = r.reencolado
      }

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
        turnoId,
        sedeId,
        agenteEmail: currentEmail || 'desconocido@mtps.gob.sv',
      })

      setMsg(
        turnoId
          ? `${reencolado ? 'Reencolado' : 'Turno emitido'} · gestión ${gestion.gestionId}`
          : `Gestión registrada · ${gestion.gestionId}`
      )
      onResuelto?.({ turnoId, keyAtus: civ.keyAtus, gestionId: gestion.gestionId })
      if (!turno) {
        // Recepción directa: limpiar para siguiente visitante
        limpiarVisitante()
        setTramiteCod('')
        setProviene('')
        setComentario('')
        setServicioSel(null)
      }
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : 'No se pudo completar')
    } finally {
      setBusy(false)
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

  const visitanteListo = Boolean(ciudadano || (buscado && nombres.trim() && apellidos.trim() && numero.trim()))

  return (
    <div className="space-y-4">
      <header className="relative overflow-hidden rounded-2xl border border-mtps-navy/10 bg-gradient-to-br from-[#111E60] via-[#1A2A75] to-[#243a8c] px-5 py-5 text-white shadow-sm sm:px-7">
        <div className="flex flex-wrap items-center gap-4">
          <MtpsLogo className="h-14" variant="dark" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
              {identity.acronimo || 'SIAC'} · Atención al Usuario
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight">ATUS-SIAC</h2>
            <p className="mt-1 max-w-2xl text-sm text-white/80">
              {identity.nombreOficial || 'Sistema Integral de Atención al Ciudadano'}
            </p>
          </div>
        </div>
      </header>

      <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-mtps-navy/20 pb-2">
          <h3 className="font-display text-base font-bold text-mtps-navy">Datos del Visitante</h3>
          <label className="text-xs">
            <span className="siac-field-label">Sede</span>
            <select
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
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Tipo documento *</span>
            <select
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              value={tipoDoc}
              onChange={(e) => setTipoDoc(e.target.value as TipoDocumentoAtus)}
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
            <input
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
          <label className="text-sm">
            <span className="siac-field-label">Nombres *</span>
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
              value={nombres}
              onChange={(e) => setNombres(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Apellidos *</span>
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Sexo</span>
            <select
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
            <select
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
            <input
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Correo electrónico (opcional)</span>
            <input
              type="email"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              disabled={busy || !canWrite}
            />
          </label>
        </div>

        {keyPreview ? (
          <p className="mt-2 font-mono text-xs text-slate-500">KEY_ATUS · {keyPreview}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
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
        </div>

        {buscado && origenBusqueda === 'padron' && ciudadano ? (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950" role="status">
            Existe en padrón · {ciudadano.nombreCompleto} ({ciudadano.keyAtus})
          </p>
        ) : null}
        {buscado && origenBusqueda === 'espejo' && ciudadano ? (
          <p className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950" role="status">
            Existe en espejo ATUS · {ciudadano.nombreCompleto} ({ciudadano.keyAtus}). Verifique nombres/apellidos y complete sexo.
          </p>
        ) : null}
        {buscado && !ciudadano ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
            No existe. Complete Nombres, Apellidos y Sexo para registrarlo.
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
      </div>

      {pestana === 'atencion' ? (
        <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-display text-base font-bold text-mtps-navy">Servicios de la sede</h3>
          {!visitanteListo ? (
            <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              Busque o complete los datos del visitante antes de asignar cola.
            </p>
          ) : (
            <>
              <label className="mb-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={prioridad}
                  onChange={(e) => setPrioridad(e.target.checked)}
                  disabled={busy}
                />
                Atención preferencial
              </label>
              {servicioSel ? (
                <p className="mb-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  Seleccionado: <strong>{servicioSel.nombre}</strong> → cola {servicioSel.cola.nombre}
                  <button
                    type="button"
                    className="ml-2 underline"
                    onClick={() => setServicioSel(null)}
                  >
                    cambiar
                  </button>
                </p>
              ) : null}
              <BotoneraServicios
                servicios={servicios}
                loading={ofertaLoading}
                error={ofertaError}
                disabled={busy || !canWrite}
                requiereRegistro={false}
                leyendaDirecto="Asignar a esta cola"
                onSelect={setServicioSel}
              />
            </>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-mtps-line bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-display text-base font-bold text-mtps-navy">Datos de la visita</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Trámite *</span>
              <select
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
              <select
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
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                value={proviene}
                onChange={(e) => setProviene(e.target.value)}
                disabled={busy}
                placeholder="Institución / dependencia de origen"
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Teléfono contacto (opcional)</span>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                value={telContacto}
                onChange={(e) => setTelContacto(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="text-sm">
              <span className="siac-field-label">Email contacto (opcional)</span>
              <input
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
              <textarea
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
                <select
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
                  <input
                    type="date"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={fechaDocumento}
                    onChange={(e) => setFechaDocumento(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  <span className="siac-field-label">Referencia</span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    value={refDocumento}
                    onChange={(e) => setRefDocumento(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  <span className="siac-field-label">Remitente *</span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                    value={remitente}
                    onChange={(e) => setRemitente(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm">
                  <span className="siac-field-label">Destinatario *</span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                    value={destinatario}
                    onChange={(e) => setDestinatario(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm sm:col-span-2">
                  <span className="siac-field-label">Asunto *</span>
                  <input
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 uppercase"
                    value={asunto}
                    onChange={(e) => setAsunto(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label className="text-sm sm:col-span-2">
                  <span className="siac-field-label">Tipo correspondencia *</span>
                  <select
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
        </section>
      )}

      {msg ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            msg.includes('emitido') || msg.includes('Reencolado') || msg.includes('registrada') || msg.startsWith('Identificado')
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
          role="status"
        >
          {msg}
        </p>
      ) : null}

      <button
        type="button"
        className="w-full rounded-xl bg-mtps-navy px-4 py-3 text-sm font-bold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
        disabled={busy || !canWrite || !visitanteListo || !tramiteCod}
        onClick={() => void enviar()}
      >
        {busy ? 'Procesando…' : turno ? 'Registrar y reencolar' : 'Registrar y asignar turno'}
      </button>
    </div>
  )
}
