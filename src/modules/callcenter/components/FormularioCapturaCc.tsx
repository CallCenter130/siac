import { useEffect, useState } from 'react'
import type { CiudadanoDoc, SexoCiudadano } from '@/types/siac'
import {
  TIPOS_DOCUMENTO_ATUS,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import { resolverCiudadanoCc } from '../api/ciudadanosCc'
import {
  registrarGestionCc,
  type DatosEmpresaCc,
  type SeccionServicioCc,
} from '../api/gestionesCc'
import {
  CC_CANALES,
  CC_ESTADOS,
  CC_TIPOS_SERVICIO,
  panelParaTipoServicio,
} from '../lib/catalogosCc'
import { CC_TIPOS_CONTACTO } from '../lib/identidadCc'
import { SeccionServicioCcForm } from './SeccionServicioCcForm'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type ModoId = 'documento' | 'telefono' | 'anonimo'

type Props = {
  agenteEmail: string
  telefonoLlamada?: string
  callId?: string
  onIdentificado?: (ciudadano: CiudadanoDoc | null) => void
  onRegistrada?: (gestionId: string, casoId?: string, keyAtus?: string) => void
}

export function FormularioCapturaCc({
  agenteEmail,
  telefonoLlamada = '',
  callId = '',
  onIdentificado,
  onRegistrada,
}: Props) {
  const [modoId, setModoId] = useState<ModoId>('documento')
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus>('DUI-')
  const [numero, setNumero] = useState('')
  const [telefonoId, setTelefonoId] = useState('')
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [sexo, setSexo] = useState<SexoCiudadano | ''>('')
  const [tipoContacto, setTipoContacto] = useState('')
  const [ciudadano, setCiudadano] = useState<CiudadanoDoc | null>(null)

  const [canal, setCanal] = useState<string>(CC_CANALES[0])
  const [subcanal, setSubcanal] = useState('')
  const [tipoServicio, setTipoServicio] = useState<string>(CC_TIPOS_SERVICIO[0])
  const [servicios, setServicios] = useState('')
  const [seccion, setSeccion] = useState<SeccionServicioCc | null>(null)
  const [datosEmpresa, setDatosEmpresa] = useState<DatosEmpresaCc | null>(null)
  const [comentarioUsuario, setComentarioUsuario] = useState('')
  const [respuestaColaborador, setRespuestaColaborador] = useState('')
  const [estado, setEstado] = useState<string>('ABIERTA')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (telefonoLlamada.trim()) {
      setTelefonoId((prev) => prev || telefonoLlamada)
    }
  }, [telefonoLlamada])

  function aplicarCiudadano(c: CiudadanoDoc | null) {
    setCiudadano(c)
    if (c) {
      setNombres(c.nombres)
      setApellidos(c.apellidos)
      setSexo(c.sexo || '')
      if (c.telefono) setTelefonoId(c.telefono)
    }
    onIdentificado?.(c)
  }

  async function onBuscar() {
    setErr(null)
    setMsg(null)
    try {
      const result = await resolverCiudadanoCc({
        modo: modoId === 'anonimo' ? 'telefono' : modoId,
        tipoDoc,
        numero,
        telefono: modoId === 'documento' ? telefonoLlamada || telefonoId : telefonoId || telefonoLlamada,
        altaSiFalta: false,
        agenteEmail,
      })
      aplicarCiudadano(result.ciudadano)
      setMsg(
        `${result.fuente === 'padron' ? 'Padrón' : result.fuente}: ${result.ciudadano.nombreCompleto} (${result.ciudadano.keyAtus})`
      )
    } catch (e) {
      aplicarCiudadano(null)
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function onAltaRapida() {
    setErr(null)
    setMsg(null)
    setBusy(true)
    try {
      const result = await resolverCiudadanoCc({
        modo: modoId,
        tipoDoc,
        numero,
        telefono: telefonoId || telefonoLlamada,
        nombres,
        apellidos,
        sexo: sexo || undefined,
        altaSiFalta: true,
        agenteEmail,
      })
      aplicarCiudadano(result.ciudadano)
      setMsg(
        result.creado
          ? `Alta: ${result.ciudadano.nombreCompleto} (${result.ciudadano.keyAtus})`
          : `Ya existía: ${result.ciudadano.nombreCompleto}`
      )
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function validarSeccion(): string | null {
    const panel = panelParaTipoServicio(tipoServicio)
    if (panel === 'inspeccion') {
      if (!datosEmpresa?.nombre?.trim() || !datosEmpresa?.direccion?.trim()) {
        return 'Inspección: nombre y dirección de empresa son obligatorios'
      }
    }
    return null
  }

  async function onFinalizar(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    setMsg(null)
    if (!ciudadano?.keyAtus) {
      setErr('Identifique o registre al ciudadano antes de finalizar')
      return
    }
    const secErr = validarSeccion()
    if (secErr) {
      setErr(secErr)
      return
    }
    setBusy(true)
    try {
      const seccionFinal: SeccionServicioCc = {
        ...(seccion || { tipo: tipoServicio }),
        tipo: tipoServicio,
      }
      if (panelParaTipoServicio(tipoServicio) === 'sinPanel' && !seccionFinal.detalle) {
        seccionFinal.detalle = 'Sección sin campos adicionales'
      }

      const docG = await registrarGestionCc({
        keyAtus: ciudadano.keyAtus,
        canal,
        subcanal: subcanal || undefined,
        tipoServicio,
        servicios:
          servicios ||
          (seccionFinal.tramites?.length ? seccionFinal.tramites.join('; ') : undefined),
        comentarioUsuario,
        respuestaColaborador,
        telefonoLlamada: telefonoLlamada || telefonoId || undefined,
        callId: callId || undefined,
        estado,
        prioridad: estado === 'DERIVADA_PRESENCIAL' ? 'URGENTE' : 'NORMAL',
        agenteEmail,
        datosEmpresa,
        datosExtra: {
          seccionServicio: seccionFinal,
          anonimo: modoId === 'anonimo',
          tipoContacto: tipoContacto || undefined,
          origenCaptura: 'SIAC_ESCRITORIO',
        },
      })
      setMsg(`Gestión registrada · ${docG.gestionId} · caso ${docG.casoId}`)
      setComentarioUsuario('')
      setRespuestaColaborador('')
      setServicios('')
      setSeccion(null)
      setDatosEmpresa(null)
      setEstado('ABIERTA')
      onRegistrada?.(docG.gestionId, docG.casoId, ciudadano.keyAtus)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(ev) => void onFinalizar(ev)}
      className="flex h-full flex-col gap-3 overflow-y-auto border border-mtps-line bg-white p-3"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
        Captura de gestión
      </p>

      {/* Identidad */}
      <div className="space-y-2 rounded-lg border border-mtps-line bg-mtps-mist/20 p-3">
        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              ['documento', 'Documento'],
              ['telefono', 'Teléfono'],
              ['anonimo', 'Anónimo'],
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
              placeholder="Número"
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
          <input
            className={`${field} font-mono`}
            placeholder="Teléfono (7–8 dígitos)"
            value={telefonoId || telefonoLlamada}
            onChange={(e) => setTelefonoId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void onBuscar()
              }
            }}
          />
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Nombres</span>
            <input
              className={field}
              value={nombres}
              onChange={(e) => setNombres(e.target.value.toUpperCase())}
              disabled={modoId === 'anonimo'}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Apellidos</span>
            <input
              className={field}
              value={apellidos}
              onChange={(e) => setApellidos(e.target.value.toUpperCase())}
              disabled={modoId === 'anonimo'}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Sexo</span>
            <select
              className={field}
              value={sexo}
              onChange={(e) => setSexo(e.target.value as SexoCiudadano | '')}
            >
              <option value="">—</option>
              <option value="H">Hombre</option>
              <option value="M">Mujer</option>
            </select>
          </label>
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

        <div className="flex flex-wrap gap-2">
          {modoId !== 'anonimo' ? (
            <button
              type="button"
              className="rounded-lg border border-mtps-navy px-3 py-1.5 text-xs font-medium text-mtps-navy hover:bg-white"
              onClick={() => void onBuscar()}
            >
              Buscar
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            className="rounded-lg bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
            onClick={() => void onAltaRapida()}
          >
            {modoId === 'anonimo' ? 'Crear anónimo' : 'Registrar / actualizar'}
          </button>
        </div>

        {ciudadano ? (
          <p className="text-xs text-emerald-800">
            Activo: <strong>{ciudadano.nombreCompleto}</strong> ·{' '}
            <code className="font-mono">{ciudadano.keyAtus}</code>
          </p>
        ) : null}
      </div>

      {/* Canal / tipo */}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="siac-field-label">Canal</span>
          <select className={field} value={canal} onChange={(e) => setCanal(e.target.value)}>
            {CC_CANALES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Subcanal</span>
          <input
            className={field}
            value={subcanal}
            onChange={(e) => setSubcanal(e.target.value)}
            placeholder="Opcional"
          />
        </label>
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
      </div>

      <SeccionServicioCcForm
        tipoServicio={tipoServicio}
        value={seccion}
        datosEmpresa={datosEmpresa}
        onChange={(s, e) => {
          setSeccion(s)
          setDatosEmpresa(e)
        }}
      />

      <label className="text-sm">
        <span className="siac-field-label">Servicios / resumen texto</span>
        <input className={field} value={servicios} onChange={(e) => setServicios(e.target.value)} />
      </label>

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
          {CC_ESTADOS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>

      {err ? (
        <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p>
      ) : null}
      {msg ? (
        <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
          {msg}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy || !ciudadano}
        className="mt-auto rounded-lg bg-mtps-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
      >
        {busy ? 'Guardando…' : 'Finalizar gestión'}
      </button>
    </form>
  )
}
