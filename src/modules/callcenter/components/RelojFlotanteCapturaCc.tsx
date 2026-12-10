import { useState } from 'react'
import {
  CC_TIEMPO_OBJETIVO_CAPTURA_MIN,
  anuncioRelojCapturaCc,
  formatearMmSs,
} from '../lib/tiempoCapturaCc'

type Props = {
  /** Hay una captura en curso (el reloj corre). Si es false no se muestra nada. */
  activo: boolean
  segundos: number
  excedido: boolean
}

const CLAVE_MINIMIZADO = 'siac.cc.relojFlotante.minimizado'

function leerMinimizado(): boolean {
  try {
    return window.sessionStorage.getItem(CLAVE_MINIMIZADO) === '1'
  } catch {
    return false
  }
}

/**
 * Reloj flotante de captura (objetivo 7 min). Vive en el pie fijo del formulario, a la
 * derecha de «Finalizar gestión», fuera del área desplazable: queda visible mientras el
 * colaborador navega por el formulario y nunca tapa campos ni el botón.
 *
 * No invasivo: solo ícono + dígitos grandes; fondo sutil mientras no pasa el objetivo y rojo
 * sólido con «+7 min» al pasarlo; sin animación ni sonido propio (el tono único lo sigue
 * dando el formulario). Se puede minimizar; la preferencia dura la sesión.
 *
 * Accesibilidad: los dígitos (role="timer") no se anuncian cada segundo; una región
 * aria-live="polite" aparte solo cambia al cruzar el objetivo.
 */
export function RelojFlotanteCapturaCc({ activo, segundos, excedido }: Props) {
  const [minimizado, setMinimizado] = useState(leerMinimizado)

  function alternar() {
    setMinimizado((m) => {
      try {
        window.sessionStorage.setItem(CLAVE_MINIMIZADO, m ? '0' : '1')
      } catch {
        /* ignore */
      }
      return !m
    })
  }

  const anuncio = anuncioRelojCapturaCc(activo, excedido)

  const regionAnuncio = (
    <span className="sr-only" aria-live="polite" aria-atomic="true">
      {anuncio}
    </span>
  )

  if (!activo) return regionAnuncio

  const tiempo = formatearMmSs(segundos)
  const colores = excedido
    ? 'border-red-700 bg-red-600 text-white'
    : 'border-slate-300/70 bg-slate-100/70 text-mtps-navy'

  return (
    <div
      className={`pointer-events-none flex shrink-0 items-center gap-1.5 rounded-lg border px-2 ${colores}`}
      title={`Tiempo de captura de esta gestión. Objetivo: ${CC_TIEMPO_OBJETIVO_CAPTURA_MIN} minutos.`}
    >
      <span aria-hidden className={minimizado ? 'text-xs' : 'text-sm'}>
        ⏱
      </span>
      <span
        role="timer"
        aria-label={`Tiempo de captura de la gestión: ${tiempo}${
          excedido ? `, superó los ${CC_TIEMPO_OBJETIVO_CAPTURA_MIN} minutos` : ''
        }`}
        className={`font-mono font-extrabold tabular-nums leading-none ${
          minimizado ? 'text-sm' : 'text-[1.875rem]'
        }`}
      >
        {tiempo}
      </span>
      {excedido ? (
        <span
          aria-hidden
          className={`rounded bg-white/20 px-1 font-bold leading-tight ${
            minimizado ? 'text-[10px]' : 'text-xs'
          }`}
        >
          +{CC_TIEMPO_OBJETIVO_CAPTURA_MIN} min
        </span>
      ) : null}
      <button
        type="button"
        onClick={alternar}
        aria-pressed={minimizado}
        aria-label={minimizado ? 'Agrandar el reloj de captura' : 'Minimizar el reloj de captura'}
        title={minimizado ? 'Agrandar el reloj' : 'Minimizar el reloj'}
        className={`pointer-events-auto rounded px-1 text-xs leading-none opacity-70 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-current ${
          excedido ? 'text-white' : 'text-mtps-navy'
        }`}
      >
        {minimizado ? '▴' : '▾'}
      </button>
      {regionAnuncio}
    </div>
  )
}
