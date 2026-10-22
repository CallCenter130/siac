import { useEffect, useState } from 'react'
import { useAuth } from '@/core'
import { buscarCiudadano } from '@/modules/atus/api/ciudadanos'
import {
  TIPOS_DOCUMENTO_ATUS,
  type TipoDocumentoAtus,
} from '@/modules/presencial/lib/documentoIdentidad'
import { registrarGestionCc } from '../api/gestionesCc'
import {
  CC_CANALES,
  CC_PRIORIDADES,
  CC_TIPOS_SERVICIO,
} from '../lib/catalogosCc'
import { nombreRankingColaborador } from '../lib/gestionesDiaCc'
import { useEstadosCierreCc } from '../hooks/useEstadosCierreCc'

type Props = {
  agenteEmail: string
  onRegistrada?: (gestionId: string, casoId?: string) => void
}

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

export function FormularioGestionCc({ agenteEmail, onRegistrada }: Props) {
  const auth = useAuth()
  const { opciones: estadosCierre, defaultCodigo: estadoCierreDefault } = useEstadosCierreCc()
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoAtus>('DUI-')
  const [numero, setNumero] = useState('')
  const [keyAtus, setKeyAtus] = useState('')
  const [nombre, setNombre] = useState('')
  const [canal, setCanal] = useState<string>(CC_CANALES[0])
  const [subcanal, setSubcanal] = useState('')
  const [tipoServicio, setTipoServicio] = useState<string>(CC_TIPOS_SERVICIO[0])
  const [servicios, setServicios] = useState('')
  const [comentarioUsuario, setComentarioUsuario] = useState('')
  const [respuestaColaborador, setRespuestaColaborador] = useState('')
  const [telefonoLlamada, setTelefonoLlamada] = useState('')
  const [estado, setEstado] = useState<string>('CERRADA')
  const [prioridad, setPrioridad] = useState<string>('NORMAL')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    if (estadoCierreDefault) setEstado(estadoCierreDefault)
  }, [estadoCierreDefault])

  async function onBuscar() {
    setErr(null)
    setMsg(null)
    try {
      const result = await buscarCiudadano({ tipoDoc, numero })
      if (!result.ciudadano) {
        setKeyAtus('')
        setNombre('')
        setErr(
          'No hay ficha del ciudadano. Regístrelo en Ventanilla o pida apoyo a supervisión.'
        )
        return
      }
      setKeyAtus(result.ciudadano.keyAtus)
      setNombre(result.ciudadano.nombreCompleto)
      setMsg(`Ciudadano: ${result.ciudadano.nombreCompleto} (${result.ciudadano.keyAtus})`)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    setMsg(null)
    if (!keyAtus) {
      setErr('Busque e identifique al ciudadano primero')
      return
    }
    setBusy(true)
    try {
      const docG = await registrarGestionCc({
        keyAtus,
        canal,
        subcanal: subcanal || undefined,
        tipoServicio,
        servicios: servicios || undefined,
        comentarioUsuario,
        respuestaColaborador,
        telefonoLlamada: telefonoLlamada || undefined,
        estado,
        prioridad,
        agenteEmail,
        agenteNombre: nombreRankingColaborador({
          nombres: auth.profile?.nombres,
          apellidos: auth.profile?.apellidos,
          email: agenteEmail,
        }),
      })
      setMsg(`Gestión ${docG.gestionId} · caso ${docG.casoId}`)
      setComentarioUsuario('')
      setRespuestaColaborador('')
      setServicios('')
      setTelefonoLlamada('')
      setEstado(estadoCierreDefault || 'CERRADA')
      setPrioridad('NORMAL')
      onRegistrada?.(docG.gestionId, docG.casoId)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(ev) => void onSubmit(ev)} className="space-y-4">
      <div className="siac-form-panel space-y-3">
        <p className="siac-field-label">Ciudadano</p>
        <div className="flex flex-wrap gap-2">
          <select id="formulariogestioncc-tipodoc" name="formulariogestioncc-tipodoc"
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
          <input id="formulariogestioncc-numero" name="formulariogestioncc-numero"
            className={`${field} min-w-[10rem] flex-1 font-mono`}
            placeholder="Número de documento"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
          <button
            type="button"
            className="rounded-lg border border-mtps-navy px-4 py-2 text-sm font-medium text-mtps-navy hover:bg-mtps-mist"
            onClick={() => void onBuscar()}
          >
            Buscar
          </button>
        </div>
        {nombre ? (
          <p className="text-sm text-mtps-ink">
            {nombre} · <code className="text-xs">{keyAtus}</code>
          </p>
        ) : null}
      </div>

      <div className="siac-form-panel grid gap-3 sm:grid-cols-2">
        <p className="siac-field-label sm:col-span-2">Canal y servicio</p>
        <label className="text-sm">
          <span className="siac-field-label">Canal</span>
          <select id="formulariogestioncc-canal" name="formulariogestioncc-canal" className={field} value={canal} onChange={(e) => setCanal(e.target.value)}>
            {CC_CANALES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Subcanal / medio</span>
          <input id="formulariogestioncc-subcanal" name="formulariogestioncc-subcanal"
            className={field}
            value={subcanal}
            onChange={(e) => setSubcanal(e.target.value)}
            placeholder="Opcional"
          />
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Tipo de servicio</span>
          <select id="formulariogestioncc-tiposervicio" name="formulariogestioncc-tiposervicio"
            className={field}
            value={tipoServicio}
            onChange={(e) => setTipoServicio(e.target.value)}
          >
            {CC_TIPOS_SERVICIO.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Teléfono llamada</span>
          <input id="formulariogestioncc-telefonollamada" name="formulariogestioncc-telefonollamada"
            className={field}
            value={telefonoLlamada}
            onChange={(e) => setTelefonoLlamada(e.target.value)}
            placeholder="ANI / teléfono"
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="siac-field-label">Servicios / detalle</span>
          <input id="formulariogestioncc-servicios" name="formulariogestioncc-servicios" className={field} value={servicios} onChange={(e) => setServicios(e.target.value)} />
        </label>
      </div>

      <div className="siac-form-panel grid gap-3 sm:grid-cols-2">
        <p className="siac-field-label sm:col-span-2">Narrativa</p>
        <label className="text-sm sm:col-span-2">
          <span className="siac-field-label">Comentario del usuario *</span>
          <textarea id="formulariogestioncc-comentariousuario" name="formulariogestioncc-comentariousuario"
            className={`${field} min-h-[4.5rem]`}
            value={comentarioUsuario}
            onChange={(e) => setComentarioUsuario(e.target.value)}
            required
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="siac-field-label">Respuesta del colaborador *</span>
          <textarea id="formulariogestioncc-respuestacolaborador" name="formulariogestioncc-respuestacolaborador"
            className={`${field} min-h-[4.5rem]`}
            value={respuestaColaborador}
            onChange={(e) => setRespuestaColaborador(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Estado</span>
          <select id="formulariogestioncc-estado" name="formulariogestioncc-estado" className={field} value={estado} onChange={(e) => setEstado(e.target.value)}>
            {estadosCierre.map((s) => (
              <option key={s.codigo} value={s.codigo}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="siac-field-label">Prioridad</span>
          <select id="formulariogestioncc-prioridad" name="formulariogestioncc-prioridad" className={field} value={prioridad} onChange={(e) => setPrioridad(e.target.value)}>
            {CC_PRIORIDADES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>

      {err ? <p className="border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">{err}</p> : null}
      {msg ? (
        <p className="border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">{msg}</p>
      ) : null}

      <button
        type="submit"
        disabled={busy || !keyAtus}
        className="rounded-lg bg-mtps-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
      >
        {busy ? 'Guardando…' : 'Registrar gestión'}
      </button>
    </form>
  )
}
