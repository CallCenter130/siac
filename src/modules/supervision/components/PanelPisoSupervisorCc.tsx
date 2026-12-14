/**
 * Supervisión CC — piso: checklist turno + huddle (kit supervisor tropicalizado MTPS).
 * Checklist: Funcional / No funciona (no checkboxes vacíos).
 * Flash = semáforo intradía; Incidentes = ticket formal (pestaña aparte).
 */
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import { useCallback, useEffect, useId, useState } from 'react'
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
  normalizarItemCheck,
  type ChecklistTurnoCc,
  type ItemCheckEstado,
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

function ItemSelect({
  label,
  value,
  onChange,
}: {
  label: string
  value: ItemCheckEstado
  onChange: (v: ItemCheckEstado) => void
}) {
  const fieldId = useId()
  return (
    <label className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line/50 py-1.5 text-sm last:border-0">
      <span className="min-w-0 flex-1 text-slate-800">{label}</span>
      <select id={fieldId} name={fieldId}
        className={`shrink-0 rounded border px-2 py-1 text-xs font-semibold ${
          value === 'ok'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : value === 'falla'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-slate-300 bg-white text-slate-600'
        }`}
        value={value}
        onChange={(e) => onChange(e.target.value as ItemCheckEstado)}
      >
        <option value="">—</option>
        <option value="ok">Funcional</option>
        <option value="falla">No funciona</option>
      </select>
    </label>
  )
}

export function PanelPisoSupervisorCc() {
  const auth = useAuth()
  const { nombreColaborador } = useDirectorioNombresColaboradores()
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
        slaActual: '',
        agentesEnLinea: '',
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
          SUP-CHK-001 / SUP-HUD-005. Por ítem: <strong>Funcional</strong> o{' '}
          <strong>No funciona</strong>. Flash = semáforo del turno; fallas concretas → pestaña{' '}
          <strong>Incidentes</strong>.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="siac-field-label">Turno</span>
          <select id="panelpisosupervisorcc-turno" name="panelpisosupervisorcc-turno"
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
            Cobertura {Math.round((presentes / programados) * 1000) / 10}%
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
              <input id="panelpisosupervisorcc-val" name="panelpisosupervisorcc-val"
                type="number"
                min={0}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                value={val}
                onChange={(e) => set(Number(e.target.value) || 0)}
              />
            </label>
          ))}
        </div>
        <div className="mt-3 rounded border border-mtps-line/80 bg-mtps-mist/20 px-2">
          {ITEMS_APERTURA_CC.map((it) => (
            <ItemSelect
              key={it.id}
              label={it.label}
              value={normalizarItemCheck(itemsA[it.id])}
              onChange={(v) => setItemsA((p) => ({ ...p, [it.id]: v }))}
            />
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Foco del día (huddle — una conducta observable)</span>
            <input id="panelpisosupervisorcc-foco" name="panelpisosupervisorcc-foco"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={foco}
              onChange={(e) => setFoco(e.target.value)}
              placeholder="Ej. verificación de identidad antes de dar datos"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Resultado ayer</span>
            <input id="panelpisosupervisorcc-resultadoayer" name="panelpisosupervisorcc-resultadoayer"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={resultadoAyer}
              onChange={(e) => setResultadoAyer(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Reconocimiento</span>
            <input id="panelpisosupervisorcc-reconocimiento" name="panelpisosupervisorcc-reconocimiento"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={reconocimiento}
              onChange={(e) => setReconocimiento(e.target.value)}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Comunicados</span>
            <input id="panelpisosupervisorcc-comunicados" name="panelpisosupervisorcc-comunicados"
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
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-mtps-navy">
          Flash intradía (semáforo)
        </h3>
        <p className="mb-2 text-xs text-slate-500">
          Pulso a mitad de turno o cuando el servicio sale de verde. <strong>No es un incidente</strong>
          : si hay falla concreta (planta, SIAC, electricidad…), registre el ticket en la pestaña
          Incidentes.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="siac-field-label">Estado</span>
            <select id="panelpisosupervisorcc-flashestado" name="panelpisosupervisorcc-flashestado"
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
          <label className="text-sm lg:col-span-2">
            <span className="siac-field-label">Señal / causa breve</span>
            <input id="panelpisosupervisorcc-flashcausa" name="panelpisosupervisorcc-flashcausa"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashCausa}
              onChange={(e) => setFlashCausa(e.target.value)}
              placeholder="Cola alta / ausencias / planta lenta…"
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Próxima actualización</span>
            <input id="panelpisosupervisorcc-flashprox" name="panelpisosupervisorcc-flashprox"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashProx}
              onChange={(e) => setFlashProx(e.target.value)}
              placeholder="Ej. 14:30"
            />
          </label>
          <label className="text-sm sm:col-span-2 lg:col-span-4">
            <span className="siac-field-label">Acciones tomadas</span>
            <input id="panelpisosupervisorcc-flashacciones" name="panelpisosupervisorcc-flashacciones"
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              value={flashAcciones}
              onChange={(e) => setFlashAcciones(e.target.value)}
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
                {f.turno} · {f.causa || '—'}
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
          <span className="siac-field-label">Escuchas en vivo (mín. 3 recomendado)</span>
          <input id="panelpisosupervisorcc-escuchas" name="panelpisosupervisorcc-escuchas"
            type="number"
            min={0}
            className="mt-1 w-32 rounded border border-slate-300 px-2 py-1.5"
            value={escuchas}
            onChange={(e) => setEscuchas(Number(e.target.value) || 0)}
          />
        </label>
        <div className="rounded border border-mtps-line/80 bg-mtps-mist/20 px-2">
          {ITEMS_CIERRE_CC.map((it) => (
            <ItemSelect
              key={it.id}
              label={it.label}
              value={normalizarItemCheck(itemsC[it.id])}
              onChange={(v) => setItemsC((p) => ({ ...p, [it.id]: v }))}
            />
          ))}
        </div>
        <label className="mt-3 block text-sm">
          <span className="siac-field-label">Resumen (opcional — detalle en Incidentes)</span>
          <textarea id="panelpisosupervisorcc-incidentesresumen" name="panelpisosupervisorcc-incidentesresumen"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={incidentesResumen}
            onChange={(e) => setIncidentesResumen(e.target.value)}
            placeholder="Si hubo fallas, confirme que quedaron en Incidentes"
          />
        </label>
        <label className="mt-2 block text-sm">
          <span className="siac-field-label">Handover al siguiente turno</span>
          <textarea id="panelpisosupervisorcc-handover" name="panelpisosupervisorcc-handover"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
            rows={2}
            value={handover}
            onChange={(e) => setHandover(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={busy || !yo}
          className="mt-3 rounded bg-amber-800 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => void guardarCierre()}
        >
          Guardar cierre
        </button>
      </section>

      {err ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </p>
      ) : null}
      {msg ? (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {msg}
        </p>
      ) : null}

      {(listaChk.length > 0 || listaHud.length > 0) && (
        <section className="border border-mtps-line bg-white text-sm">
          <div className="border-b border-mtps-line bg-mtps-mist/50 px-3 py-2 text-xs font-semibold uppercase text-mtps-navy">
            Hoy · registros
          </div>
          <ul className="divide-y divide-mtps-line/60 px-3">
            {listaChk.slice(0, 6).map((c) => (
              <li key={c.id} className="py-1.5">
                Checklist {c.fase} · {c.turno} ·{' '}
                <span title={c.supervisorEmail}>{nombreColaborador({ email: c.supervisorEmail })}</span>
              </li>
            ))}
            {listaHud.slice(0, 4).map((h) => (
              <li key={h.id} className="py-1.5">
                Huddle · {h.turno} · foco: {h.focoDia || '—'}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
