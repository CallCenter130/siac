import { useEffect, useState } from 'react'
import { useAuth } from '@/core'
import { MaintenanceGate } from '@/modules/shared-ui'
import { EscritorioAgenteCc } from '../components/EscritorioAgenteCc'
import { EscritorioSplitPlantaCc } from '../components/EscritorioSplitPlantaCc'
import { ControlPausasCc } from '../components/ControlPausasCc'
import { fechaSvHoy } from '../api/llamadasDiaCc'
import { subscribePausasDiaAgenteCc } from '../api/pausasCc'
import { pausaVigenteCc, type PausaRegistroCc } from '../lib/pausasCc'

/** Call Center canal 130 — pantalla agente. Detalle técnico: docs/manuales/tecnicos/07-INTEGRACIONES.md */
export function CallCenterPage() {
  const auth = useAuth()
  const email = auth.user?.email || auth.profile?.email || ''
  const [pausasHoy, setPausasHoy] = useState<PausaRegistroCc[]>([])
  const [correoTabToken, setCorreoTabToken] = useState(0)

  useEffect(() => {
    const clean = email.trim().toLowerCase()
    if (!clean) {
      setPausasHoy([])
      return
    }
    return subscribePausasDiaAgenteCc(
      clean,
      (rows) => setPausasHoy(rows),
      undefined,
      fechaSvHoy()
    )
  }, [email])

  const pausaActiva = pausaVigenteCc(pausasHoy)

  return (
    <MaintenanceGate>
      <EscritorioSplitPlantaCc>
        <div className="flex h-full min-h-0 flex-col gap-2 pr-0 lg:pr-1">
          {/* Misma altura visual (~2 líneas) que el header de la planta */}
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded border border-mtps-line bg-mtps-paper px-3 py-1.5 leading-tight">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-mtps-navy/70">
                  Canal 130
                </p>
                <h1 className="font-display text-base font-bold uppercase tracking-wide text-mtps-navy sm:text-lg">
                  Call Center
                </h1>
              </div>
              <p
                className="truncate text-[11px] text-mtps-ink/75"
                title="Atienda llamadas y correos; Zoom SIAC ajusta 3→2→1 columnas; arrastre el divisor para el ancho."
              >
                Atienda llamadas/correos · Zoom SIAC (3→2→1 col.) · divisor para ancho de planta
              </p>
            </div>
            {email ? (
              <div className="shrink-0">
                <ControlPausasCc
                  agenteEmail={email}
                  pausaActiva={pausaActiva}
                  pausasHoy={pausasHoy}
                  onIniciada={(pausa) => {
                    if (pausa.tipo === 'CALIFICACION_CORREO') {
                      setCorreoTabToken((n) => n + 1)
                    }
                  }}
                />
              </div>
            ) : null}
          </header>

          {email ? (
            <EscritorioAgenteCc
              agenteEmail={email}
              pausasHoy={pausasHoy}
              correoTabToken={correoTabToken}
            />
          ) : (
            <p className="border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              No se pudo obtener su correo. Cierre sesión e ingrese de nuevo con su cuenta
              institucional.
            </p>
          )}
        </div>
      </EscritorioSplitPlantaCc>
    </MaintenanceGate>
  )
}
