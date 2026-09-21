/**
 * Supervisión CC — piso: checklist turno + huddle (kit supervisor tropicalizado MTPS).
 */
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/core'
import { fechaSvHoy } from '@/modules/callcenter/api/llamadasDiaCc'
import {
  ITEMS_APERTURA_CC,
  ITEMS_CIERRE_CC,
  TURNOS_CC,
  guardarChecklistTurnoCc,
  itemsAperturaVacios,
  itemsCierreVacios,
  listarChecklistTurnoCc,
  type ChecklistTurnoCc,
  type TurnoCc,
} from '@/modules/callcenter/api/checklistTurnoCc'
import {
  guardarHuddleCc,
  listarHuddleCc,
  type HuddleCc,
} from '@/modules/callcenter/api/huddleCc'
import {
  ESTADOS_FLASH_CC,
  guardarFlashTurnoCc,
  listarFlashTurnoCc,
  type EstadoFlashCc,
  type FlashTurnoCc,
} from '@/modules/callcenter/api/flashTurnoCc'

export function PanelPisoSupervisorCc() {
  const auth = useAuth()
  const yo = (auth.user?.email || auth.profile?.email || '').trim().toLowerCase()
  const hoy = fechaSvHoy()
  const [turno, setTurno] = useState<TurnoCc>('matutino')
  const [itemsA, setItemsA] = useState(itemsAperturaVacios)
  const [itemsC, setItemsC] = useState(itemsCierreVacios)
  const [programados, setProgramados] = useState(0)
  const [presentes, setPresentes] = useState(0)
  const [ausentes, setAusentes] = useState(0)
  const [retardos, setRetardos] = useState(0)
  const [escuchas, setEscuchas] = useState(0)
  const [foco, setFoco] = useState('')
  const [handover, setHandover] = useState('')
  const [incidentesResumen, setIncidentesResumen] = useState('')

  const [resultadoAyer, setResultadoAyer] = useState('')
  const [reconocimiento, setReconocimiento] = useState('')
  const [comunicados, setComunicados] = useState('')

  const [flashEstado, setFlashEstado] = useState<EstadoFlashCc>('amarillo')
  const [flashCausa, setFlashCausa] = useState('')
  const [flashSla, setFlashSla] = useState('')
  const [flashAgentes, setFlashAgentes] = useState('')
  const [flashAcciones, setFlashAcciones] = useState('')
  const [flashProx, setFlashProx] = useState('')

  const [listaChk, setListaChk] = useState<ChecklistTurnoCc[]>([])
  const [listaHud, setListaHud] = useState<HuddleCc[]>([])
  const [listaFlash, setListaFlash] = useState<FlashTurnoCc[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [c, h, f] = await Promise.all([
        listarChecklistTurnoCc({ desde: hoy, hasta: hoy }),
        listarHuddleCc({ desde: hoy, hasta: hoy }),
        listarFlashTurnoCc({ desde: hoy, hasta: hoy }),
      ])
      setListaChk(c)
      setListaHud(h)
      setListaFlash(f)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }, [hoy])

  useEffect(() => {
    void cargar()
  }, [cargar])

  const guardarApertura = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      await guardarChecklistTurnoCc({
        turno,
        supervisorEmail: yo,
        fase: 'apertura',
        itemsApertura: itemsA,
        programados,
        presentes,
        ausentes,
        retardos,
        escuchasRealizadas: escuchas,
        focoHuddle: foco,
      })
      if (foco.trim()) {
        await guardarHuddleCc({
          turno,
          supervisorEmail: yo,
          focoDia: foco,
          resultadoAyer,
          reconocimiento,
          comunicados,
          asistenciaNota: `Prog ${programados} · Pres ${presentes} · Aus ${ausentes} · Ret ${retardos}`,
        })
      }
      setMsg('Apertura / huddle guardados')
      await cargar()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const guardarCierre = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      await guardarChecklistTurnoCc({
        turno,
        supervisorEmail: yo,
        fase: 'cierre',
        itemsApertura: itemsA,
        itemsCierre: itemsC,
        programados,
        presentes,
        ausentes,
        retardos,
        escuchasRealizadas: escuchas,
        focoHuddle: foco,
        incidentesResumen,
        pendientesHandover: handover,
      })
      setMsg('Cierre de turno guardado')
      await cargar()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const guardarFlash = async () => {
    if (!yo) return
    setBusy(true)
    setErr(null)
    setMsg(null)
    try {
      await guardarFlashTurnoCc({
        turno,
        supervisorEmail: yo,
        estado: flashEstado,
        causa: flashCausa,
        slaActual: flashSla,
        agentesEnLinea: flashAgentes,
        acciones: flashAcciones,
        proximaActualizacion: flashProx,
      })
      setMsg(`Flash ${flashEstado} registrado`)
      setFlashCausa('')
      setFlashAcciones('')
      await cargar()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h2 className="font-display text-lg font-bold uppercase tracking-wide text-mtps-navy">
          Piso supervisor · Continuidad operativa
        </h2>
        <p className="text-sm text-slate-500">
          SUP-CHK-001 / SUP-HUD-005 / Flash OPS-INT-007. Apertura → operación → cierre/handover.
          Listen/WFM = planta DMS (abrir en pestaña). SIAC documenta evidencia del turno.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="siac-field-label">Turno</span>
          <select
            className="mt-1 block rounded border border-slate-300 px-2 py-1.5"
            value={turno}
            onChange={(e) => setTurno(e.target.value as TurnoCc)}
          >
            {TURNOS_CC.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-950">
          Protocolo intradía: Manuales → 22-SUP-PISO-CC. Comida no se suspende (Código de Trabajo
          SV).
        </p>
        {programados > 0 ? (
          <p
            className={`rounded border px-2 py-1 text-xs font-semibold ${
              presentes / programados >= 0.9
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : presentes / programados >= 0.75
                  ? 'border-amber-200 bg-amber-50 text-amber-950'
                  : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            Cobertura {Math.round((presentes / programados) * 1000) / 10}% ·{' '}
            {presentes / programados >= 0.9
              ? 'Normal'
              : presentes / programados >= 0.75
                ? 'Atención'
                : 'Riesgo operativo'}
          </p>
        ) : null}
      </div>

      <section className="border border-mtps-line bg-white p-3">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Apertura + huddle
        </h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['programados', programados, setProgramados, 'Programados'],
              ['presentes', presentes, setPresentes, 'Presentes'],
              ['ausentes', ausentes, setAusentes, 'Ausentes'],
              ['retardos', retardos, setRetardos, 'Retardos'],
            ] as const
          ).map(([key, val, set, label]) => (
            <label key={key} className="text-sm">
              <span className="siac-field-label">{label}</span>
              <input
                type="number"
                min={0}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                value={val}
                onChange={(e) => set(Number(e.target.value) || 0)}
              />
            </label>
          ))}
        </div>
        <ul className="mt-3 grid gap-1 sm:grid-cols-2">
          {ITEMS_APERTURA_CC.map((it) => (
            <li key={it.id}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={!!itemsA[it.id]}
                  onChange={(e) => setItemsA((p) => ({ ...p, [it.id]: e.target.checked }))}
                />
                <span>{it.label}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Foco del día (una conducta observable)</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={foco}
              onChange={(e) => setFoco(e.target.value)}
              placeholder="Ej. verificación de identidad antes de dar datos"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Resultado ayer (huddle)</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={resultadoAyer}
              onChange={(e) => setResultadoAyer(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Reconocimiento</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={reconocimiento}
              onChange={(e) => setReconocimiento(e.target.value)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Comunicados</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={comunicados}
              onChange={(e) => setComunicados(e.target.value)}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy || !yo}
          className="mt-3 rounded bg-mtps-navy px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardarApertura()}
        >
          Guardar apertura / huddle
        </button>
      </section>

      <section className="border border-mtps-line bg-white p-3">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Flash intradía (OPS-INT-007 §7.6)
        </h3>
        <p className="mb-2 text-xs text-slate-500">
          Mitad de turno o alerta a JEFE_CC cuando el semáforo sale de verde. No sustituye el ticket
          a TI.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="siac-field-label">Estado</span>
            <select
              className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashEstado}
              onChange={(e) => setFlashEstado(e.target.value as EstadoFlashCc)}
            >
              {ESTADOS_FLASH_CC.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">SLA / NS actual</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashSla}
              onChange={(e) => setFlashSla(e.target.value)}
              placeholder="Ej. NS 72%"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Agentes en línea</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashAgentes}
              onChange={(e) => setFlashAgentes(e.target.value)}
              placeholder="Ej. 8/12"
            />
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-3">
            <span className="siac-field-label">Causa / señal</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashCausa}
              onChange={(e) => setFlashCausa(e.target.value)}
              placeholder="Cola / planta / Bridge / ausencias…"
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Acciones tomadas</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashAcciones}
              onChange={(e) => setFlashAcciones(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Próxima actualización</span>
            <input
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashProx}
              onChange={(e) => setFlashProx(e.target.value)}
              placeholder="Ej. 14:30"
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy || !yo || !flashCausa.trim()}
          className="mt-3 rounded bg-amber-700 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardarFlash()}
        >
          Registrar flash
        </button>
        {listaFlash.length > 0 ? (
          <ul className="mt-3 divide-y divide-mtps-line/60 border-t border-mtps-line text-sm">
            {listaFlash.slice(0, 8).map((f) => (
              <li key={f.id} className="px-1 py-1.5">
                <span className="font-semibold uppercase text-mtps-navy">{f.estado}</span> ·{' '}
                {f.turno} · {f.causa || '—'} · {f.supervisorEmail}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="border border-mtps-line bg-white p-3">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Cierre de turno
        </h3>
        <label className="mb-2 block text-sm">
          <span className="siac-field-label">Escuchas en vivo realizadas (mín. 3 recomendado)</span>
          <input
            type="number"
            min={0}
            className="mt-1 w-32 rounded border border-slate-300 px-2 py-1.5"
            value={escuchas}
            onChange={(e) => setEscuchas(Number(e.target.value) || 0)}
          />
        </label>
        <ul className="grid gap-1 sm:grid-cols-2">
          {ITEMS_CIERRE_CC.map((it) => (
            <li key={it.id}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={!!itemsC[it.id]}
                  onChange={(e) => setItemsC((p) => ({ ...p, [it.id]: e.target.checked }))}
                />
                <span>{it.label}</span>
              </label>
            </li>
          ))}
        </ul>
        <label className="mt-3 block text-sm">
          <span className="siac-field-label">Incidentes del turno (resumen)</span>
          <textarea
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={incidentesResumen}
            onChange={(e) => setIncidentesResumen(e.target.value)}
          />
        </label>
        <label className="mt-2 block text-sm">
          <span className="siac-field-label">Handover al siguiente turno</span>
          <textarea
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={handover}
            onChange={(e) => setHandover(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={busy || !yo}
          className="mt-3 rounded border border-mtps-navy px-3 py-1.5 text-sm font-semibold text-mtps-navy disabled:opacity-50"
          onClick={() => void guardarCierre()}
        >
          Guardar cierre
        </button>
      </section>

      {msg ? <p className="text-sm text-emerald-800">{msg}</p> : null}
      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}

      <section className="border border-mtps-line bg-white">
        <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase text-mtps-navy">
          Hoy · checklists ({listaChk.length}) · huddles ({listaHud.length}) · flash (
          {listaFlash.length})
        </div>
        <ul className="divide-y divide-mtps-line/60 text-sm">
          {listaChk.map((c) => (
            <li key={c.id} className="px-3 py-2">
              <span className="font-semibold text-mtps-navy">
                {c.turno} · {c.fase}
              </span>{' '}
              — {c.supervisorEmail} · foco: {c.focoHuddle || '—'}
            </li>
          ))}
          {listaChk.length === 0 ? (
            <li className="px-3 py-3 text-slate-500">Sin checklists hoy.</li>
          ) : null}
        </ul>
      </section>
    </div>
  )
}
