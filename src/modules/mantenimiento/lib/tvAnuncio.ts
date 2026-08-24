import type { AlcanceTv, Cola, Sede, SiacDevice } from '@/types/siac'

export function claveZona(edificio?: string, nivel?: string): string {
  const e = (edificio || '').trim()
  const n = (nivel || '').trim()
  return e || n ? `${e}|${n}` : ''
}

/** TV de recepción (lobby): anuncia todas las colas de la sede. */
export function esTvRecepcion(device: SiacDevice | null | undefined): boolean {
  if (!device || device.tipo !== 'TV') return false
  if (device.alcanceTv === 'RECEPCION') return true
  if (device.alcanceTv === 'ZONA') return false
  // Legacy sin campo: sin zona física = recepción de facto.
  return !(device.edificio || '').trim() || !(device.nivel || '').trim()
}

export function alcanceTvEfectivo(device: SiacDevice | null | undefined): AlcanceTv {
  return esTvRecepcion(device) ? 'RECEPCION' : 'ZONA'
}

/** Sede campus (Central) o con colas que ya usan edificio/nivel → zona obligatoria en nuevas colas. */
export function sedeUsaZonas(
  sede: Pick<Sede, 'tipo'> | undefined,
  colasEnSede: Pick<Cola, 'edificio' | 'nivel'>[]
): boolean {
  if (sede?.tipo === 'CENTRAL') return true
  return colasEnSede.some((c) => Boolean((c.edificio || '').trim() || (c.nivel || '').trim()))
}

/**
 * ¿Alguna TV anunciará esta cola? Incluye TVs de recepción (oyen todas las colas de la sede).
 */
export function colaTieneTvAnuncio(cola: Cola, devices: SiacDevice[]): boolean {
  const enSede = devices.filter(
    (d) => d.tipo === 'TV' && d.activo !== false && d.sedeId === cola.sedeId
  )
  if (resolveTvsAnuncio(cola, enSede).length > 0) return true
  return enSede.some((d) => esTvRecepcion(d))
}

export function zonaPredominante(colas: Cola[]): { edificio: string; nivel: string } {
  const counts = new Map<string, { edificio: string; nivel: string; n: number }>()
  for (const c of colas) {
    if (c.activo === false) continue
    const edificio = (c.edificio || '').trim()
    const nivel = (c.nivel || '').trim()
    if (!edificio && !nivel) continue
    const k = claveZona(edificio, nivel)
    const cur = counts.get(k) || { edificio, nivel, n: 0 }
    cur.n += 1
    counts.set(k, cur)
  }
  let best: { edificio: string; nivel: string; n: number } | null = null
  for (const v of counts.values()) {
    if (!best || v.n > best.n) best = v
  }
  return best ? { edificio: best.edificio, nivel: best.nivel } : { edificio: '', nivel: '' }
}

export function deviceRefEquals(device: SiacDevice, ref: string | undefined): boolean {
  const r = (ref || '').trim()
  if (!r) return false
  return r === device.deviceId || r === device.deviceCode
}

/**
 * Colas que esta TV debe escuchar.
 * - Recepción: todas las colas activas de la sede (lobby / usuarios desorientados).
 * - Zona: misma zona, `tvAnuncioDeviceId`, o ancla legacy.
 */
export function colaIdsParaTv(
  colas: Cola[],
  device: SiacDevice | null,
  zonaClave: string | null,
  opts?: { recepcion?: boolean }
): string[] {
  const recepcion = opts?.recepcion === true || esTvRecepcion(device)
  if (recepcion) {
    return colas.filter((c) => c.activo !== false).map((c) => c.colaId)
  }

  const ids = new Set<string>()
  const claves = new Set<string>()
  if (zonaClave !== null) claves.add(zonaClave)
  if (device && (device.edificio || device.nivel)) {
    claves.add(claveZona(device.edificio, device.nivel))
  }

  for (const cola of colas) {
    if (cola.activo === false) continue
    if (claves.has(claveZona(cola.edificio, cola.nivel))) ids.add(cola.colaId)
    if (device && deviceRefEquals(device, cola.tvAnuncioDeviceId)) ids.add(cola.colaId)
    if (device) {
      const legacy = device.colaIds?.length ? device.colaIds : device.colaId ? [device.colaId] : []
      if (legacy.includes(cola.colaId)) ids.add(cola.colaId)
    }
  }
  return [...ids]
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

/** Destino legible para locución / placa (edificio · nivel). */
export function destinoLocucion(cola: Pick<Cola, 'zonaLabel' | 'edificio' | 'nivel'> | undefined): string {
  if (!cola) return ''
  return zonaLabelOf(cola.edificio, cola.nivel, cola.zonaLabel)
}

type DestinoLlamadoLike = {
  zonaLabel?: string
  edificio?: string
  nivel?: string
}

/** Destino para locución: snapshot del llamado → cola catálogo → nombre cola. */
export function destinoLlamado(
  llamado: DestinoLlamadoLike,
  cola?: Pick<Cola, 'zonaLabel' | 'edificio' | 'nivel' | 'nombre'> | null
): string {
  const desdeLlamado = zonaLabelOf(llamado.edificio, llamado.nivel, llamado.zonaLabel)
  if (desdeLlamado) return desdeLlamado
  const desdeCola = destinoLocucion(cola ?? undefined)
  if (desdeCola) return desdeCola
  return cola?.nombre?.trim() || ''
}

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
      (d) =>
        d.tipo === 'TV' &&
        d.activo !== false &&
        deviceRefEquals(d, cola.tvAnuncioDeviceId)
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
