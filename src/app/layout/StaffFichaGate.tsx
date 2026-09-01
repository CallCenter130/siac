import type { ReactNode } from 'react'
import { useAuth, useFichaPersonalConfig } from '@/core'
import { mustBlockOnFichaPersonal } from '@/core/auth/fichaPersonal'
import { FichaPersonalModal } from './FichaPersonalModal'

/** Bloquea el shell hasta completar ficha (ROOT/ADMIN pueden saltar; ver alerta en header). */
export function StaffFichaGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const { config } = useFichaPersonalConfig()
  if (mustBlockOnFichaPersonal(auth.profile, config.enabled)) {
    return (
      <FichaPersonalModal
        onCompleted={async () => {
          await auth.reloadProfile()
        }}
      />
    )
  }
  return <>{children}</>
}
