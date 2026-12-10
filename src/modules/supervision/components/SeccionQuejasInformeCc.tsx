/**
 * Informe Semanal → «5. Quejas» (pantalla). Los textos van completos y con ajuste de línea:
 * los verán los involucrados, no se recortan con «…».
 */
import { notaExcluidasQuejasCc, type DetalleQuejaSemanalCc, type ResumenQuejasSemanalCc } from '@/modules/callcenter/lib/quejasInformeSemanalCc'
import {
  CLASE_ESTADO_REVISION_QUEJA,
  LABEL_ESTADO_REVISION_QUEJA,
  LABEL_RESULTADO_MONITOREO_QUEJA,
  fechaHoraSvLegible,
} from '@/modules/callcenter/lib/quejasRevisionCc'

function EstadoRevision({ q }: { q: DetalleQuejaSemanalCc }) {
  if (!q.estadoRevision) return <span className="text-slate-400">—</span>
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${CLASE_ESTADO_REVISION_QUEJA[q.estadoRevision]}`}
    >
      {LABEL_ESTADO_REVISION_QUEJA[q.estadoRevision]}
    </span>
  )
}

function DetalleRevision({ q }: { q: DetalleQuejaSemanalCc }) {
  const r = q.revision
  if (!q.estadoRevision) return null
  if (!r) {
    return <p className="text-[11px] text-amber-800">Sin revisión del supervisor todavía.</p>
  }
  return (
    <div className="space-y-0.5 text-[11px] text-slate-700">
      <p>
        <span className="font-semibold">Revisión:</span> {LABEL_ESTADO_REVISION_QUEJA[r.estado]}
        {r.revisadoPorNombre || r.revisadoPorEmail ? ` · ${r.revisadoPorNombre || r.revisadoPorEmail}` : ''}
        {r.revisadoEn ? ` · ${fechaHoraSvLegible(r.revisadoEn)}` : ''}
      </p>
      {r.comentario ? (
        <p className="whitespace-pre-wrap break-words">
          <span className="font-semibold">Comentario del supervisor:</span> {r.comentario}
        </p>
      ) : null}
      {r.resultado ? (
        <p className="whitespace-pre-wrap break-words">
          <span className="font-semibold">Resultado de Monitoreo:</span> {LABEL_RESULTADO_MONITOREO_QUEJA[r.resultado]}
          {r.observacionMonitoreo ? ` — ${r.observacionMonitoreo}` : ''}
        </p>
      ) : null}
      {r.modificadaTrasRevision ? (
        <p className="font-semibold text-amber-800">La queja se modificó después de esta revisión: conviene revisarla de nuevo.</p>
      ) : null}
    </div>
  )
}

export function SeccionQuejasInformeCc({ quejas }: { quejas: ResumenQuejasSemanalCc }) {
  const c = quejas.revisionConteo
  return (
    <section className="rounded-xl border border-mtps-line bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">5. Quejas</h3>
          <p className="text-xs text-slate-500">
            Quejas registradas en SIAC (tipo de servicio «Buzón de quejas») en el mismo período del informe ·{' '}
            <strong>{quejas.total}</strong> queja{quejas.total === 1 ? '' : 's'} incluida{quejas.total === 1 ? '' : 's'}
            {typeof quejas.totalRegistradas === 'number' && quejas.totalRegistradas !== quejas.total
              ? ` de ${quejas.totalRegistradas} registrada${quejas.totalRegistradas === 1 ? '' : 's'}`
              : ''}. Solo se incluyen las quejas ya revisadas (aprobadas o monitoreadas).
          </p>
          {quejas.excluidas && notaExcluidasQuejasCc(quejas.excluidas) ? (
            <p className="mt-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-950">
              {notaExcluidasQuejasCc(quejas.excluidas)}
            </p>
          ) : null}
        </div>
      </div>

      {quejas.total > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
          {quejas.revisionDisponible ? (
            <>
              <span className="font-semibold text-slate-600">Revisión de calidad:</span>
              {(['APROBADA', 'MONITOREADA'] as const).map((e) => (
                <span
                  key={e}
                  className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${CLASE_ESTADO_REVISION_QUEJA[e]}`}
                >
                  {LABEL_ESTADO_REVISION_QUEJA[e]}: {c[e]}
                </span>
              ))}
            </>
          ) : (
            <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
              No se pudo leer el estado de revisión de las quejas (permisos o reglas sin publicar).
            </span>
          )}
          {quejas.incompletas > 0 ? (
            <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-800 ring-1 ring-red-200">
              Con datos incompletos: {quejas.incompletas}
            </span>
          ) : null}
          {quejas.modificadasTrasRevision > 0 ? (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-900 ring-1 ring-amber-200">
              Modificadas tras la revisión: {quejas.modificadasTrasRevision}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {(
          [
            ['Por dirección denunciada', quejas.porDireccion, 'Dirección'],
            ['Por motivo', quejas.porMotivo, 'Motivo'],
          ] as const
        ).map(([titulo, filas, col]) => (
          <div key={titulo} className="overflow-x-auto rounded-lg border border-mtps-line">
            <p className="bg-slate-50 px-3 py-1.5 text-xs font-semibold text-mtps-navy">{titulo}</p>
            <table className="w-full text-xs">
              <thead className="text-[11px] uppercase tracking-wide text-slate-600">
                <tr className="border-b border-mtps-line">
                  <th className="px-3 py-1.5 text-left">{col}</th>
                  <th className="px-3 py-1.5 text-right">Cantidad</th>
                  <th className="px-3 py-1.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-slate-400">Sin quejas en este período.</td>
                  </tr>
                ) : (
                  filas.map((f) => (
                    <tr key={f.key}>
                      <td className="px-3 py-1.5 text-slate-700">{f.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{f.count}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{`${f.pct.toLocaleString('es-SV', { maximumFractionDigits: 1 })} %`}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Una queja con varios motivos cuenta en cada motivo, por eso la suma de «Por motivo» puede ser mayor que el total de quejas. El % es sobre el total de quejas. «Sin motivo» y «Sin dirección» son quejas capturadas antes de que esos datos fueran obligatorios.
      </p>

      <div className="mt-3 overflow-x-auto rounded-lg border border-mtps-line">
        <p className="bg-slate-50 px-3 py-1.5 text-xs font-semibold text-mtps-navy">Detalle de las quejas</p>
        <table className="w-full min-w-[860px] text-xs">
          <thead className="text-[11px] uppercase tracking-wide text-slate-600">
            <tr className="border-b border-mtps-line">
              <th className="px-3 py-1.5 text-left">Fecha / hora</th>
              <th className="px-3 py-1.5 text-left">Ticket</th>
              <th className="px-3 py-1.5 text-left">Dirección</th>
              <th className="px-3 py-1.5 text-left">Motivos</th>
              <th className="px-3 py-1.5 text-left">Canal / servicio</th>
              <th className="px-3 py-1.5 text-left">Colaborador</th>
              <th className="px-3 py-1.5 text-left">Revisión</th>
            </tr>
          </thead>
          {quejas.detalle.length === 0 ? (
            <tbody>
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center text-slate-400">Sin quejas en este período.</td>
              </tr>
            </tbody>
          ) : (
            quejas.detalle.map((q, i) => (
              <tbody key={q.gestionId || i} className="border-t-2 border-mtps-line align-top">
                <tr className="align-top">
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-slate-700">
                    {q.fechaSv}
                    {q.hora ? ` ${q.hora}` : ''}
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-slate-700">{q.ticket || '—'}</td>
                  <td className="px-3 py-1.5 text-slate-700">
                    {q.direccion}
                    {q.sede ? <div className="text-[11px] text-slate-500">Sede: {q.sede}</div> : null}
                    {q.datosFaltantes.length ? (
                      <div className="text-[11px] font-semibold text-red-700">Falta: {q.datosFaltantes.join(', ')}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-1.5 text-slate-700">{q.motivos.length ? q.motivos.join(' · ') : '—'}</td>
                  <td className="px-3 py-1.5 text-slate-700">
                    {q.canal || '—'}
                    <div className="text-[11px] text-slate-400">{q.tipoServicio}</div>
                  </td>
                  <td className="px-3 py-1.5 text-slate-700" title={q.colaborador || undefined}>{q.colaborador || '—'}</td>
                  <td className="px-3 py-1.5"><EstadoRevision q={q} /></td>
                </tr>
                <tr>
                  <td colSpan={7} className="px-3 pb-2 pt-0">
                    <div className="grid gap-2 rounded-lg bg-slate-50 p-2 md:grid-cols-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Resumen / comentario del usuario</p>
                        <p className="whitespace-pre-wrap break-words text-xs text-slate-800">{q.resumen || '—'}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Comentario del agente</p>
                        <p className="whitespace-pre-wrap break-words text-xs text-slate-800">{q.comentarioColaborador || '—'}</p>
                      </div>
                      <div className="md:col-span-2">
                        <DetalleRevision q={q} />
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            ))
          )}
        </table>
      </div>
    </section>
  )
}
