import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { MtpsLogo } from './MtpsLogo'

type ConfirmOptions = {
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Resalta el botón de confirmar en rojo (acciones destructivas: eliminar, descartar). */
  danger?: boolean
}

type ConfirmFn = (message: string, options?: ConfirmOptions) => Promise<boolean>

type PendingConfirm = ConfirmOptions & {
  message: string
  resolve: (value: boolean) => void
}

const ConfirmContext = createContext<ConfirmFn | null>(null)

/**
 * Reemplazo con identidad institucional de `window.confirm()` (que muestra el
 * diálogo nativo del navegador, sin marca — "localhost:5173 dice…").
 * Se monta una sola vez en `App.tsx`; cualquier módulo usa `useConfirm()`.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const confirmBtnRef = useRef<HTMLButtonElement>(null)

  const confirm = useCallback<ConfirmFn>((message, options) => {
    return new Promise<boolean>((resolve) => {
      setPending({ message, ...options, resolve })
    })
  }, [])

  function close(result: boolean) {
    pending?.resolve(result)
    setPending(null)
  }

  useEffect(() => {
    if (!pending) return
    confirmBtnRef.current?.focus()
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') close(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-mtps-ink/60 p-4"
          onClick={() => close(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={pending.title || 'Confirmación'}
            className="w-full max-w-sm rounded-md border border-mtps-line bg-mtps-paper shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 rounded-t-md border-b border-mtps-line bg-mtps-navy px-4 py-2.5">
              <MtpsLogo className="h-6" variant="dark" />
            </div>
            <div className="space-y-3 p-4">
              <p className="font-display text-base font-bold text-mtps-navy">
                {pending.title || 'Confirmar acción'}
              </p>
              <p className="whitespace-pre-line text-sm text-mtps-ink">{pending.message}</p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-mtps-line px-4 py-3">
              <button
                type="button"
                className="rounded border border-mtps-line px-3 py-1.5 text-sm font-semibold text-mtps-ink hover:bg-mtps-mist"
                onClick={() => close(false)}
              >
                {pending.cancelLabel || 'Cancelar'}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                className={`rounded px-3 py-1.5 text-sm font-semibold text-white ${
                  pending.danger ? 'bg-mtps-danger hover:opacity-90' : 'bg-mtps-navy hover:bg-mtps-navy-mid'
                }`}
                onClick={() => close(true)}
              >
                {pending.confirmLabel || 'Aceptar'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  )
}

/** Diálogo de confirmación con identidad institucional — usar en vez de `window.confirm()`. */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext)
  if (!ctx) throw new Error('useConfirm() requiere <ConfirmProvider> montado (ver src/app/App.tsx)')
  return ctx
}
