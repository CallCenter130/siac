import { useMemo } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import { fichaYaVinculadaComoMotivo } from '@/modules/callcenter/lib/catalogoOperativo130'
import { CC_CAT_MOTIVO } from '@/modules/callcenter/lib/motivosCc'
import { SelectorMotivos130 } from './SelectorMotivos130'

type Props = {
  listas: ListaMaestraDoc[]
  tramiteCod: string
  tramiteNombre?: string
  direccionVinculada?: string
  disabled?: boolean
  onEditMotivo: (row: ListaMaestraDoc) => void
  onNuevoMotivo: (tramiteCod: string) => void
  onVincularMotivo: (motivo: ListaMaestraDoc, tramiteCod: string) => void
  onDesvincularMotivo: (motivo: ListaMaestraDoc, tramiteCod: string) => void
  onCrearMotivoDesdeFicha: (input: {
    tramiteCod: string
    servicioId: string
    nombre: string
  }) => void
  onVerListMotiv?: () => void
  onVerCentrosRecre?: () => void
  fichasSeleccionadas: Array<{ servicioId: string; nombre: string }>
}

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function pareceCentrosRecreacion(cod: string, nombre: string): boolean {
  const f = fold(`${cod} ${nombre}`)
  return /recre|ctro.?recre|centro.?recre/.test(f)
}

/**
 * Paso 2 en el formulario LIST_TRAM paraguas: selector LIST_MOTIV + atajos desde Conocimiento.
 */
export function MotivosParaguasPanel({
  listas,
  tramiteCod,
  tramiteNombre = '',
  direccionVinculada,
  disabled,
  onEditMotivo,
  onNuevoMotivo,
  onVincularMotivo,
  onDesvincularMotivo,
  onCrearMotivoDesdeFicha,
  onVerListMotiv,
  onVerCentrosRecre,
  fichasSeleccionadas,
}: Props) {
  const cod = String(tramiteCod || '').trim().toUpperCase()
  const dir = String(direccionVinculada || '').trim().toUpperCase()

  const motivosDa = useMemo(
    () =>
      listas
        .filter(
          (m) =>
            m.codCategoria === CC_CAT_MOTIVO &&
            m.activo !== false &&
            String(m.direccionVinculada || '').trim().toUpperCase() === 'DA'
        )
        .slice(0, 8),
    [listas]
  )

  const fichasSinMotivo = useMemo(
    () =>
      fichasSeleccionadas.filter(
        (f) => !fichaYaVinculadaComoMotivo(listas, cod, f.servicioId, f.nombre)
      ),
    [listas, cod, fichasSeleccionadas]
  )

  const confusionCentros = pareceCentrosRecreacion(cod, tramiteNombre)

  if (!cod) {
    return (
      <p className="text-[11px] text-slate-500">
        Guarde el código LIST_TRAM para gestionar motivos vinculados.
      </p>
    )
  }

  return (
    <div className="space-y-3 rounded border border-blue-200 bg-blue-50/50 p-3">
      <div>
        <p className="text-xs font-semibold text-mtps-navy">Paso 2 · Motivos bajo {cod}</p>
        <p className="mt-1 text-[11px] text-slate-600">
          Aquí se vinculan filas <strong>LIST_MOTIV</strong> (motivos de consulta con Dirección).{' '}
          <strong>No</strong> son los ítems de la categoría <strong>CENTRORECRE</strong>{' '}
          (Conchalío, Tamarindo…): esos son sedes del selector «Centro de recreación» en el
          formulario 130.
        </p>
      </div>

      {confusionCentros ? (
        <div className="rounded border border-amber-300 bg-amber-50 px-2 py-2 text-[11px] text-amber-950">
          <p className="font-semibold">Centros de recreación — dos listas distintas</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>
              <strong>CENTRORECRE</strong> (tabla abajo, filtro categoría): nombres de cada centro
              físico.
            </li>
            <li>
              <strong>LIST_MOTIV</strong>: motivo «Centros de recreación» con Dirección{' '}
              <strong>DA</strong> (no cada centro como motivo).
            </li>
            <li>
              <strong>LIST_TRAM paraguas</strong> no suele hacer falta para centros: el agente elige
              tipo «CENTROS DE RECREACION» y luego el centro en CENTRORECRE.
            </li>
          </ul>
          {onVerCentrosRecre ? (
            <button
              type="button"
              className="mt-2 font-medium text-mtps-navy underline"
              onClick={onVerCentrosRecre}
            >
              Ver categoría CENTRORECRE (sedes)
            </button>
          ) : null}
        </div>
      ) : null}

      {!dir && confusionCentros ? (
        <p className="text-[11px] text-slate-600">
          Para filtrar motivos de DA, asigne <strong>Dirección que atiende el trámite = DA</strong>{' '}
          arriba, o marque «Solo Dirección DA» en el selector.
        </p>
      ) : null}

      {motivosDa.length && (confusionCentros || dir === 'DA') ? (
        <p className="text-[10px] text-slate-600">
          Motivos DA en LIST_MOTIV (ej.):{' '}
          {motivosDa.map((m) => m.lista).join(' · ')}
          {motivosDa.length >= 8 ? '…' : ''}
        </p>
      ) : null}

      <label className="block text-sm">
        <span className="siac-field-label">
          Motivos LIST_MOTIV (marque para vincular al paraguas {cod})
        </span>
        <div className="mt-1">
          <SelectorMotivos130
            listas={listas}
            tramiteCod={cod}
            direccionVinculada={dir || (confusionCentros ? 'DA' : undefined)}
            disabled={disabled}
            onVincular={(m) => onVincularMotivo(m, cod)}
            onDesvincular={(m) => onDesvincularMotivo(m, cod)}
            onEditMotivo={onEditMotivo}
            onVerTodosListMotiv={onVerListMotiv}
          />
        </div>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded border border-mtps-navy/30 bg-white px-2 py-1 text-[11px] font-semibold text-mtps-navy hover:bg-mtps-mist/40 disabled:opacity-50"
          disabled={disabled}
          onClick={() => onNuevoMotivo(cod)}
        >
          + Nuevo motivo LIST_MOTIV
        </button>
        {onVerListMotiv ? (
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 underline hover:bg-slate-50"
            onClick={onVerListMotiv}
          >
            Abrir tabla LIST_MOTIV
          </button>
        ) : null}
      </div>

      {fichasSinMotivo.length ? (
        <div className="space-y-1 border-t border-blue-200/80 pt-2">
          <p className="text-[11px] font-medium text-slate-700">
            Atajo: crear motivo desde ficha Conocimiento (paso 1)
          </p>
          {fichasSinMotivo.map((f) => (
            <div
              key={f.servicioId}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50/80 px-2 py-1.5 text-xs"
            >
              <span className="min-w-0 truncate">{f.nombre}</span>
              <button
                type="button"
                className="shrink-0 font-medium text-emerald-900 underline disabled:opacity-50"
                disabled={disabled}
                onClick={() =>
                  onCrearMotivoDesdeFicha({
                    tramiteCod: cod,
                    servicioId: f.servicioId,
                    nombre: f.nombre,
                  })
                }
              >
                Crear LIST_MOTIV
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
