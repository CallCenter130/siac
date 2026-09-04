/**
 * Hook que arma las opciones de trámites del Call Center combinando:
 * - LIST_TRAM (operativo, desde listasMaestras)
 * - Catálogo de Conocimiento VIGENTE (kbPublicado, cualquier staff)
 * - Catálogo de Conocimiento en cualquier estado no obsoleto (kbFichas,
 *   solo si el usuario tiene alcance F8): BORRADOR, EN_REVISION, OBSERVADO,
 *   APROBADO, VIGENTE.
 */
import { useEffect, useMemo, useState } from 'react'
import { hasAnyRole, useAuth, veTodasLasSedes } from '@/core'
import type { ListaMaestraDoc } from '@/types/siac'
import type { KbFicha } from '@/types/conocimiento'
import {
  fetchKbFichasPublicadasParaCc,
  fetchKbPublicado,
  type KbPublicado,
} from '@/modules/conocimiento/api/kbPublicado'
import { fetchKbFichas } from '@/modules/conocimiento/api/kbFichas'
import {
  dedupPorNombre,
  tramitesDesdeKbFichas,
  tramitesDesdeKbPublicado,
} from '../lib/tramitesCatalogoCc'

function puedeListarFichas(roles: string[] | undefined): boolean {
  return veTodasLasSedes(roles) || hasAnyRole(roles, ['EDITOR_DG', 'REVISOR_DG', 'AUDITOR'])
}

export function useTramitesCatalogoCc(listasTram: ListaMaestraDoc[]) {
  const { profile } = useAuth()
  const roles = profile?.roles
  const unidadIds = profile?.unidadIds || []
  const [vigente, setVigente] = useState<KbPublicado[]>([])
  const [fichasRaw, setFichasRaw] = useState<KbFicha[]>([])

  useEffect(() => {
    let vivo = true
    fetchKbPublicado()
      .then((p) => {
        if (vivo) setVigente(p)
      })
      .catch(() => {
        if (vivo) setVigente([])
      })
    return () => {
      vivo = false
    }
  }, [])

  useEffect(() => {
    let vivo = true
    if (!puedeListarFichas(roles)) {
      setFichasRaw([])
      return
    }
    const nacional = veTodasLasSedes(roles)
    fetchKbFichas({ nacional, direccionIds: nacional ? undefined : unidadIds })
      .then((f) => {
        if (vivo) setFichasRaw(f)
      })
      .catch(() => {
        if (vivo) setFichasRaw([])
      })
    return () => {
      vivo = false
    }
  }, [roles?.join('|'), unidadIds.join('|')])

  const fichasOpciones = useMemo(
    () => tramitesDesdeKbFichas(fichasRaw, listasTram),
    [fichasRaw, listasTram]
  )

  return useMemo(() => {
    const cat = [...tramitesDesdeKbPublicado(vigente, listasTram), ...fichasOpciones]
    return dedupPorNombre([...listasTram, ...cat])
  }, [listasTram, vigente, fichasOpciones])
}

/**
 * Fichas VIGENTES de Conocimiento para modal Trámite/Normativa.
 * Lee `kbPublicado` (cualquier staff); no `kbFichas` nacional (solo ROOT/ADMIN).
 */
export function useKbFichasCc() {
  const [fichas, setFichas] = useState<KbFicha[]>([])

  useEffect(() => {
    let vivo = true
    fetchKbFichasPublicadasParaCc()
      .then((f) => {
        if (vivo) setFichas(f)
      })
      .catch(() => {
        if (vivo) setFichas([])
      })
    return () => {
      vivo = false
    }
  }, [])

  return fichas
}
