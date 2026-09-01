/**
 * Hook que arma las opciones de trámites del Call Center combinando:
 * - LIST_TRAM (operativo, desde listasMaestras)
 * - Catálogo de Conocimiento VIGENTE (kbPublicado, cualquier staff)
 * - Catálogo de Conocimiento BORRADOR (kbFichas, solo si el usuario tiene alcance F8)
 */
import { useEffect, useMemo, useState } from 'react'
import { hasAnyRole, useAuth, veTodasLasSedes } from '@/core'
import type { ListaMaestraDoc } from '@/types/siac'
import { fetchKbPublicado, type KbPublicado } from '@/modules/conocimiento/api/kbPublicado'
import { fetchKbFichas } from '@/modules/conocimiento/api/kbFichas'
import {
  dedupPorNombre,
  tramitesDesdeKbFichasBorrador,
  tramitesDesdeKbPublicado,
} from '../lib/tramitesCatalogoCc'

function puedeListarBorradores(roles: string[] | undefined): boolean {
  return veTodasLasSedes(roles) || hasAnyRole(roles, ['EDITOR_DG', 'REVISOR_DG', 'AUDITOR'])
}

export function useTramitesCatalogoCc(listasTram: ListaMaestraDoc[]) {
  const { profile } = useAuth()
  const roles = profile?.roles
  const unidadIds = profile?.unidadIds || []
  const [vigente, setVigente] = useState<KbPublicado[]>([])
  const [borrador, setBorrador] = useState<ListaMaestraDoc[]>([])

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
    if (!puedeListarBorradores(roles)) {
      setBorrador([])
      return
    }
    const nacional = veTodasLasSedes(roles)
    fetchKbFichas({ nacional, direccionIds: nacional ? undefined : unidadIds })
      .then((fichas) => {
        if (vivo) setBorrador(tramitesDesdeKbFichasBorrador(fichas))
      })
      .catch(() => {
        if (vivo) setBorrador([])
      })
    return () => {
      vivo = false
    }
  }, [roles?.join('|'), unidadIds.join('|')])

  return useMemo(() => {
    const cat = [...tramitesDesdeKbPublicado(vigente), ...borrador]
    return dedupPorNombre([...listasTram, ...cat])
  }, [listasTram, vigente, borrador])
}
