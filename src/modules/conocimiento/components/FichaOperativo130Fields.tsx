import type { KbFicha, KbOperativo130 } from '@/types/conocimiento'

const field = 'mt-1 w-full rounded border border-mtps-line px-2 py-1.5 text-sm'

type Props = {
  ficha: KbFicha
  onChange: (f: KbFicha) => void
  disabled?: boolean
}

function patchOp(ficha: KbFicha, patch: Partial<KbOperativo130>): KbOperativo130 {
  return { ...(ficha.operativo130 || {}), ...patch }
}

/**
 * Proyección Call Center 130: trámite paraguas / motivo → LIST_TRAM & LIST_MOTIV al publicar.
 */
export function FichaOperativo130Fields({ ficha, onChange, disabled }: Props) {
  const op = ficha.operativo130 || {}

  return (
    <div className="sm:col-span-2 space-y-3 rounded border border-mtps-line/70 bg-mtps-mist/15 p-3">
      <div>
        <p className="text-xs font-bold uppercase text-mtps-navy">Operativo Call Center 130</p>
        <p className="mt-1 text-[11px] leading-snug text-slate-600">
          Al publicar (VIGENTE): (1) trámite paraguas → actualiza <strong>LIST_TRAM</strong>; (2)
          motivo de consulta → crea <strong>LIST_MOTIV</strong> bajo el trámite padre; (3) base legal
          de esta ficha → botón <strong>Normativa</strong> en Call Center.
        </p>
      </div>

      <label className="block text-xs font-semibold uppercase text-mtps-navy/70">
        Código LIST_TRAM (tramiteCod)
        <input id="fichaoperativo130fields-tramitecod" name="fichaoperativo130fields-tramitecod"
          className={field}
          value={ficha.tramiteCod}
          disabled={disabled}
          placeholder="REN_VOL, RNCAM, MI_TRAM…"
          onChange={(e) => onChange({ ...ficha, tramiteCod: e.target.value.toUpperCase() })}
        />
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input id="fichaoperativo130fields-true" name="fichaoperativo130fields-true"
          type="checkbox"
          checked={op.esTramiteParaguas === true}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...ficha,
              operativo130: patchOp(ficha, { esTramiteParaguas: e.target.checked }),
            })
          }
        />
        Trámite paraguas (un código, varios motivos/fichas)
      </label>

      {op.esTramiteParaguas ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="text-xs font-semibold uppercase text-mtps-navy/70">
              Título en selector 130
            </span>
            <input id="fichaoperativo130fields-titulolisttram" name="fichaoperativo130fields-titulolisttram"
              className={field}
              disabled={disabled}
              placeholder={ficha.nombre || 'Igual que nombre del servicio'}
              value={op.tituloListTram || ''}
              onChange={(e) =>
                onChange({
                  ...ficha,
                  operativo130: patchOp(ficha, { tituloListTram: e.target.value }),
                })
              }
            />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input id="fichaoperativo130fields-false" name="fichaoperativo130fields-false"
              type="checkbox"
              checked={op.cubreKb !== false}
              disabled={disabled}
              onChange={(e) =>
                onChange({
                  ...ficha,
                  operativo130: patchOp(ficha, { cubreKb: e.target.checked }),
                })
              }
            />
            Ocultar fichas KB duplicadas bajo este trámite
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="text-xs font-semibold uppercase text-mtps-navy/70">
              Patrones regex (uno por línea)
            </span>
            <textarea id="fichaoperativo130fields-n" name="fichaoperativo130fields-n"
              className={`${field} font-mono text-xs`}
              rows={2}
              disabled={disabled}
              value={(op.patronesKb || []).join('\n')}
              onChange={(e) =>
                onChange({
                  ...ficha,
                  operativo130: patchOp(ficha, {
                    patronesKb: e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  }),
                })
              }
            />
          </label>
        </div>
      ) : null}

      <label className="flex items-center gap-2 text-sm">
        <input id="fichaoperativo130fields-true-2" name="fichaoperativo130fields-true-2"
          type="checkbox"
          checked={op.esMotivoConsulta === true}
          disabled={disabled}
          onChange={(e) =>
            onChange({
              ...ficha,
              operativo130: patchOp(ficha, { esMotivoConsulta: e.target.checked }),
            })
          }
        />
        Motivo de consulta 130 (opción bajo trámite paraguas)
      </label>

      {op.esMotivoConsulta ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="text-xs font-semibold uppercase text-mtps-navy/70">
              Trámite padre
            </span>
            <input id="fichaoperativo130fields-tramitecod-2" name="fichaoperativo130fields-tramitecod-2"
              className={field}
              disabled={disabled}
              placeholder="REN_VOL"
              value={op.tramitePadreCod || ficha.tramiteCod || ''}
              onChange={(e) =>
                onChange({
                  ...ficha,
                  operativo130: patchOp(ficha, { tramitePadreCod: e.target.value.toUpperCase() }),
                })
              }
            />
          </label>
          <label className="text-sm">
            <span className="text-xs font-semibold uppercase text-mtps-navy/70">
              Código MOT (opcional)
            </span>
            <input id="fichaoperativo130fields-motivocod" name="fichaoperativo130fields-motivocod"
              className={field}
              disabled={disabled}
              placeholder="MOT_042 — se asigna al publicar si vacío"
              value={op.motivoCod || ''}
              onChange={(e) =>
                onChange({
                  ...ficha,
                  operativo130: patchOp(ficha, { motivoCod: e.target.value.toUpperCase() }),
                })
              }
            />
          </label>
          <p className="sm:col-span-2 text-[11px] text-slate-500">
            El nombre del motivo en captura es el <strong>nombre del servicio/ficha</strong> (
            {ficha.nombre || '—'}).
          </p>
        </div>
      ) : null}
    </div>
  )
}
