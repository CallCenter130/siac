import { useState } from 'react'
import { useAuth, useFichaPersonalConfig } from '@/core'
import { showFichaPersonalHeaderAlert } from '@/core/auth/fichaPersonal'
import { FichaPersonalModal } from './FichaPersonalModal'

/** Alerta fija: ROOT/ADMIN con ficha pendiente (solo si el switch global está activo). */
export function FichaPersonalHeaderAlert() {
  const auth = useAuth()
  const { config } = useFichaPersonalConfig()
  const [open, setOpen] = useState(false)

  if (!showFichaPersonalHeaderAlert(auth.profile, config.enabled)) return null

  return (
    <>
      <div
        className="border-b border-amber-600/40 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950"
        role="status"
      >
        <span>
          Pendiente: completar su <strong>ficha personal</strong>.
        </span>{' '}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="font-bold underline underline-offset-2 hover:text-amber-950"
        >
          Completar ahora
        </button>
      </div>
      {open ? (
        <FichaPersonalModal
          onCompleted={async () => {
            await auth.reloadProfile()
            setOpen(false)
          }}
        />
      ) : null}
    </>
  )
}
