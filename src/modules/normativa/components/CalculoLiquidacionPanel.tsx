import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { profileHasRoot, useAuth } from '@/core'
import { RUBROS_SALARIO_MINIMO, fmtMoney, type RubroMinimoId } from '../lib/calculadoraLaboral'
import {
  MOTIVOS_LIQUIDACION,
  calcularLiquidacion,
  datosLiquidacionVacios,
  etiquetaEmpresaPatrono,
  type DatosLiquidacion,
  type MotivoLiquidacion,
  type PreavisoDias,
  type TipoPatrono,
} from '../lib/calculoLiquidacion'
import {
  borrarBorradorCalculo,
  guardarBorradorCalculo,
  leerBorradorCalculo,
} from '../lib/calculoLiquidacionDraft'
import {
  calculoSheetsDisponible,
  decretoCorto,
  registrarCalculoLiquidacion,
} from '../lib/calculoLiquidacionApi'
import {
  CARTA_ALTO_PX,
  CARTA_ANCHO_PX,
  docsAplicablesCalculo,
  htmlDocumentoCalculo,
  tituloDocumentoCalculo,
  type DocImpresionCalculo,
} from './CalculoImpresion'
import { CalculoOwnerPanel } from './CalculoOwnerPanel'

const ZOOM_PASOS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5] as const
const ZOOM_INICIAL = 0.65

export function CalculoLiquidacionPanel({
  salarioInicial,
  rubroInicial,
}: {
  salarioInicial: number
  rubroInicial: RubroMinimoId
}) {
  const auth = useAuth()
  const esOwner = profileHasRoot(auth.profile?.roles)
  const [datos, setDatos] = useState<DatosLiquidacion>(() => {
    const borrador = leerBorradorCalculo({
      salarioMensual: salarioInicial || 0,
      rubroId: rubroInicial,
    })
    if (borrador) return borrador
    return {
      ...datosLiquidacionVacios(),
      salarioMensual: salarioInicial || 0,
      rubroId: rubroInicial,
    }
  })
  const [registroMsg, setRegistroMsg] = useState('')
  const [registrando, setRegistrando] = useState(false)
  const [ownerAbierto, setOwnerAbierto] = useState(false)
  const [visorAbierto, setVisorAbierto] = useState(false)
  const [docActivo, setDocActivo] = useState<DocImpresionCalculo>('liquidacion')
  const [docZoom, setDocZoom] = useState(ZOOM_INICIAL)
  const previewFrameRef = useRef<HTMLIFrameElement>(null)
  const [borradorHint, setBorradorHint] = useState(() => Boolean(leerBorradorCalculo()))
  const omitirProximoGuardado = useRef(false)

  useEffect(() => {
    if (omitirProximoGuardado.current) {
      omitirProximoGuardado.current = false
      return
    }
    guardarBorradorCalculo(datos)
    setBorradorHint(true)
  }, [datos])

  const resultado = useMemo(() => {
    if (!datos.ingresoIso || !datos.salidaIso) return null
    return calcularLiquidacion(datos)
  }, [datos])

  const docsVisor = useMemo(
    () => (resultado ? docsAplicablesCalculo(resultado.documentos) : []),
    [resultado],
  )

  const docHtml = useMemo(() => {
    if (!visorAbierto || !resultado) return ''
    return htmlDocumentoCalculo(docActivo, datos, resultado)
  }, [visorAbierto, docActivo, datos, resultado])

  useEffect(() => {
    if (!visorAbierto || !docsVisor.length) return
    if (!docsVisor.some((d) => d.id === docActivo)) {
      setDocActivo(docsVisor[0]!.id)
    }
  }, [visorAbierto, docsVisor, docActivo])

  const patch = <K extends keyof DatosLiquidacion>(key: K, valor: DatosLiquidacion[K]) => {
    setDatos((prev) => ({ ...prev, [key]: valor }))
  }

  const limpiarFormulario = () => {
    omitirProximoGuardado.current = true
    borrarBorradorCalculo()
    setDatos({
      ...datosLiquidacionVacios(),
      salarioMensual: salarioInicial || 0,
      rubroId: rubroInicial,
    })
    setRegistroMsg('')
    setBorradorHint(false)
  }

  const abrirVisorDocumentos = () => {
    if (!resultado) return
    const aplicables = docsAplicablesCalculo(resultado.documentos)
    const preferido = aplicables[0]?.id ?? 'liquidacion'
    setDocActivo(preferido)
    setDocZoom(ZOOM_INICIAL)
    setVisorAbierto(true)
  }

  const imprimirPreview = () => {
    const frame = previewFrameRef.current
    const win = frame?.contentWindow
    if (!win) return
    win.focus()
    win.print()
  }

  const zoomEn = (delta: -1 | 1) => {
    setDocZoom((actual) => {
      const i = ZOOM_PASOS.findIndex((z) => z >= actual - 0.001)
      const idx = i < 0 ? 0 : i
      const next = ZOOM_PASOS[Math.min(ZOOM_PASOS.length - 1, Math.max(0, idx + delta))]
      return next ?? actual
    })
  }

  const guardar = async () => {
    if (!resultado) return
    setRegistrando(true)
    setRegistroMsg('')
    try {
      const res = await registrarCalculoLiquidacion({
        datos,
        resultado,
        etiquetaRubro: resultado.etiquetaRubro,
        agente: auth.user?.email || '',
      })
      if (res.success) {
        setRegistroMsg(
          res.no
            ? `Registrado en la hoja Base (No. ${res.no}).`
            : 'Registrado en la hoja Base.',
        )
      } else {
        setRegistroMsg(res.message || 'No se pudo registrar el cálculo.')
      }
    } catch (err) {
      setRegistroMsg(err instanceof Error ? err.message : 'Error al registrar.')
    } finally {
      setRegistrando(false)
    }
  }

  const esArt54 = datos.motivo === 'renuncia_54'
  const esDespido58 = datos.motivo === 'despido_58'
  /** Art. 54 y Art. 58: comisiones solo como adeudos. */
  const comisionesComoAdeudo = esArt54 || esDespido58
  /** D.L. 593/594: sin bloque de comisiones. */
  const mostrarComisiones =
    datos.motivo !== 'renuncia_593' && datos.motivo !== 'renuncia_594'
  const labelEmpresa = etiquetaEmpresaPatrono(datos.tipoPatrono)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-[10px] leading-snug text-slate-500">
          Liquidación Call Center / 130 · despido Art. 58/59 · renuncia D.L. 592/593/594 y Art. 54 ·
          impresión carta sin membrete. Informativo; no sustituye dictamen.
          {borradorHint ? (
            <>
              {' '}
              · Borrador en este navegador (se borra al cerrar la pestaña).
            </>
          ) : null}
        </p>
        <button
          type="button"
          onClick={limpiarFormulario}
          className="shrink-0 border border-mtps-line px-2 py-0.5 text-[10px] font-medium text-mtps-navy hover:bg-mtps-mist"
          title="Vacía el formulario y el borrador de esta pestaña"
        >
          Limpiar formulario
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 md:grid-cols-3 xl:grid-cols-4">
        <Campo label="Tipo de patrono">
          <select
            value={datos.tipoPatrono}
            onChange={(e) => patch('tipoPatrono', e.target.value as TipoPatrono)}
            className={inputCls}
          >
            <option value="PJ">Personería Jurídica</option>
            <option value="PN">Persona Natural</option>
          </select>
        </Campo>
        <Campo label="Rubro (D.E. 11)">
          <select
            value={datos.rubroId}
            onChange={(e) => patch('rubroId', e.target.value as RubroMinimoId)}
            className={inputCls}
          >
            {RUBROS_SALARIO_MINIMO.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label={labelEmpresa} className="col-span-2">
          <input
            value={datos.empresa}
            onChange={(e) => patch('empresa', e.target.value)}
            className={inputCls}
            placeholder={datos.tipoPatrono === 'PN' ? 'Nombre del dueño' : 'Razón social'}
          />
        </Campo>
        <Campo label="Trabajador(a)" className="col-span-2 md:col-span-1 xl:col-span-2">
          <input
            value={datos.nombre}
            onChange={(e) => patch('nombre', e.target.value)}
            className={inputCls}
          />
        </Campo>
        <Campo label="DUI">
          <input value={datos.dui} onChange={(e) => patch('dui', e.target.value)} className={inputCls} />
        </Campo>
        <Campo label="Cargo">
          <input
            value={datos.cargo}
            onChange={(e) => patch('cargo', e.target.value)}
            className={inputCls}
          />
        </Campo>
        <Campo label="Género">
          <select
            value={datos.genero}
            onChange={(e) => patch('genero', e.target.value as DatosLiquidacion['genero'])}
            className={inputCls}
          >
            <option value="">—</option>
            <option value="Masculino">Masculino</option>
            <option value="Femenino">Femenino</option>
          </select>
        </Campo>
        <Campo label="Salario mensual">
          <input
            type="number"
            min={0}
            step={0.01}
            value={datos.salarioMensual || ''}
            onChange={(e) => patch('salarioMensual', Math.max(0, Number(e.target.value) || 0))}
            className={inputCls}
          />
        </Campo>
        <Campo label="Ingreso">
          <input
            type="date"
            value={datos.ingresoIso}
            onChange={(e) => patch('ingresoIso', e.target.value)}
            className={inputCls}
          />
        </Campo>
        <Campo label="Salida / efectiva">
          <input
            type="date"
            value={datos.salidaIso}
            onChange={(e) => patch('salidaIso', e.target.value)}
            className={inputCls}
          />
        </Campo>
        <Campo label="Motivo">
          <select
            value={datos.motivo}
            onChange={(e) => patch('motivo', e.target.value as MotivoLiquidacion)}
            className={inputCls}
          >
            {MOTIVOS_LIQUIDACION.map((m) => (
              <option key={m.id} value={m.id}>
                {m.corto}
              </option>
            ))}
          </select>
        </Campo>
        {esArt54 ? (
          <>
            <label className="flex items-end gap-1.5 pb-1 text-[11px] leading-tight text-mtps-navy">
              <input
                type="checkbox"
                className="shrink-0"
                checked={datos.vacacionPeriodoAnteriorAdeudada}
                onChange={(e) => patch('vacacionPeriodoAnteriorAdeudada', e.target.checked)}
              />
              Vacación anterior adeudada
            </label>
            <label className="flex items-end gap-1.5 pb-1 text-[11px] leading-tight text-mtps-navy">
              <input
                type="checkbox"
                className="shrink-0"
                checked={datos.aguinaldoCicloAdeudado}
                onChange={(e) => patch('aguinaldoCicloAdeudado', e.target.checked)}
              />
              Aguinaldo adeudado
            </label>
          </>
        ) : null}
        {datos.motivo === 'renuncia_592' ? (
          <Campo label="Preaviso (Art. 2)">
            <select
              value={datos.preavisoDias}
              onChange={(e) => patch('preavisoDias', Number(e.target.value) as PreavisoDias)}
              className={inputCls}
            >
              <option value={15}>15 días</option>
              <option value={30}>30 días</option>
            </select>
          </Campo>
        ) : null}
        {datos.motivo === 'despido_58' ? (
          <>
            <label className="flex items-end gap-1.5 pb-1 text-[11px] text-mtps-navy">
              <input
                type="checkbox"
                checked={datos.contratoAPlazo}
                onChange={(e) => patch('contratoAPlazo', e.target.checked)}
              />
              Art. 59 a plazo
            </label>
            {datos.contratoAPlazo ? (
              <Campo label="Vence plazo">
                <input
                  type="date"
                  value={datos.plazoFinIso}
                  onChange={(e) => patch('plazoFinIso', e.target.value)}
                  className={inputCls}
                />
              </Campo>
            ) : null}
          </>
        ) : null}
      </div>

      {esArt54 ? (
        <p className="text-[10px] leading-snug text-slate-500">
          Art. 54 CT: salario del mes (sin prestación de decreto). Vacación/aguinaldo solo si hay
          adeudo de período cerrado. Las comisiones aquí solo registran montos pendientes de pago.
        </p>
      ) : null}
      {esDespido58 ? (
        <p className="text-[10px] leading-snug text-slate-500">
          Art. 58: las comisiones se capturan como adeudos (montos pendientes), no como promedio
          diario para indemnización, vacación o aguinaldo.
        </p>
      ) : null}
      {!mostrarComisiones ? (
        <p className="text-[10px] leading-snug text-slate-500">
          D.L. 593 / D.L. 594: no aplica el cálculo de comisiones.
        </p>
      ) : null}

      {mostrarComisiones ? (
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
            {comisionesComoAdeudo
              ? 'Comisiones adeudadas · montos pendientes (no promedio diario)'
              : '6 comisiones documentadas · diario = suma montos ÷ suma días'}
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-6">
            {datos.comisiones.map((c, i) => (
              <div key={i} className="border border-mtps-line bg-white px-1.5 py-1">
                <p className="text-[9px] font-semibold text-mtps-navy/60">
                  {comisionesComoAdeudo ? `Adeudo ${i + 1}` : `Mes ${i + 1}`}
                </p>
                <input
                  type="month"
                  value={c.mes}
                  onChange={(e) => {
                    const next = [...datos.comisiones]
                    next[i] = { ...next[i], mes: e.target.value }
                    patch('comisiones', next)
                  }}
                  className={`${inputCls} mb-0.5`}
                />
                {comisionesComoAdeudo ? (
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    placeholder="Monto adeudado $"
                    title="Monto adeudado"
                    value={c.monto || ''}
                    onChange={(e) => {
                      const next = [...datos.comisiones]
                      next[i] = { ...next[i], monto: Math.max(0, Number(e.target.value) || 0) }
                      patch('comisiones', next)
                    }}
                    className={inputCls}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-0.5">
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      placeholder="$"
                      title="Monto"
                      value={c.monto || ''}
                      onChange={(e) => {
                        const next = [...datos.comisiones]
                        next[i] = { ...next[i], monto: Math.max(0, Number(e.target.value) || 0) }
                        patch('comisiones', next)
                      }}
                      className={inputCls}
                    />
                    <input
                      type="number"
                      min={0}
                      max={31}
                      step={1}
                      placeholder="días"
                      title="Días laborados"
                      value={c.diasLaborados || ''}
                      onChange={(e) => {
                        const next = [...datos.comisiones]
                        next[i] = {
                          ...next[i],
                          diasLaborados: Math.max(0, Number(e.target.value) || 0),
                        }
                        patch('comisiones', next)
                      }}
                      className={inputCls}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {resultado ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-2 border border-mtps-navy bg-mtps-navy px-3 py-2 text-white">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wide text-white/70">
                Resultado · {decretoCorto(datos.motivo)}
              </p>
              <p className="font-mono text-lg font-bold tabular-nums leading-tight">
                {resultado.diasServicio} días · {fmtMoney(resultado.total)}
              </p>
            </div>
            <p className="text-[10px] text-white/80">
              Tope {fmtMoney(resultado.diarioTope)} ({resultado.topeFactor}× {resultado.etiquetaRubro})
              {resultado.diarioComision > 0
                ? ` · comisión ${fmtMoney(resultado.diarioComision)}/día`
                : resultado.comisionesAdeudo
                  ? ` · comisiones adeudadas ${fmtMoney(resultado.comisionesAdeudo.monto)}`
                  : ''}
            </p>
          </div>

          <ul className="grid grid-cols-2 gap-1.5 md:grid-cols-3 xl:grid-cols-5">
            {[
              resultado.salarioMes,
              resultado.prestacion,
              resultado.vacaciones,
              resultado.aguinaldo,
              resultado.quincena25,
              resultado.comisionesAdeudo,
            ]
              .filter(Boolean)
              .map((c) => (
                <li key={c!.id} className="border border-mtps-line bg-white px-2 py-1.5">
                  <p className="text-[9px] font-semibold uppercase leading-tight tracking-wide text-mtps-navy/70">
                    {c!.concepto}
                  </p>
                  <p className="font-mono text-base font-bold tabular-nums leading-tight text-mtps-navy">
                    {fmtMoney(c!.monto)}
                  </p>
                  <p className="text-[9px] leading-snug text-slate-500">{c!.articulo}</p>
                </li>
              ))}
          </ul>

          {resultado.avisos.length ? (
            <ul className="max-h-28 space-y-0.5 overflow-y-auto border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10px] leading-snug text-amber-950">
              {resultado.avisos.map((a) => (
                <li key={a}>· {a}</li>
              ))}
            </ul>
          ) : null}

          <div className="sticky bottom-0 z-20 flex flex-wrap gap-1.5 border border-mtps-navy bg-white px-2 py-2 shadow-[0_-4px_12px_rgba(15,23,42,0.12)]">
            <button
              type="button"
              onClick={abrirVisorDocumentos}
              className="border border-mtps-navy bg-mtps-navy px-3 py-1.5 text-[11px] font-medium text-white hover:opacity-90"
            >
              Documentos
            </button>
            <button
              type="button"
              disabled={registrando || !calculoSheetsDisponible()}
              onClick={() => void guardar()}
              className="border border-mtps-line px-2.5 py-1.5 text-[11px] font-medium text-mtps-navy hover:bg-mtps-mist disabled:opacity-50"
            >
              {registrando ? '…' : 'Registrar Base'}
            </button>
          </div>
          {registroMsg ? <p className="text-[10px] text-slate-600">{registroMsg}</p> : null}
          {!calculoSheetsDisponible() ? (
            <p className="text-[10px] text-amber-800">
              Historial: configure VITE_SIAC_GAS_URL y el token del Web App.
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">Indique ingreso y salida para calcular.</p>
      )}

      {esOwner ? (
        <div className="border border-mtps-navy/30 bg-mtps-mist/40">
          <button
            type="button"
            onClick={() => setOwnerAbierto((v) => !v)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-mtps-navy hover:bg-mtps-mist"
            aria-expanded={ownerAbierto}
          >
            <span>Owner · Base / Consolidado / GRF</span>
            <span className="font-mono text-[10px] text-mtps-navy/70">{ownerAbierto ? '−' : '+'}</span>
          </button>
          {ownerAbierto ? (
            <div className="border-t border-mtps-navy/20 px-3 pb-3 pt-2">
              <CalculoOwnerPanel />
            </div>
          ) : null}
        </div>
      ) : null}

      {visorAbierto && resultado ? (
        <div
          className="fixed inset-0 z-[120] flex flex-col bg-slate-900/75 p-0 backdrop-blur-[1px] sm:p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Visor de documentos"
          onClick={() => setVisorAbierto(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setVisorAbierto(false)
            if (e.key === '+' || e.key === '=') zoomEn(1)
            if (e.key === '-') zoomEn(-1)
          }}
        >
          <div
            className="mx-auto flex h-full w-full max-w-7xl overflow-hidden border border-slate-600 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <aside className="flex w-44 shrink-0 flex-col border-r border-slate-600 bg-slate-950 sm:w-52">
              <div className="border-b border-slate-700 px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Documentos
                </p>
                <p className="text-[10px] text-slate-500">Carta · sin membrete</p>
              </div>
              <nav
                className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5"
                aria-label="Documentos aplicables al motivo"
              >
                {docsVisor.map((d) => {
                  const activo = docActivo === d.id
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDocActivo(d.id)}
                      className={`flex w-full flex-col gap-0.5 px-2.5 py-2 text-left text-[11px] transition ${
                        activo
                          ? 'bg-mtps-navy text-white'
                          : 'text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-medium leading-tight">{d.corto}</span>
                      <span
                        className={`text-[9px] leading-tight ${activo ? 'text-white/70' : 'text-slate-500'}`}
                      >
                        Aplicable
                      </span>
                    </button>
                  )
                })}
              </nav>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
              <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-600 bg-slate-900 px-3 py-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold uppercase tracking-wide text-white">
                    {tituloDocumentoCalculo(docActivo)}
                  </h3>
                  <p className="text-[10px] text-slate-300">
                    Vista previa · 1 página carta (8.5 × 11 in)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-0.5 border border-slate-500 bg-slate-800">
                    <button
                      type="button"
                      onClick={() => zoomEn(-1)}
                      disabled={docZoom <= ZOOM_PASOS[0]}
                      className="px-2.5 py-1.5 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-40"
                      aria-label="Alejar"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocZoom(ZOOM_INICIAL)}
                      className="min-w-[3.5rem] px-2 py-1.5 font-mono text-[11px] tabular-nums text-white hover:bg-slate-700"
                      title="Restablecer zoom"
                    >
                      {Math.round(docZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      onClick={() => zoomEn(1)}
                      disabled={docZoom >= ZOOM_PASOS[ZOOM_PASOS.length - 1]}
                      className="px-2.5 py-1.5 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-40"
                      aria-label="Acercar"
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={imprimirPreview}
                    className="border border-mtps-navy bg-mtps-navy px-3 py-1.5 text-[11px] font-medium text-white hover:opacity-90"
                  >
                    Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisorAbierto(false)}
                    className="grid h-8 w-8 place-items-center border border-slate-500 text-lg font-bold text-white hover:bg-slate-700"
                    aria-label="Cerrar"
                  >
                    ×
                  </button>
                </div>
              </header>
              <div
                className="min-h-0 flex-1 overflow-auto bg-slate-600/90 p-4 sm:p-6"
                onWheel={(e) => {
                  if (!e.ctrlKey && !e.metaKey) return
                  e.preventDefault()
                  zoomEn(e.deltaY < 0 ? 1 : -1)
                }}
              >
                <div
                  className="mx-auto"
                  style={{
                    width: CARTA_ANCHO_PX * docZoom,
                    height: CARTA_ALTO_PX * docZoom,
                  }}
                >
                  <div
                    className="origin-top-left bg-white shadow-2xl ring-1 ring-black/25"
                    style={{
                      width: CARTA_ANCHO_PX,
                      height: CARTA_ALTO_PX,
                      transform: `scale(${docZoom})`,
                    }}
                  >
                    <iframe
                      key={docActivo}
                      ref={previewFrameRef}
                      title={tituloDocumentoCalculo(docActivo)}
                      srcDoc={docHtml}
                      className="block border-0 bg-white"
                      style={{ width: CARTA_ANCHO_PX, height: CARTA_ALTO_PX }}
                      scrolling="yes"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Campo({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="text-[9px] font-semibold uppercase leading-none tracking-wider text-mtps-navy/70">
        {label}
      </span>
      <div className="mt-0.5">{children}</div>
    </label>
  )
}

const inputCls =
  'w-full border border-mtps-line bg-white px-2 py-1 text-xs text-mtps-navy outline-none focus:border-mtps-navy'
