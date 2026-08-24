import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { rowspansMatriz, type FilaMatriz } from '../lib/orgKb'
import { tituloNombreUnidad } from '@/modules/mantenimiento/lib/ids'

const COLS = ['direccion', 'departamento', 'jefatura', 'oficina'] as const
const LABELS = ['Dirección', 'Departamento', 'Jefatura', 'Oficina'] as const

/** Tintas de columna = mismas de Organización → Catálogo (tipo de unidad). */
const COL_TINT: Record<(typeof COLS)[number], { th: string; td: string; empty: string }> = {
  direccion: {
    th: 'bg-slate-100 text-slate-700',
    td: 'bg-slate-100/90 font-medium text-slate-800',
    empty: 'bg-slate-50 text-slate-300',
  },
  departamento: {
    th: 'bg-sky-50 text-sky-800',
    td: 'bg-sky-50 text-sky-950',
    empty: 'bg-sky-50/40 text-slate-300',
  },
  jefatura: {
    th: 'bg-emerald-50 text-emerald-800',
    td: 'bg-emerald-50 text-emerald-950',
    empty: 'bg-emerald-50/40 text-slate-300',
  },
  oficina: {
    th: 'bg-amber-50 text-amber-900',
    td: 'bg-amber-50 text-amber-950',
    empty: 'bg-amber-50/40 text-slate-300',
  },
}

/** Bloques de dirección: se ciclan para separar una dirección de la siguiente. */
const BANDA_EXTRA = [
  'bg-white',
  'bg-slate-50',
  'bg-sky-50/50',
  'bg-emerald-50/45',
  'bg-amber-50/45',
  'bg-violet-50/45',
] as const

type Props = {
  filas: FilaMatriz[]
  emptyText: string
  extraHeaders: string[]
  renderExtra: (fila: FilaMatriz) => ReactNode[]
  expandKey?: string | null
  expandContent?: ReactNode
}

function cellNombre(
  fila: FilaMatriz,
  col: (typeof COLS)[number]
): string {
  return tituloNombreUnidad(fila[col]?.nombre || '') || '—'
}

function indicesBanda(spansDir: number[]): number[] {
  const out: number[] = []
  let banda = -1
  for (let i = 0; i < spansDir.length; i++) {
    if (spansDir[i] >= 0) banda++
    out.push(Math.max(0, banda))
  }
  return out
}

export function MatrizJerarquia({
  filas,
  emptyText,
  extraHeaders,
  renderExtra,
  expandKey,
  expandContent,
}: Props) {
  const spans = {
    direccion: rowspansMatriz(filas, 'direccion'),
    departamento: rowspansMatriz(filas, 'departamento'),
    jefatura: rowspansMatriz(filas, 'jefatura'),
    oficina: rowspansMatriz(filas, 'oficina'),
  }
  const extraCount = extraHeaders.length
  const banda = indicesBanda(spans.direccion)

  if (!filas.length) {
    return (
      <p className="rounded border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
        {emptyText}
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded border border-mtps-line bg-white">
      <table className="min-w-full border-collapse text-left text-sm">
        <thead className="text-[11px] font-semibold uppercase tracking-wide">
          <tr>
            {LABELS.map((h, hi) => (
              <th
                key={h}
                className={`border-b border-mtps-line px-3 py-2 ${COL_TINT[COLS[hi]].th}`}
              >
                {h}
              </th>
            ))}
            {extraHeaders.map((h) => (
              <th key={h} className="border-b border-mtps-line bg-slate-50 px-3 py-2 text-slate-500">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => {
            const extraBg = BANDA_EXTRA[banda[i] % BANDA_EXTRA.length]
            const nuevaDir = spans.direccion[i] >= 0
            const corte = nuevaDir && i > 0 ? 'border-t-2 border-mtps-navy/25' : 'border-t border-slate-100'
            return (
            <Fragment key={fila.key}>
              <tr className={`${corte} align-top`}>
                {COLS.map((col) => {
                  const span = spans[col][i]
                  if (span < 0) return null
                  const empty = !fila[col]
                  const tint = empty ? COL_TINT[col].empty : COL_TINT[col].td
                  return (
                    <td
                      key={col}
                      rowSpan={span > 1 ? span : undefined}
                      className={`px-3 py-2 ${tint} ${span > 1 ? 'border-r border-white/80' : ''}`}
                    >
                      {cellNombre(fila, col)}
                    </td>
                  )
                })}
                {renderExtra(fila).map((cell, idx) => (
                  <td key={`${fila.key}-x-${idx}`} className={`px-3 py-2 ${extraBg}`}>
                    {cell}
                  </td>
                ))}
              </tr>
              {expandKey === fila.key && expandContent ? (
                <tr className={extraBg}>
                  <td colSpan={4 + extraCount} className="px-3 py-3">
                    {expandContent}
                  </td>
                </tr>
              ) : null}
            </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
