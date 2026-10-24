import { AVISO_FALTA_SIAC_OPERATIVO } from '@/core/pbxEnv'

/** Aviso cuando la planta o un tablero no tienen URL en Mantenimiento. */
export function AvisoFaltaSiacOperativo({ className = '' }: { className?: string }) {
  return (
    <p
      className={`rounded border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] leading-snug text-amber-950 ${className}`}
    >
      {AVISO_FALTA_SIAC_OPERATIVO}
    </p>
  )
}
