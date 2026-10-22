import { useState } from 'react'
import { KB_SEDE_CASA_DEFAULT } from '@/types/conocimiento'
import { syncOfertasServicio } from '@/modules/conocimiento/api/ofertaSede'
import { cadenaOrganica } from '@/modules/conocimiento/lib/orgKb'
import type { OrgUnidad, Servicio } from '@/types/siac'
import { upsertServicio } from '../api/catalog'
import { nextServicioId } from '../lib/ids'

type Props = {
  unidadPadreId: string
  unidades: OrgUnidad[]
  servicios: Servicio[]
  sedeId: string
  busy: boolean
  currentEmail?: string
  onBusy: (v: boolean) => void
  onDone: () => void
  onCancel: () => void
  onError: (msg: string) => void
}

export function AltaServicioFromArbol({
  unidadPadreId,
  unidades,
  servicios,
  sedeId,
  busy,
  currentEmail,
  onBusy,
  onDone,
  onCancel,
  onError,
}: Props) {
  const [nombre, setNombre] = useState('')
  const [tramiteCod, setTramiteCod] = useState('')
  const cadena = cadenaOrganica(unidades, unidadPadreId)

  async function guardar() {
    if (!nombre.trim()) {
      onError('Indica el nombre del servicio.')
      return
    }
    onBusy(true)
    try {
      const id = nextServicioId(
        nombre,
        servicios.map((s) => s.servicioId)
      )
      await upsertServicio(
        {
          servicioId: id,
          unidadId: unidadPadreId,
          nombre: nombre.trim(),
          tramiteCod: tramiteCod.trim().toUpperCase() || undefined,
          activo: true,
        },
        currentEmail
      )
      const sedeIds = [KB_SEDE_CASA_DEFAULT]
      if (sedeId && sedeId !== KB_SEDE_CASA_DEFAULT) sedeIds.push(sedeId)
      await syncOfertasServicio({
        servicioId: id,
        direccionId: cadena.direccion?.unidadId || '',
        sedeIds,
        actorEmail: currentEmail,
      })
      onDone()
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'No se pudo crear el servicio')
    } finally {
      onBusy(false)
    }
  }

  return (
    <div className="space-y-3 rounded border border-violet-200 bg-violet-50/70 p-3 text-sm">
      <p className="font-semibold text-violet-950">Crear servicio</p>
      <p className="text-[11px] text-slate-600">
        Cuelga de esta unidad. Sede Central queda en la oferta
        {sedeId && sedeId !== KB_SEDE_CASA_DEFAULT ? ' y también esta sede' : ''}. No crea cola.
      </p>
      <div className="flex flex-wrap gap-2">
        <label className="min-w-[12rem] flex-1 text-sm">
          <span className="siac-field-label">Nombre</span>
          <input id="altaserviciofromarbol-nombre" name="altaserviciofromarbol-nombre"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            disabled={busy}
          />
        </label>
        <label className="min-w-[8rem] text-sm">
          <span className="siac-field-label">Trámite ATUS</span>
          <input id="altaserviciofromarbol-tramitecod" name="altaserviciofromarbol-tramitecod"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs uppercase"
            value={tramiteCod}
            onChange={(e) => setTramiteCod(e.target.value)}
            disabled={busy}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded bg-mtps-navy px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          disabled={busy}
          onClick={() => void guardar()}
        >
          Guardar servicio
        </button>
        <button type="button" className="text-xs text-slate-600 underline" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
