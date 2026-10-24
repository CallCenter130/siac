import { canModificarFichaAtus, canWriteAtusEspejo, useAuth } from '@/core'
import { FormularioAtusSiac } from '../components/FormularioAtusSiac'
import { AtusPanel } from '../components/AtusPanel'

/** Menú principal SIAC — recepción ATUS-SIAC + herramientas espejo/ops. */
export function AtusPage() {
  const auth = useAuth()
  const roles = auth.profile?.roles

  return (
    <div className="space-y-6">
      <FormularioAtusSiac
        turno={null}
        sedeIdInicial={auth.profile?.sedeIds?.[0] || ''}
        currentEmail={auth.user?.email || undefined}
        currentUid={auth.user?.uid || undefined}
        canWrite={canWriteAtusEspejo(roles)}
        puedeModificarFicha={canModificarFichaAtus(roles)}
      />

      {/* Ops / espejo puntual — colapsable operativo para admin */}
      {auth.canWrite || auth.hasRole('ROOT') ? (
        <details className="rounded-2xl border border-dashed border-mtps-line bg-slate-50/80 p-4">
          <summary className="cursor-pointer text-sm font-semibold text-mtps-navy">
            Herramientas ops · espejo / cola REG
          </summary>
          <div className="mt-4">
            <AtusPanel
              canWrite={canWriteAtusEspejo(roles)}
              canOps={auth.canWrite}
              canDelete={auth.hasRole('ROOT')}
              currentEmail={auth.user?.email || undefined}
            />
          </div>
        </details>
      ) : null}
    </div>
  )
}
