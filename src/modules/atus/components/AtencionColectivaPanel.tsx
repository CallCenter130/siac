/**
 * Pool de atención colectiva: empresa, servicio y emisión.
 * La identificación de DUIs se hace en el formulario ATUS (switch Ticket colectivo).
 */
import { useMemo, useState } from 'react'
import type { ServicioDisponible } from '@/modules/presencial/hooks/useCatalogoPresencial'
import { construirKeyAtus } from '@/modules/presencial/lib/documentoIdentidad'
import { emitirGrupoEmpresa } from '@/modules/presencial/api/turnos'

export type MiembroPoolColectivo = {
  keyAtus: string
  docNorm: string
  nombreCompleto: string
  fuente: 'padron' | 'espejo' | 'alta'
  esRepresentante: boolean
}

type Props = {
  sedeId: string
  servicios: ServicioDisponible[]
  pool: MiembroPoolColectivo[]
  onPoolChange: (next: MiembroPoolColectivo[]) => void
  canWrite?: boolean
  busy?: boolean
  onBusy?: (v: boolean) => void
  onOk?: (msg: string) => void
  onWarn?: (msg: string) => void
  /** Tras emitir con éxito (limpia pool externo). */
  onEmitido?: () => void
}

export function AtencionColectivaPanel({
  sedeId,
  servicios,
  pool,
  onPoolChange,
  canWrite = true,
  busy = false,
  onBusy,
  onOk,
  onWarn,
  onEmitido,
}: Props) {
  const [empresa, setEmpresa] = useState('')
  const [servicioId, setServicioId] = useState('')
  const [localBusy, setLocalBusy] = useState(false)
  const [ultimoGrupo, setUltimoGrupo] = useState<{
    grupoId: string
    etiqueta: string
    codigos: string[]
    repCodigo?: string
  } | null>(null)
  const working = busy || localBusy

  function setWorking(v: boolean) {
    setLocalBusy(v)
    onBusy?.(v)
  }

  const hayRepresentante = pool.some((p) => p.esRepresentante)
  const puedeEmitir =
    Boolean(sedeId) &&
    empresa.trim().length > 0 &&
    pool.length > 0 &&
    hayRepresentante &&
    Boolean(servicioId.trim())

  const resumenPool = useMemo(() => {
    const rep = pool.find((p) => p.esRepresentante)
    return {
      total: pool.length,
      repLabel: rep ? `${rep.nombreCompleto} (${rep.docNorm})` : null,
    }
  }, [pool])

  const emitHint = useMemo(() => {
    if (!sedeId) return 'Seleccione sede'
    if (!empresa.trim()) return 'Indique empresa / lote'
    if (!pool.length) return 'Use «Gestión colectiva» tras identificar cada DUI'
    if (!hayRepresentante) return 'Marque el representante (radio)'
    if (!servicioId.trim()) return 'Seleccione el servicio destino'
    return null
  }, [sedeId, empresa, pool.length, hayRepresentante, servicioId])

  function marcarRepresentante(keyAtus: string) {
    onPoolChange(pool.map((p) => ({ ...p, esRepresentante: p.keyAtus === keyAtus })))
  }

  function quitarDelPool(keyAtus: string) {
    const next = pool.filter((p) => p.keyAtus !== keyAtus)
    if (next.length && !next.some((p) => p.esRepresentante)) {
      next[0] = { ...next[0], esRepresentante: true }
    }
    onPoolChange(next)
  }

  async function emitir() {
    if (!puedeEmitir) {
      onWarn?.(emitHint || 'Complete empresa, pool y servicio')
      return
    }
    const servicio = servicios.find((s) => s.servicioId === servicioId)
    if (!servicio) {
      onWarn?.('Seleccione un servicio destino válido')
      return
    }
    setWorking(true)
    try {
      const r = await emitirGrupoEmpresa({
        sedeId,
        colaId: servicio.cola.colaId,
        servicioId: servicio.servicioId,
        prefijo: servicio.cola.prefijoTicket || servicio.cola.codigo || 'A',
        empresa,
        miembros: pool.map((p) => ({
          documento: p.docNorm,
          nombre: p.nombreCompleto,
          keyAtus: p.keyAtus || construirKeyAtus('DUI-', p.docNorm),
          tipoDoc: 'DUI-',
          esRepresentante: p.esRepresentante,
        })),
        edificio: servicio.cola.edificio,
        nivel: servicio.cola.nivel,
        zonaLabel: servicio.cola.zonaLabel,
        prioridad: true,
      })
      const codigos = r.emitidos.map((e) => e.turno.codigo).join(', ')
      const rep = r.emitidos.find((e) => e.turno.grupoEsRepresentante)
      onOk?.(
        `Código de grupo ${r.grupoId} (${r.grupoEtiqueta})` +
          (rep ? ` · representante ${rep.turno.codigo}` : '') +
          ` · ${r.emitidos.length} turnos individuales: ${codigos}` +
          (r.errores.length ? ` · ${r.errores.length} con error` : '')
      )
      setUltimoGrupo({
        grupoId: r.grupoId,
        etiqueta: r.grupoEtiqueta,
        codigos: r.emitidos.map((e) => e.turno.codigo),
        repCodigo: rep?.turno.codigo,
      })
      setEmpresa('')
      setServicioId('')
      onEmitido?.()
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e || '')
      if (/permission-denied|Missing or insufficient permissions/i.test(raw)) {
        onWarn?.(
          'Firestore rechazó la emisión del grupo. Desplegá las rules actualizadas (grupoId / grupoEsRepresentante) vía Actions → Deploy SIAC — Firestore rules.'
        )
      } else {
        onWarn?.(raw || 'No se pudo emitir el grupo')
      }
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-sky-200 bg-sky-50/80 p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-sky-950">Pool colectivo</h4>
        <span className="text-[10px] text-sky-800">
          {resumenPool.total}/40
          {resumenPool.repLabel ? ` · Rep: ${resumenPool.repLabel}` : ' · Sin representante'}
        </span>
      </div>

      <label className="block text-xs">
        <span className="mb-0.5 block font-medium">Empresa / lote</span>
        <input id="atencioncolectivapanel-empresa" name="atencioncolectivapanel-empresa"
          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
          value={empresa}
          onChange={(e) => setEmpresa(e.target.value)}
          placeholder="Ej. Constructora XYZ"
          disabled={working || !canWrite}
        />
      </label>

      <div className="rounded-lg border border-sky-100 bg-white p-2">
        {pool.length === 0 ? (
          <p className="text-[11px] text-slate-500">
            Identifique cada DUI arriba y pulse «Gestión colectiva» para agregarlo al pool.
          </p>
        ) : (
          <ul className="max-h-40 space-y-1 overflow-y-auto">
            {pool.map((p) => (
              <li
                key={p.keyAtus}
                className="flex items-center gap-2 rounded border border-slate-100 px-2 py-1 text-xs"
              >
                <input id={`atencioncolectivapanel-esrepresentante-${p.keyAtus}`} name={`atencioncolectivapanel-esrepresentante-${p.keyAtus}`}
                  type="radio"
                 
                  checked={p.esRepresentante}
                  onChange={() => marcarRepresentante(p.keyAtus)}
                  disabled={working || !canWrite}
                  title="Representante"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-800">
                    {p.nombreCompleto}
                    {p.esRepresentante ? (
                      <span className="ml-1 text-[10px] font-bold text-sky-700">· REP</span>
                    ) : null}
                  </p>
                  <p className="font-mono text-[10px] text-slate-500">{p.docNorm}</p>
                </div>
                <button
                  type="button"
                  className="text-[10px] font-semibold text-rose-700 disabled:opacity-40"
                  disabled={working || !canWrite}
                  onClick={() => quitarDelPool(p.keyAtus)}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="block text-xs">
        <span className="mb-0.5 block font-medium">Servicio destino</span>
        <select id="atencioncolectivapanel-servicioid" name="atencioncolectivapanel-servicioid"
          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
          value={servicioId}
          onChange={(e) => setServicioId(e.target.value)}
          disabled={working || !canWrite || !servicios.length}
        >
          <option value="">Seleccione…</option>
          {servicios.map((s) => (
            <option key={s.servicioId} value={s.servicioId}>
              {s.nombre} → {s.cola.nombre}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className="w-full rounded bg-sky-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
        disabled={working || !canWrite || !puedeEmitir}
        onClick={() => void emitir()}
      >
        Emitir grupo ({pool.length || 0} turnos)
      </button>
      {emitHint && canWrite ? (
        <p className="text-center text-[10px] text-amber-800">{emitHint}</p>
      ) : null}

      {ultimoGrupo ? (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
            Código de grupo (compartido)
          </p>
          <p className="font-display text-xl font-bold tracking-wide">{ultimoGrupo.grupoId}</p>
          <p className="mt-1 text-xs">
            {ultimoGrupo.etiqueta}
            {ultimoGrupo.repCodigo ? ` · representante ${ultimoGrupo.repCodigo}` : ''}
          </p>
          <p className="mt-2 text-[11px] text-emerald-900">
            Cada persona tiene su turno en fila/TV:{' '}
            <span className="font-mono font-semibold">{ultimoGrupo.codigos.join(', ')}</span>
          </p>
          <button
            type="button"
            className="mt-2 text-[10px] font-semibold text-emerald-800 underline"
            onClick={() => setUltimoGrupo(null)}
          >
            Cerrar
          </button>
        </div>
      ) : null}
    </div>
  )
}
