/**
 * Versión de MTPS-Chrome-Bridge que SIAC exige en Call Center.
 *
 * Al publicar otra extensión hay que cambiar esta constante en el mismo
 * cambio que `export/MTPS-Chrome-Bridge/manifest.json` y los dos zip
 * idénticos: `export/MTPS-Chrome-Bridge.zip` y
 * `public/extensiones/MTPS-Chrome-Bridge.zip`.
 * La extensión informa la versión en `MTPS_BRIDGE_STATUS.version`
 * (content-crm.js) y en el evento `mtps-bridge-ready`.
 */
export const VERSION_BRIDGE_REQUERIDA = '1.4.1'
// La extensión 1.5.0 (ANI + tablero; sin lectura de pausa) se publica como disponible
// pero NO es obligatoria en esta entrega: la requerida sigue en 1.4.1 para no mostrar el
// aviso «desactualizada» a las PCs con 1.4.1. Una 1.5.0 instalada cuenta como al día.

export const PASOS_ACTUALIZAR_BRIDGE = [
  'Descomprima el ZIP en una carpeta fija (por ejemplo C:\\MTPS\\MTPS-Chrome-Bridge), reemplazando la anterior.',
  'Abra chrome://extensions (en Edge, edge://extensions).',
  'Active el modo de desarrollador.',
  'Si reemplazó la misma carpeta, pulse «Volver a cargar». Si no, quite la extensión vieja y pulse «Cargar descomprimida».',
  'Compruebe que la tarjeta muestre la versión requerida.',
  'Recargue SIAC y la pestaña de agente.php.',
] as const

export function urlDescargaBridge(version = VERSION_BRIDGE_REQUERIDA): string {
  return `/extensiones/MTPS-Chrome-Bridge.zip?v=${encodeURIComponent(version)}`
}

/** Compara versiones numéricas (1.10.0 es mayor que 1.4.1). */
export function compararVersiones(instalada: string, requerida: string): -1 | 0 | 1 {
  const a = partesVersion(instalada)
  const b = partesVersion(requerida)
  const n = Math.max(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const da = a[i] ?? 0
    const db = b[i] ?? 0
    if (da < db) return -1
    if (da > db) return 1
  }
  return 0
}

function partesVersion(raw: string): number[] {
  return String(raw || '')
    .trim()
    .split('.')
    .filter((p) => p.length > 0)
    .map((p) => {
      const m = /^(\d+)/.exec(p)
      return m ? Number(m[1]) : 0
    })
}

export type EstadoAvisoExtension = 'esperando' | 'ok' | 'ausente' | 'desactualizada'

export function estadoAvisoExtension(input: {
  probed: boolean
  extensionDetectada: boolean
  versionInstalada?: string | null
  requerida?: string
}): { estado: EstadoAvisoExtension; instalada: string; requerida: string } {
  const requerida = input.requerida || VERSION_BRIDGE_REQUERIDA
  const instalada = String(input.versionInstalada || '').trim()
  if (!input.probed) return { estado: 'esperando', instalada, requerida }
  if (!input.extensionDetectada) return { estado: 'ausente', instalada, requerida }
  if (!instalada || compararVersiones(instalada, requerida) < 0) {
    return { estado: 'desactualizada', instalada, requerida }
  }
  return { estado: 'ok', instalada, requerida }
}

/** Ocultar vale solo en esta vista. Al recargar el estado vuelve a false. */
export function debeMostrarAvisoExtension(
  estado: EstadoAvisoExtension,
  ocultoEnEstaVista: boolean
): boolean {
  if (ocultoEnEstaVista) return false
  return estado === 'ausente' || estado === 'desactualizada'
}

export function textoAvisoExtension(input: {
  estado: EstadoAvisoExtension
  instalada: string
  requerida: string
}): string | null {
  if (input.estado === 'ausente') return 'No se detecta la extensión MTPS-Chrome-Bridge'
  if (input.estado === 'desactualizada') {
    const x = input.instalada || 'sin versión'
    return `Tu extensión está desactualizada (${x}). Instalá la ${input.requerida}`
  }
  return null
}
