import { Fragment, useCallback, useEffect, useState } from 'react'
import {
  leerEstadosRespaldoSheets,
  leerHistorialUmbralesRespaldoSheets,
  leerUmbralesRespaldoSheets,
  guardarUmbralRespaldoSheets,
  type CambioUmbralesRespaldo,
  type UmbralesRespaldo,
} from '../api/respaldoSheetsCc'
import {
  RESPALDO_SHEETS_DOMINIOS,
  RESPALDO_SHEETS_NOMBRES,
  RESPALDO_SHEETS_UMBRAL_DEFAULT,
  RESPALDO_SHEETS_UMBRAL_MAX,
  RESPALDO_SHEETS_UMBRAL_MIN,
  type NivelCapacidad,
  type RespaldoSheetsDominio,
  type RespaldoSheetsEstado,
  evaluarUmbralRespaldo,
  mayorCorridaCeldas,
  nivelCapacidad,
} from '../lib/respaldoSheetsCc'

type Props = { puedeEditar: boolean; actorEmail?: string; actorUid?: string }

const COLOR: Record<NivelCapacidad, string> = { verde: '#16a34a', ambar: '#d97706', rojo: '#dc2626' }
const fmt = (n: number) => Math.round(n).toLocaleString('es-SV')

function Barra({ pct, umbral, nombre }: { pct: number; umbral: number; nombre: string }) {
  const nivel = nivelCapacidad(pct, umbral)
  return (
    <div
      role="meter"
      aria-label={`${nombre}: ${pct.toFixed(1)} % usado, umbral ${umbral} %`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      style={{ position: 'relative', height: 14, background: '#e5e7eb', borderRadius: 7, minWidth: 160 }}
    >
      <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', background: COLOR[nivel], borderRadius: 7 }} />
      <div
        title={`Umbral ${umbral} %`}
        style={{ position: 'absolute', top: -3, bottom: -3, left: `${umbral}%`, width: 2, background: '#111827' }}
      />
    </div>
  )
}

function Historial({ h, umbral }: { h: { en: string; pct: number }[]; umbral: number }) {
  if (h.length < 2) return <span style={{ color: '#6b7280' }}>Sin historial suficiente</span>
  const w = 160
  const alto = 32
  const pts = h.map((p, i) => `${(i / (h.length - 1)) * w},${alto - (Math.min(100, p.pct) / 100) * alto}`).join(' ')
  const yU = alto - (umbral / 100) * alto
  return (
    <svg width={w} height={alto} aria-label="Historial de % usado por corrida">
      <line x1={0} x2={w} y1={yU} y2={yU} stroke="#9ca3af" strokeDasharray="3 3" />
      <polyline points={pts} fill="none" stroke="#2563eb" strokeWidth={1.5} />
    </svg>
  )
}

export function RespaldoSheetsPanel({ puedeEditar, actorEmail, actorUid }: Props) {
  const [estados, setEstados] = useState<RespaldoSheetsEstado[]>([])
  const [umbrales, setUmbrales] = useState<UmbralesRespaldo>({})
  const [hist, setHist] = useState<CambioUmbralesRespaldo[]>([])
  const [edit, setEdit] = useState<Partial<Record<RespaldoSheetsDominio, string>>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const cargar = useCallback(async () => {
    setBusy(true)
    try {
      const [e, u] = await Promise.all([leerEstadosRespaldoSheets(), leerUmbralesRespaldoSheets()])
      setEstados(e)
      setUmbrales(u)
      try {
        setHist(await leerHistorialUmbralesRespaldoSheets())
      } catch {
        setHist([])
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo leer el estado de respaldos.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
  }, [cargar])

  async function guardar(d: RespaldoSheetsDominio, estado: RespaldoSheetsEstado | undefined) {
    const v = Number(edit[d])
    if (!actorEmail || !actorUid) return
    setBusy(true)
    setMsg(null)
    try {
      await guardarUmbralRespaldoSheets({ dominio: d, umbral: v, estado, actorEmail, actorUid })
      setMsg(`Umbral de ${RESPALDO_SHEETS_NOMBRES[d]} guardado en ${v} %. Apps Script lo aplica en la próxima corrida.`)
      setEdit((p) => ({ ...p, [d]: undefined }))
      await cargar()
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo guardar el umbral.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="respaldo-sheets-titulo" style={{ marginTop: 24 }}>
      <h3 id="respaldo-sheets-titulo">Respaldos en Google Sheets · capacidad</h3>
      <p style={{ color: '#4b5563' }}>
        Cada archivo admite 10 000 000 de celdas. El estado se actualiza después de cada respaldo; para medirlo ahora,
        ejecute <code>revisarCapacidadRespaldosSheets</code> en Apps Script (archivo <code>gas/siac/RespaldoSheetsCapacidad.js</code>)
        y pulse «Actualizar vista». Gestiones Call Center es un archivo único: si llega al umbral, archive años cerrados con
        <code> archivarGestionesCcAniosCerradosManual</code> (archivo <code>gas/siac/GestionesCcDriveAuto.js</code>).
      </p>
      <button type="button" onClick={() => void cargar()} disabled={busy}>
        Actualizar vista
      </button>
      {msg ? <p role="status">{msg}</p> : null}
      {estados.length === 0 && !busy ? <p>Todavía no hay mediciones. Se registran tras la primera corrida de cada respaldo.</p> : null}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
        <thead>
          <tr>
            {['Dominio', 'Archivo', 'Estado', 'Filas', 'Columnas', 'Celdas usadas', '% de 10 M', 'Uso', 'Historial por corrida'].map((t) => (
              <th key={t} style={{ textAlign: 'left', borderBottom: '1px solid #d1d5db', padding: 4 }}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {RESPALDO_SHEETS_DOMINIOS.map((d) => {
            const e = estados.find((x) => x.dominio === d)
            const umbral = umbrales[d] ?? e?.umbralPct ?? RESPALDO_SHEETS_UMBRAL_DEFAULT
            const activo = e?.archivos.find((a) => a.activo)
            const rota = e?.rota ?? d !== 'GESTIONES_CC'
            const valorEdit = edit[d] ?? String(umbral)
            const ev = evaluarUmbralRespaldo({
              dominio: d,
              umbral: Number(valorEdit),
              celdasActivo: activo?.celdasUsadas ?? 0,
              rota,
              mayorCorrida: e?.mayorCorridaCeldas,
            })
            const archivos = e?.archivos ?? []
            return (
              <Fragment key={d}>
                <tr key={`${d}-cab`} style={{ background: '#f9fafb' }}>
                  <td colSpan={9} style={{ padding: 6 }}>
                    <strong>{RESPALDO_SHEETS_NOMBRES[d]}</strong> · umbral {umbral} % · mayor corrida esperada{' '}
                    {fmt(e?.mayorCorridaCeldas || mayorCorridaCeldas(d))} celdas
                    {e?.ultimaCorrida ? ` · última medición ${new Date(e.ultimaCorrida).toLocaleString('es-SV')}` : ''}
                    {puedeEditar ? (
                      <span style={{ marginLeft: 12 }}>
                        <label>
                          Nuevo umbral ({RESPALDO_SHEETS_UMBRAL_MIN}–{RESPALDO_SHEETS_UMBRAL_MAX}){' '}
                          <input
                            type="number"
                            min={RESPALDO_SHEETS_UMBRAL_MIN}
                            max={RESPALDO_SHEETS_UMBRAL_MAX}
                            step={1}
                            value={valorEdit}
                            onChange={(ev2) => setEdit((p) => ({ ...p, [d]: ev2.target.value }))}
                            style={{ width: 64 }}
                          />
                        </label>{' '}
                        <button type="button" disabled={busy || !ev.ok || Number(valorEdit) === umbral || !e} onClick={() => void guardar(d, e)}>
                          Guardar umbral
                        </button>
                        {!ev.ok ? <span style={{ color: COLOR.rojo, marginLeft: 8 }}>{ev.motivo}</span> : null}
                      </span>
                    ) : null}
                    {e?.alertas.map((a) => (
                      <div key={a} style={{ color: COLOR.rojo }}>{a}</div>
                    ))}
                  </td>
                </tr>
                {archivos.length === 0 ? (
                  <tr key={`${d}-vacio`}><td colSpan={9} style={{ padding: 4, color: '#6b7280' }}>Sin archivos medidos</td></tr>
                ) : null}
                {archivos.map((a) => (
                  <tr key={`${d}-${a.id}`}>
                    <td />
                    <td style={{ padding: 4 }}>
                      <a href={a.url} target="_blank" rel="noreferrer">{a.nombre || a.id}</a>
                    </td>
                    <td>{a.activo ? `Activo (parte ${a.parte})` : `Cerrado (parte ${a.parte})`}</td>
                    <td>{fmt(a.filas)}</td>
                    <td>{fmt(a.columnas)}</td>
                    <td>{fmt(a.celdasUsadas)}</td>
                    <td>{a.pctUsado.toFixed(1)} %</td>
                    <td style={{ padding: 4 }}><Barra pct={a.pctUsado} umbral={umbral} nombre={a.nombre || a.id} /></td>
                    <td>{a.activo && e ? <Historial h={e.historialPct} umbral={umbral} /> : null}</td>
                  </tr>
                ))}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {hist.length ? (
        <details style={{ marginTop: 12 }}>
          <summary>Cambios de umbral ({hist.length})</summary>
          <ul>
            {hist.map((h) => (
              <li key={h.id}>
                {h.actualizadoEn ? new Date(h.actualizadoEn).toLocaleString('es-SV') : ''} · {h.actualizadoPor} ·{' '}
                {JSON.stringify(h.anteriores)} → {JSON.stringify(h.umbrales)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
