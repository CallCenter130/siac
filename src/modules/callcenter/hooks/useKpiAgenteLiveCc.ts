/**
 * KPI en vivo del colaborador (llamadas contestadas y correos respondidos
 * frente a la meta diaria de la ventana institucional).
 */
import { useEffect, useMemo, useState } from 'react'
import { subscribeGestionesDiaCc } from '../api/gestionesDiaCc'
import {
  fechaSvHoy,
  resumirLlamadasDia,
  subscribeLlamadasDiaAgenteCc,
  type ResumenLlamadasDiaCc,
} from '../api/llamadasDiaCc'
import {
  fetchMetaKpiColaboradorCc,
  type MetaKpiColaboradorLiveCc,
} from '../api/metaKpiDiaCc'
import {
  emailDocKey,
  gestionesDiaVacio,
  rankingGestionesDia,
  type GestionesDiaCc,
} from '../lib/gestionesDiaCc'
import {
  formatearRangoCortoSv,
  resumirAvanceKpiCanalCc,
  type AvanceKpiCanalCc,
} from '../lib/kpiSemanalCc'

const RESUMEN_VACIO: ResumenLlamadasDiaCc = {
  contestadas: 0,
  noContestadas: 0,
  perdidas: 0,
  total: 0,
}

export type KpiAgenteLiveCc = {
  hoy: string
  meta: MetaKpiColaboradorLiveCc | null
  ranking: GestionesDiaCc
  rankingErr: string | null
  resumenLlamadas: ResumenLlamadasDiaCc
  llamadasHoy: number
  correosHoy: number
  avanceLlamadas: AvanceKpiCanalCc
  avanceCorreos: AvanceKpiCanalCc
  descripcionVentana: string
  etiquetaModo: string
}

export function useKpiAgenteLiveCc(
  agenteEmail: string,
  opts?: { refreshToken?: number }
): KpiAgenteLiveCc {
  const hoy = fechaSvHoy()
  const yo = agenteEmail.trim().toLowerCase()
  const [ranking, setRanking] = useState<GestionesDiaCc>(() => gestionesDiaVacio(hoy))
  const [rankingErr, setRankingErr] = useState<string | null>(null)
  const [resumenLlamadas, setResumenLlamadas] = useState<ResumenLlamadasDiaCc>(RESUMEN_VACIO)
  const [meta, setMeta] = useState<MetaKpiColaboradorLiveCc | null>(null)

  useEffect(() => {
    setRanking(gestionesDiaVacio(hoy))
    setRankingErr(null)
    return subscribeGestionesDiaCc(
      (doc) => {
        setRanking(doc)
        setRankingErr(null)
      },
      (e) => setRankingErr(e.message),
      hoy
    )
  }, [hoy])

  useEffect(() => {
    if (!yo) {
      setResumenLlamadas(RESUMEN_VACIO)
      return
    }
    return subscribeLlamadasDiaAgenteCc(
      yo,
      (rows) => setResumenLlamadas(resumirLlamadasDia(rows)),
      undefined,
      hoy
    )
  }, [yo, hoy, opts?.refreshToken])

  useEffect(() => {
    let cancelled = false
    void fetchMetaKpiColaboradorCc({
      hoy,
      gestionesHoy: ranking,
    })
      .then((res) => {
        if (!cancelled) setMeta(res)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [hoy, ranking])

  const me = ranking.porAgente[emailDocKey(yo)]
  const correosHoy = me?.correos || 0
  const llamadasHoy = resumenLlamadas.contestadas

  const avanceLlamadas = useMemo(
    () => resumirAvanceKpiCanalCc({ avanzado: llamadasHoy, meta: meta?.metaPorAgenteDia ?? 0 }),
    [llamadasHoy, meta?.metaPorAgenteDia]
  )
  const avanceCorreos = useMemo(
    () =>
      resumirAvanceKpiCanalCc({
        avanzado: correosHoy,
        meta: meta?.correos.metaPorAgenteDia ?? 0,
      }),
    [correosHoy, meta?.correos.metaPorAgenteDia]
  )

  const descripcionVentana = meta
    ? `${meta.etiquetaModo} · ${formatearRangoCortoSv(meta.rangoDesde, meta.rangoHasta)}`
    : ''

  return {
    hoy,
    meta,
    ranking,
    rankingErr,
    resumenLlamadas,
    llamadasHoy,
    correosHoy,
    avanceLlamadas,
    avanceCorreos,
    descripcionVentana,
    etiquetaModo: meta?.etiquetaModo || '',
    // expose filas via ranking; consumers can recompute
  }
}

/** Reexport for panels that already ranked the team. */
export function filasRankingKpiAgente(ranking: GestionesDiaCc) {
  return rankingGestionesDia(ranking.porAgente)
}
