/**
 * Llamadas contestadas que siguen sin formulario (lógica pura, sin Firestore ni React).
 *
 * Antes el aviso del panel «Hoy» solo restaba: llamadas contestadas − formularios de llamada.
 * Aquí se empareja cada llamada del diario `ccLlamadasDia` con su formulario (gestión), para
 * poder decir CUÁL llamada falta y recuperar sus datos.
 *
 * Orden de emparejamiento (la primera regla que aplica gana):
 *  1. Vínculo explícito por id: la gestión guarda `llamadaDiaId` (id del diario) o la llamada
 *     guarda `gestionId`. Una gestión cubre a lo sumo UNA llamada.
 *  2. Vínculo explícito por `callId` de la planta (gestión.callId == llamada.callId).
 *  3. Respaldo (gestiones antiguas o sin id): por teléfono y hora (la gestión se registra
 *     después de iniciada la llamada) y, si aún sobran gestiones, por orden cronológico.
 *     Con esto el total de pendientes coincide con la resta de siempre
 *     (contestadas − formularios de llamada) cuando no hay vínculos explícitos.
 */
import { clasificarCanalGestionKpiCc } from './gestionesDiaCc'

export type LlamadaEmparejableCc = {
  id: string
  callId?: string
  telefono?: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  estadoLlamada: string
  gestionId?: string
  extension?: string
  origen?: string
}

export type GestionEmparejableCc = {
  id: string
  canal: string
  callId?: string
  telefono?: string
  llamadaDiaId?: string
  /** ISO */
  registradoEn?: string
}

export type ResultadoEmparejarCc<L extends LlamadaEmparejableCc> = {
  /** Contestadas del día sin formulario, de la más antigua a la más reciente. */
  sinFormulario: L[]
  /** Contestadas del día consideradas ya cubiertas por un formulario. */
  conFormulario: L[]
}

/** Datos de la llamada que se cargan en el formulario de captura. */
export type PrefillLlamadaCc = {
  /** Id del documento en `ccLlamadasDia` (vínculo explícito). */
  llamadaId: string
  callId: string
  telefono: string
  startedAt: string
  endedAt?: string
  duracionSeg?: number
  extension?: string
}

function ms(iso: string | undefined): number {
  const t = Date.parse(String(iso || ''))
  return Number.isFinite(t) ? t : 0
}

/** Últimos 8 dígitos (número local SV); '' si no hay al menos 8. */
export function claveTelefonoLlamadaCc(tel: string | undefined): string {
  const d = String(tel || '').replace(/\D+/g, '')
  return d.length >= 8 ? d.slice(-8) : ''
}

export function esLlamadaContestadaCerradaCc(l: {
  endedAt?: string
  estadoLlamada: string
}): boolean {
  return Boolean(l.endedAt) && l.estadoLlamada === 'CONTESTADA'
}

export function emparejarLlamadasConGestionesCc<L extends LlamadaEmparejableCc>(
  llamadas: L[],
  gestiones: GestionEmparejableCc[]
): ResultadoEmparejarCc<L> {
  const contestadas = llamadas
    .filter(esLlamadaContestadaCerradaCc)
    .sort((a, b) => ms(a.startedAt) - ms(b.startedAt) || a.id.localeCompare(b.id))
  const gestLlamada = gestiones
    .filter((g) => clasificarCanalGestionKpiCc(g.canal) === 'llamadas')
    .sort((a, b) => ms(a.registradoEn) - ms(b.registradoEn) || a.id.localeCompare(b.id))

  const gestionUsada = new Set<string>()
  const llamadaCubierta = new Set<string>()
  const cubrir = (l: L, gestionId: string) => {
    llamadaCubierta.add(l.id)
    if (gestionId) gestionUsada.add(gestionId)
  }

  // 1a) La gestión apunta a la llamada (llamadaDiaId).
  for (const g of gestLlamada) {
    if (!g.llamadaDiaId || gestionUsada.has(g.id)) continue
    const l = contestadas.find((x) => x.id === g.llamadaDiaId && !llamadaCubierta.has(x.id))
    if (l) cubrir(l, g.id)
  }

  // 1b) La llamada apunta a la gestión (gestionId). Una gestión cubre una sola llamada:
  // si varias llamadas apuntan a la misma gestión (cierre de «huérfanas» al guardar),
  // vale la que coincide por callId o teléfono y, si no, la más reciente.
  const porGestion = new Map<string, L[]>()
  for (const l of contestadas) {
    if (llamadaCubierta.has(l.id) || !l.gestionId) continue
    const arr = porGestion.get(l.gestionId) || []
    arr.push(l)
    porGestion.set(l.gestionId, arr)
  }
  for (const [gid, arr] of porGestion) {
    if (gestionUsada.has(gid)) continue
    const g = gestLlamada.find((x) => x.id === gid)
    const elegida =
      (g?.callId && arr.find((l) => l.callId && l.callId === g.callId)) ||
      (g && claveTelefonoLlamadaCc(g.telefono)
        ? arr.find((l) => claveTelefonoLlamadaCc(l.telefono) === claveTelefonoLlamadaCc(g.telefono))
        : undefined) ||
      arr[arr.length - 1]
    cubrir(elegida, gid)
  }

  // 2) Mismo callId de la planta.
  for (const g of gestLlamada) {
    if (!g.callId || gestionUsada.has(g.id)) continue
    const l = contestadas.find(
      (x) => x.callId && x.callId === g.callId && !llamadaCubierta.has(x.id)
    )
    if (l) cubrir(l, g.id)
  }

  // 3a) Respaldo: mismo teléfono y gestión registrada después de iniciar la llamada.
  const sueltas = () => gestLlamada.filter((g) => !gestionUsada.has(g.id))
  for (const g of sueltas()) {
    const clave = claveTelefonoLlamadaCc(g.telefono)
    if (!clave) continue
    const tg = ms(g.registradoEn)
    const candidatas = contestadas.filter(
      (l) =>
        !llamadaCubierta.has(l.id) &&
        claveTelefonoLlamadaCc(l.telefono) === clave &&
        ms(l.startedAt) <= tg
    )
    const l = candidatas[candidatas.length - 1]
    if (l) cubrir(l, g.id)
  }

  // 3b) Respaldo por conteo: cada gestión que sobra cubre la llamada pendiente más cercana
  // hacia atrás en el tiempo (o la más antigua si ninguna empezó antes).
  for (const g of sueltas()) {
    const tg = ms(g.registradoEn)
    const libres = contestadas.filter((l) => !llamadaCubierta.has(l.id))
    if (!libres.length) break
    const previas = libres.filter((l) => ms(l.startedAt) <= tg)
    cubrir(previas.length ? previas[previas.length - 1] : libres[0], g.id)
  }

  return {
    sinFormulario: contestadas.filter((l) => !llamadaCubierta.has(l.id)),
    conFormulario: contestadas.filter((l) => llamadaCubierta.has(l.id)),
  }
}

/**
 * Gestión de llamada del colaborador `agenteEmail` lista para emparejar; null si es de otro
 * colaborador u otro origen.
 */
export function gestionEmparejableDesdeDocCc(
  id: string,
  data: Record<string, unknown>,
  agenteEmail: string
): GestionEmparejableCc | null {
  const origen = String(data.origen || '')
  if (origen && origen !== 'CALLCENTER') return null
  if (String(data.agenteEmail || '').trim().toLowerCase() !== agenteEmail.trim().toLowerCase()) {
    return null
  }
  return {
    id,
    canal: String(data.canal || ''),
    callId: data.callId ? String(data.callId) : undefined,
    telefono: data.telefonoLlamada ? String(data.telefonoLlamada) : undefined,
    llamadaDiaId: data.llamadaDiaId ? String(data.llamadaDiaId) : undefined,
    registradoEn: data.registradoEn ? String(data.registradoEn) : undefined,
  }
}

export function prefillDesdeLlamadaCc(l: LlamadaEmparejableCc): PrefillLlamadaCc {
  return {
    llamadaId: l.id,
    callId: String(l.callId || '').trim(),
    telefono: String(l.telefono || '').trim(),
    startedAt: l.startedAt,
    endedAt: l.endedAt,
    duracionSeg: l.duracionSeg,
    extension: l.extension,
  }
}

const TZ_SV = 'America/El_Salvador'

/** «10/12/2026 09:41» en hora de El Salvador; «—» si la fecha no es válida. */
export function fmtFechaHoraLlamadaCc(iso: string | undefined): string {
  const t = Date.parse(String(iso || ''))
  if (!Number.isFinite(t)) return '—'
  const f = new Intl.DateTimeFormat('es-SV', {
    timeZone: TZ_SV,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(t))
  const p = (type: string) => f.find((x) => x.type === type)?.value || ''
  return `${p('day')}/${p('month')}/${p('year')} ${p('hour')}:${p('minute')}`
}

/** «3 min 05 s», «45 s» o «—» si no hay dato. */
export function fmtDuracionLlamadaCc(seg: number | undefined): string {
  if (typeof seg !== 'number' || !Number.isFinite(seg) || seg < 0) return '—'
  const total = Math.round(seg)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`
}
