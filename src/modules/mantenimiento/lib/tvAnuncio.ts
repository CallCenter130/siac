import type { Cola, SiacDevice } from '@/types/siac'

export function sameZona(
  a: { edificio?: string; nivel?: string },
  b: { edificio?: string; nivel?: string }
): boolean {
  const ae = (a.edificio || '').trim()
  const an = (a.nivel || '').trim()
  const be = (b.edificio || '').trim()
  const bn = (b.nivel || '').trim()
  if (!ae || !an || !be || !bn) return false
  return ae === be && an === bn
}

export function zonaLabelOf(edificio?: string, nivel?: string, fallback?: string): string {
  if (fallback?.trim()) return fallback.trim()
  const e = (edificio || '').trim()
  const n = (nivel || '').trim()
  if (e && n) return `Edificio ${e} · Nivel ${n}`
  if (e) return `Edificio ${e}`
  if (n) return `Nivel ${n}`
  return ''
}

/** TVs activas en la misma sede + edificio + nivel. */
export function tvsEnZona(
  devices: SiacDevice[],
  sedeId: string,
  edificio?: string,
  nivel?: string
): SiacDevice[] {
  return devices.filter(
    (d) =>
      d.tipo === 'TV' &&
      d.activo !== false &&
      d.sedeId === sedeId &&
      sameZona(d, { edificio, nivel })
  )
}

/** TVs activas de la sede (cualquier zona), p. ej. respaldo. */
export function tvsEnSede(devices: SiacDevice[], sedeId: string): SiacDevice[] {
  return devices.filter((d) => d.tipo === 'TV' && d.activo !== false && d.sedeId === sedeId)
}

/**
 * Dónde anunciar turnos de una cola:
 * 1) TVs en la misma zona (edificio+nivel) que la cola
 * 2) TV explícita `tvAnuncioDeviceId` (respaldo elegido en Mant. Colas)
 * 3) Legacy: TVs que aún tengan esa cola en colaId/colaIds (migración)
 */
export function resolveTvsAnuncio(cola: Cola, devices: SiacDevice[]): SiacDevice[] {
  const enZona = tvsEnZona(devices, cola.sedeId, cola.edificio, cola.nivel)
  if (enZona.length) return enZona

  if (cola.tvAnuncioDeviceId) {
    const explicit = devices.find(
      (d) => d.deviceId === cola.tvAnuncioDeviceId && d.tipo === 'TV' && d.activo !== false
    )
    if (explicit) return [explicit]
  }

  // Legacy: dispositivos antiguos con cola ancla
  return devices.filter((d) => {
    if (d.tipo !== 'TV' || d.activo === false || d.sedeId !== cola.sedeId) return false
    const ids = d.colaIds?.length ? d.colaIds : d.colaId ? [d.colaId] : []
    return ids.includes(cola.colaId)
  })
}

export function describeAnuncioTv(cola: Cola, devices: SiacDevice[]): string {
  const tvs = resolveTvsAnuncio(cola, devices)
  if (!tvs.length) {
    return 'Sin TV de anuncio — registra una en la zona o vincula una TV de respaldo'
  }
  const enZona = cola.edificio && cola.nivel && sameZona(cola, tvs[0])
  const names = tvs.map((t) => t.etiqueta || t.deviceCode).join(', ')
  return enZona
    ? `Anuncia en el lugar: ${names}`
    : `Anuncia en TV vinculada (sin TV de zona): ${names}`
}
