/**
 * Alertas en `/consulta` (móvil del ciudadano): ding WebAudio + vibración.
 *
 * Requiere un gesto del usuario (opt-in) por políticas de autoplay del navegador.
 * Con el teléfono bloqueado o la pestaña en segundo plano el sonido suele NO reproducirse;
 * la vibración y las notificaciones del sistema tampoco están garantizadas en web.
 */
import { useEffect, useRef } from 'react'
import { sonarDing } from './useLocucion'

export type FaseAlertaConsulta =
  | 'cargando'
  | 'espera'
  | 'llamado'
  | 'atendiendo'
  | 'cerrado'
  | 'inexistente'

type Params = {
  fase: FaseAlertaConsulta
  /** Personas delante en la fila (0 = próximo; null = desconocido). */
  posicion: number | null
  habilitado: boolean
}

function vibrar(patron: number | number[]) {
  try {
    navigator.vibrate?.(patron)
  } catch {
    /* iOS / denegado */
  }
}

export function useAlertaFilaConsulta({ fase, posicion, habilitado }: Params) {
  const prevFase = useRef<FaseAlertaConsulta | null>(null)
  const prevPos = useRef<number | null>(null)
  const prevHab = useRef(false)
  const prealertaHecha = useRef(false)
  const llamadoHecho = useRef(false)

  useEffect(() => {
    if (!habilitado) {
      prevHab.current = false
      return
    }

    const acabaDeActivar = !prevHab.current
    prevHab.current = true

    const posAntes = prevPos.current
    const faseAntes = prevFase.current

    // Prealerta: al quedar exactamente 2 personas delante (o al entrar a ≤2 si saltó la cola).
    if (
      !prealertaHecha.current &&
      fase === 'espera' &&
      posicion !== null &&
      posicion <= 2 &&
      posicion >= 1 &&
      (posAntes === null || posAntes > 2)
    ) {
      prealertaHecha.current = true
      void sonarDing(0.9, 'grave', 0.55)
      vibrar([100, 60, 100])
    }

    const pasoALlamado = fase === 'llamado' && faseAntes !== null && faseAntes !== 'llamado'
    const activoYaLlamado = fase === 'llamado' && acabaDeActivar
    if (!llamadoHecho.current && (pasoALlamado || activoYaLlamado)) {
      llamadoHecho.current = true
      void sonarDing(1, 'triple', 0.7)
      vibrar([200, 80, 200, 80, 400])
    }

    prevFase.current = fase
    prevPos.current = posicion
  }, [fase, posicion, habilitado])
}
