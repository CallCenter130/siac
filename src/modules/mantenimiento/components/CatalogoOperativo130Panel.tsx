/**
 * Vista árbol trámite paraguas → motivos (LIST_TRAM / LIST_MOTIV).
 */
import { useMemo, useState } from 'react'
import type { ListaMaestraDoc } from '@/types/siac'
import {
  metaOperativoTram,
  motivosDeTramite,
  resumenOperativoTram,
  tramitesListTram,
  tramiteEsParaguasMotivos,
} from '@/modules/callcenter/lib/catalogoOperativo130'

type Props = {
  listas: ListaMaestraDoc[]
  canWrite: boolean
  onEditTramite: (row: ListaMaestraDoc) => void
  onEditMotivo: (row: ListaMaestraDoc) => void
  onNuevoMotivo: (tramiteCod: string) => void
  onNuevoTramiteParaguas: () => void
  onRenombrarTramite?: (row: ListaMaestraDoc, titulo: string) => Promise<void>
}

export function CatalogoOperativo130Panel({
  listas,
  canWrite,
  onEditTramite,
  onEditMotivo,
  onNuevoMotivo,
  onNuevoTramiteParaguas,
  onRenombrarTramite,
}: Props) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const [renombrando, setRenombrando] = useState<string | null>(null)
  const [tituloDraft, setTituloDraft] = useState('')
  const [busy, setBusy] = useState(false)

  const tramites = useMemo(() => tramitesListTram(listas), [listas])
  const paraguas = useMemo(
    () => tramites.filter((t) => tramiteEsParaguasMotivos(listas, t.codLista)),
    [listas, tramites]
  )
  const otros = useMemo(
    () => tramites.filter((t) => !tramiteEsParaguasMotivos(listas, t.codLista)),
    [listas, tramites]
  )

  async function guardarTitulo(row: ListaMaestraDoc) {
    const titulo = tituloDraft.trim()
    if (!titulo || !onRenombrarTramite) return
    setBusy(true)
    try {
      await onRenombrarTramite(row, titulo)
      setRenombrando(null)
      setTituloDraft('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="@container/op130 rounded-lg border border-mtps-line bg-mtps-mist/20 p-3 text-sm sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-mtps-navy">Catálogo operativo 130</h3>
          <p className="mt-1 text-xs leading-snug text-slate-600">
            Tres capas distintas — no se mezclan en un solo formulario:
          </p>
          <ol className="mt-2 grid list-decimal gap-1 pl-4 text-xs leading-snug text-slate-700 @lg/op130:grid-cols-3">
            <li>
              <strong>Trámite paraguas</strong> (LIST_TRAM): un código y un título en el selector
              130 — p. ej. <code className="font-mono">REN_VOL</code> · «Renuncia Voluntaria».
            </li>
            <li>
              <strong>Motivos</strong> (LIST_MOTIV): opciones bajo ese trámite. Créalos con «+
              Motivo bajo …» o al publicar en{' '}
              <a href="/conocimiento" className="font-medium text-mtps-navy underline">
                Conocimiento
              </a>
              .
            </li>
            <li>
              <strong>Normativa</strong>: artículos en la ficha de Conocimiento → Base legal. El
              agente las ve en Normativa del Call Center.
            </li>
          </ol>
        </div>
        {canWrite ? (
          <button
            type="button"
            className="shrink-0 rounded border border-mtps-navy/30 bg-white px-2.5 py-1 text-xs font-semibold text-mtps-navy hover:bg-mtps-mist/50"
            onClick={onNuevoTramiteParaguas}
          >
            + Trámite paraguas
          </button>
        ) : null}
      </div>

      {/* Rejilla flexible: 1 → 2 → 3 columnas; ítem expandido ocupa todo el ancho */}
      <div className="mt-3 grid grid-cols-1 gap-2 @md/op130:grid-cols-2 @2xl/op130:grid-cols-3">
        {paraguas.map((t) => {
          const cod = t.codLista
          const motivos = motivosDeTramite(listas, cod)
          const exp = abierto === cod
          const meta = metaOperativoTram(t)
          const editandoTitulo = renombrando === cod
          return (
            <div
              key={cod}
              className={`flex min-w-0 flex-col rounded border border-white bg-white/80 shadow-sm ${
                exp ? '@md/op130:col-span-2 @2xl/op130:col-span-3' : ''
              }`}
            >
              <button
                type="button"
                className="flex w-full flex-col gap-1 px-3 py-2.5 text-left hover:bg-mtps-mist/30 sm:flex-row sm:items-start sm:justify-between sm:gap-2"
                onClick={() => setAbierto(exp ? null : cod)}
              >
                <span className="min-w-0">
                  <span className="font-mono text-[11px] text-slate-500">{cod}</span>
                  <span className="ml-2 font-semibold uppercase text-mtps-ink">{t.lista}</span>
                  <span className="mt-0.5 block text-[10px] text-slate-500">
                    {resumenOperativoTram(t)}
                  </span>
                </span>
                <span className="shrink-0 self-start text-[11px] text-slate-500 sm:self-center">
                  {motivos.length} motivo(s) {exp ? '▾' : '▸'}
                </span>
              </button>
              {exp ? (
                <div className="border-t border-slate-100 px-3 py-2">
                  {canWrite && onRenombrarTramite ? (
                    <div className="mb-2 flex flex-wrap items-end gap-2">
                      {editandoTitulo ? (
                        <>
                          <label className="min-w-[12rem] flex-1 text-xs">
                            Título en selector 130
                            <input id={`catalogooperativo130panel-titulodraft-${cod}`} name={`catalogooperativo130panel-titulodraft-${cod}`}
                              className="mt-0.5 w-full rounded border border-slate-300 px-2 py-1 text-sm"
                              value={tituloDraft}
                              disabled={busy}
                              onChange={(e) => setTituloDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void guardarTitulo(t)
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            className="rounded bg-mtps-navy px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
                            disabled={busy || !tituloDraft.trim()}
                            onClick={() => void guardarTitulo(t)}
                          >
                            Guardar título
                          </button>
                          <button
                            type="button"
                            className="text-xs text-slate-600 underline"
                            onClick={() => {
                              setRenombrando(null)
                              setTituloDraft('')
                            }}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="text-[11px] font-medium text-mtps-navy underline"
                          onClick={() => {
                            setRenombrando(cod)
                            setTituloDraft(t.lista)
                          }}
                        >
                          Renombrar título visible
                        </button>
                      )}
                    </div>
                  ) : null}
                  {meta.patronesKb?.length ? (
                    <p className="mb-2 text-[10px] text-slate-500">
                      Oculta KB: {meta.patronesKb.join(' · ')}
                    </p>
                  ) : null}
                  <ul className="grid grid-cols-1 gap-1 @lg/op130:grid-cols-2">
                    {motivos.map((m) => (
                      <li
                        key={m.codLista}
                        className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-2 py-1"
                      >
                        <span className="min-w-0">
                          <span className="font-mono text-[10px] text-slate-400">{m.codLista}</span>{' '}
                          {m.lista}
                        </span>
                        {canWrite ? (
                          <button
                            type="button"
                            className="text-[11px] font-medium text-mtps-navy underline"
                            onClick={() => onEditMotivo(m)}
                          >
                            Editar
                          </button>
                        ) : null}
                      </li>
                    ))}
                    {!motivos.length ? (
                      <li className="text-xs text-slate-500 @lg/op130:col-span-2">
                        Sin motivos vinculados (valorExtra / tramitePadre).
                      </li>
                    ) : null}
                  </ul>
                  {canWrite ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="text-[11px] font-medium text-mtps-navy underline"
                        onClick={() => onEditTramite(t)}
                      >
                        Editar trámite
                      </button>
                      <button
                        type="button"
                        className="text-[11px] font-medium text-mtps-navy underline"
                        onClick={() => onNuevoMotivo(cod)}
                      >
                        + Motivo bajo {cod}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })}
        {!paraguas.length ? (
          <p className="col-span-full text-xs text-slate-500">
            No hay trámites paraguas. Use «+ Trámite paraguas» para crear el primero.
          </p>
        ) : null}
      </div>

      {otros.length ? (
        <p className="mt-3 text-[11px] text-slate-500">
          {otros.length} trámite(s) LIST_TRAM sin modo paraguas (selector directo + dirección).
        </p>
      ) : null}
    </section>
  )
}
