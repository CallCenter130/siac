import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '@/core'
import { FichaPersonalModal } from '@/app/layout/FichaPersonalModal'
import { useAlertasSiac } from '../hooks/useAlertasSiac'

/** Cintillos apilados (manuales con flag + automáticas elegidas). */
export function AlertasCintillo() {
  const auth = useAuth()
  const { cintillo, markAtendida, solicitarConfirmacion } = useAlertasSiac()
  const [fichaOpen, setFichaOpen] = useState(false)

  if (!cintillo.length) return null

  return (
    <>
      <div className="flex flex-col">
        {cintillo.map((a) => (
          <div
            key={a.id}
            className="border-b border-amber-600/40 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950"
            role="status"
          >
            <span className="font-semibold">{a.titulo}</span>
            {a.mensaje && !a.requireAck ? <span> — {a.mensaje}</span> : null}
            {a.requireAck || a.accion.tipo === 'confirmar_lectura' ? (
              <>
                {' '}
                <button
                  type="button"
                  className="font-bold underline underline-offset-2"
                  onClick={() => solicitarConfirmacion(a.id)}
                >
                  Leer y confirmar
                </button>
              </>
            ) : null}
            {a.accion.tipo === 'ficha' ? (
              <>
                {' '}
                <button
                  type="button"
                  className="font-bold underline underline-offset-2"
                  onClick={() => {
                    markAtendida(a.id, 'Abrió modal de ficha personal (cintillo)')
                    setFichaOpen(true)
                  }}
                >
                  Completar ahora
                </button>
              </>
            ) : null}
            {a.accion.tipo === 'ruta' && a.accion.to ? (
              <>
                {' '}
                <Link
                  to={a.accion.to}
                  className="font-bold underline underline-offset-2"
                  onClick={() => {
                    const to = a.accion.tipo === 'ruta' ? a.accion.to : ''
                    markAtendida(a.id, `Navegó a ${to} (cintillo)`)
                  }}
                >
                  Ir
                </Link>
              </>
            ) : null}
          </div>
        ))}
      </div>
      {fichaOpen ? (
        <FichaPersonalModal
          onCompleted={async () => {
            await auth.reloadProfile()
            setFichaOpen(false)
          }}
        />
      ) : null}
    </>
  )
}
