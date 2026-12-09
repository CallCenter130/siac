/**
 * «Supervisores que requieren atención» — solo jefatura (ROOT, ADMIN, JEFE_CC). Solo en la app,
 * sin correos. Ver lib/alertasJefaturaSupCc.ts.
 */
import type { AlertasJefaturaSup } from '../lib/alertasJefaturaSupCc'
import { BotonQuitarAlertaSup, type GuardarQuitadaSup } from './QuitarAlertaSupCc'

const pct = (x: number | null) => (x == null ? '—' : `${x.toLocaleString('es-SV', { maximumFractionDigits: 1 })} %`)

export function SeccionAlertasJefaturaSup({
  alertas,
  avisos,
  onVerEficiencia,
  onGuardarQuitada,
}: {
  alertas: AlertasJefaturaSup | null
  avisos: string[]
  /** Abre «Eficiencia supervisores» con ese supervisor y el ciclo cerrado. */
  onVerEficiencia: (supervisorEmail: string, desde: string, hasta: string) => void
  /** Jefatura: guarda «Quitar alerta». */
  onGuardarQuitada: GuardarQuitadaSup
}) {
  if (!alertas) {
    return (
      <section className="rounded border border-mtps-line bg-white p-3 text-sm text-slate-600">
        Supervisores que requieren atención: cargando…
      </section>
    )
  }
  const { vencidasHoy, periodo, periodoAlertas } = alertas
  return (
    <section
      className={`rounded border p-3 ${alertas.total > 0 ? 'border-red-300 bg-red-50/40' : 'border-emerald-300 bg-emerald-50/50'}`}
      aria-label="Supervisores que requieren atención"
    >
      <h3 className="text-sm font-bold uppercase tracking-wide text-mtps-navy">
        Supervisores que requieren atención
        {alertas.total > 0 ? (
          <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{alertas.total}</span>
        ) : null}
      </h3>
      <p className="mt-0.5 text-xs text-slate-600">
        Solo lo ve la jefatura (ROOT, ADMIN, JEFE_CC), dentro de SIAC. Use «Ver eficiencia» para abrir el detalle del supervisor.
      </p>

      <div className="mt-2 grid gap-3 lg:grid-cols-2">
        <div className="rounded border border-mtps-line bg-white p-2">
          <h4 className="text-xs font-bold uppercase text-mtps-navy">Hoy, en vivo · tareas propias vencidas</h4>
          {vencidasHoy.length === 0 ? (
            <p className="mt-1 text-xs text-emerald-800">Ningún supervisor tiene tareas propias vencidas ahora.</p>
          ) : (
            <ul className="mt-1 space-y-1.5">
              {vencidasHoy.map((v) => (
                <li key={v.email} className="rounded border-l-4 border-red-500 bg-red-50 px-2 py-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-red-900">{v.nombre}</strong>
                    {v.sinRegistro ? (
                      <span className="rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-800" title="No tiene ningún registro suyo hoy: puede ser ausencia, permiso o turno de tarde. Verifique antes de concluir.">
                        sin registro hoy
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onVerEficiencia(v.email, alertas.hoy, alertas.hoy)}
                      className="ml-auto rounded border border-mtps-navy px-1.5 py-0.5 font-semibold text-mtps-navy hover:bg-mtps-mist"
                    >
                      Ver eficiencia
                    </button>
                  </div>
                  <ul className="mt-0.5 space-y-0.5">
                    {(v.tareasDetalle ?? v.tareas.map((t) => ({ tareaId: '', texto: t }))).map((t) => (
                      <li key={t.tareaId || t.texto} className="flex flex-wrap items-center gap-2 text-red-900">
                        <span>{t.texto}</span>
                        {t.tareaId ? (
                          <BotonQuitarAlertaSup
                            objetivo={{
                              fecha: alertas.hoy,
                              tareaId: t.tareaId,
                              supervisorEmail: v.email,
                              tipo: 'tarea',
                              descripcion: `${v.nombre} · ${t.texto} · ${alertas.hoy}`,
                            }}
                            onGuardar={onGuardarQuitada}
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded border border-mtps-line bg-white p-2">
          <h4 className="text-xs font-bold uppercase text-mtps-navy">
            Último ciclo cerrado (jue–mié) · {periodo.desde} a {periodo.hasta}
          </h4>
          {periodoAlertas.length === 0 ? (
            <p className="mt-1 text-xs text-emerald-800">Ningún supervisor quedó en rojo (menos de 70 %) ni en amarillo (menos de 85 %).</p>
          ) : (
            <ul className="mt-1 space-y-1.5">
              {periodoAlertas.map((a) => (
                <li
                  key={a.email}
                  className={`rounded border-l-4 px-2 py-1 text-xs ${a.semaforo === 'rojo' ? 'border-red-500 bg-red-50' : 'border-amber-500 bg-amber-50'}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className={a.semaforo === 'rojo' ? 'text-red-900' : 'text-amber-900'}>{a.nombre}</strong>
                    <span className={`rounded-full px-1.5 text-[10px] font-bold text-white ${a.semaforo === 'rojo' ? 'bg-red-600' : 'bg-amber-500'}`}>
                      {a.semaforo === 'rojo' ? 'Rojo' : 'Amarillo'}
                    </span>
                    <span className="ml-auto flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => onVerEficiencia(a.email, periodo.desde, periodo.hasta)}
                        className="rounded border border-mtps-navy px-1.5 py-0.5 font-semibold text-mtps-navy hover:bg-mtps-mist"
                      >
                        Ver eficiencia
                      </button>
                      <BotonQuitarAlertaSup
                        objetivo={{
                          fecha: periodo.desde,
                          tareaId: 'periodo',
                          supervisorEmail: a.email,
                          tipo: 'periodo',
                          descripcion: `${a.nombre} · ciclo cerrado ${periodo.desde} a ${periodo.hasta}`,
                        }}
                        onGuardar={onGuardarQuitada}
                      />
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-800">
                    Eficiencia {pct(a.eficienciaPct)} · Cumplimiento {pct(a.cumplimientoPct)} · {a.tarde} tarde · {a.incumplidas} no cumplidas
                    {a.atrasoPromMin != null ? ` · atraso prom. ${a.atrasoPromMin} min` : ''} · {a.diasEnTurno} día(s) en turno
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {avisos.map((a) => (
        <p key={a} className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-900">{a}</p>
      ))}
    </section>
  )
}
