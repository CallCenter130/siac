/**
 * Evaluación de calidad VINCULADA a una gestión: muestra el formulario original (solo lectura) y, debajo,
 * el formulario QA existente ya cargado con la referencia de la gestión. Si la gestión ya tiene su
 * evaluación (`G_{gestionId}`), la muestra en lugar del formulario (una evaluación por gestión).
 */
import { useEffect, useState } from 'react'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { leerGestionConsultaCc } from '@/modules/callcenter/api/consultaGestionesCc'
import { leerQaDeGestionCc, type MonitoreoCalidadCc } from '@/modules/callcenter/api/monitoreoCalidadCc'
import { origenEvaluacionQa, vinculoDesdeFilaConsultaCc } from '@/modules/callcenter/lib/calidadVinculadaCc'
import { hallazgosDeEvaluacionCc } from '@/modules/callcenter/lib/hallazgosCalidadCc'
import type { FilaGestionConsultaCc } from '@/modules/callcenter/lib/consultaGestionesCc'
import { DetalleGestionSoloLecturaCc } from './DetalleGestionSoloLecturaCc'
import { PanelMonitoreoCc } from './PanelMonitoreoCc'
import { PanelCorreccionCalidadCc } from './PanelCorreccionCalidadCc'

export function ResumenEvaluacionQaCc({ ev }: { ev: MonitoreoCalidadCc }) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const hallazgos = hallazgosDeEvaluacionCc(ev)
  return (
    <section className={`rounded-lg border p-3 text-sm ${ev.aprobado ? 'border-emerald-300 bg-emerald-50/60' : 'border-amber-300 bg-amber-50/60'}`}>
      <p className="font-semibold text-mtps-navy">
        Evaluación QA <span className="font-mono">{ev.folio}</span> · {ev.score}/100 · {ev.clasificacion}
        {ev.aprobado ? ' · Aprobada' : ' · No aprobada'}
      </p>
      <p className="text-xs text-slate-600">
        {ev.fecha} · Evaluó: {nombreColaborador({ email: ev.evaluadorEmail })} · Colaborador:{' '}
        {nombreColaborador({ email: ev.agenteEmail })}
      </p>
      {hallazgos.length ? (
        <p className="mt-1 text-xs text-amber-900">Hallazgos: {hallazgos.map((h) => h.etiqueta).join(' · ')}</p>
      ) : null}
      {ev.hechoObservado ? <p className="mt-1 whitespace-pre-wrap break-words text-xs"><strong>Hecho observado:</strong> {ev.hechoObservado}</p> : null}
      {ev.comentario ? <p className="mt-1 whitespace-pre-wrap break-words text-xs"><strong>Observación:</strong> {ev.comentario}</p> : null}
    </section>
  )
}

export function ModalEvaluacionVinculadaCc({
  gestionId,
  origen,
  onCerrar,
  onGuardado,
}: {
  gestionId: string
  origen: 'GESTION' | 'QUEJA'
  onCerrar: () => void
  onGuardado?: (ev: MonitoreoCalidadCc) => void
}) {
  const [fila, setFila] = useState<FilaGestionConsultaCc | null>(null)
  const [ev, setEv] = useState<MonitoreoCalidadCc | null>(null)
  const [cargando, setCargando] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [verDetalle, setVerDetalle] = useState(true)

  useEffect(() => {
    let vivo = true
    setCargando(true)
    void Promise.all([leerGestionConsultaCc(gestionId), leerQaDeGestionCc(gestionId).catch(() => null)])
      .then(([f, e]) => {
        if (!vivo) return
        setFila(f)
        setEv(e)
        if (!f) setErr('No se encontró la gestión (o no tiene permiso para leerla).')
      })
      .catch((e) => vivo && setErr(e instanceof Error ? e.message : String(e)))
      .finally(() => vivo && setCargando(false))
    return () => {
      vivo = false
    }
  }, [gestionId])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full max-w-5xl space-y-3 overflow-y-auto rounded-xl bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
            Evaluación de calidad de la gestión {fila?.ticket || ''}
          </h3>
          <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold" onClick={onCerrar}>
            Cerrar
          </button>
        </div>
        {cargando ? <p className="text-sm text-slate-500">Cargando…</p> : null}
        {err ? <p className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-800">{err}</p> : null}
        {fila ? (
          <>
            <button type="button" className="text-xs font-semibold text-mtps-navy underline" onClick={() => setVerDetalle((v) => !v)}>
              {verDetalle ? 'Ocultar formulario original' : 'Ver formulario original'}
            </button>
            {verDetalle ? <DetalleGestionSoloLecturaCc fila={fila} titulo="Formulario original de la gestión" /> : null}
            {ev ? (
              <>
                <p className="text-xs text-slate-600">Esta gestión ya tiene su evaluación de calidad (una por gestión).</p>
                <ResumenEvaluacionQaCc ev={ev} />
                {origenEvaluacionQa(ev) === 'GESTION' ? <PanelCorreccionCalidadCc ev={ev} ticket={fila.ticket} fechaSv={fila.dia} /> : null}
                {onGuardado ? (
                  <button type="button" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => onGuardado(ev)}>
                    Usar esta evaluación
                  </button>
                ) : null}
              </>
            ) : (
              <PanelMonitoreoCc
                embebido
                vinculo={vinculoDesdeFilaConsultaCc(fila, origen)}
                onGuardado={(row) => {
                  setEv(row)
                  onGuardado?.(row)
                }}
              />
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}
