/**
 * Caché corta por pestaña del navegador: memoria + sessionStorage (opcional).
 * Evita lecturas repetidas de Firestore y llamadas al Web App al cambiar de pestaña,
 * de pantalla o al recargar. sessionStorage se borra al cerrar la pestaña.
 */

export type AlmacenSimple = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type Entrada<T> = { v: T; exp: number }

function almacenNavegador(): AlmacenSimple | null {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null
  } catch {
    return null
  }
}

export class CacheSesion<T> {
  private readonly mem = new Map<string, Entrada<T>>()
  private readonly prefijo: string
  private readonly ttlMs: number
  private readonly persistir: boolean
  private readonly almacen: () => AlmacenSimple | null
  private readonly ahora: () => number

  constructor(opts: {
    prefijo: string
    ttlMs: number
    /** Si true, también guarda en sessionStorage (sobrevive a recargar). */
    persistir?: boolean
    almacen?: () => AlmacenSimple | null
    ahora?: () => number
  }) {
    this.prefijo = opts.prefijo
    this.ttlMs = opts.ttlMs
    this.persistir = opts.persistir === true
    this.almacen = opts.almacen || almacenNavegador
    this.ahora = opts.ahora || (() => Date.now())
  }

  private clave(k: string) {
    return `${this.prefijo}${k}`
  }

  get(k: string): T | undefined {
    const t = this.ahora()
    const m = this.mem.get(k)
    if (m) {
      if (m.exp > t) return m.v
      this.mem.delete(k)
    }
    if (!this.persistir) return undefined
    const st = this.almacen()
    if (!st) return undefined
    try {
      const raw = st.getItem(this.clave(k))
      if (!raw) return undefined
      const e = JSON.parse(raw) as Entrada<T>
      if (!e || typeof e.exp !== 'number' || e.exp <= t) {
        st.removeItem(this.clave(k))
        return undefined
      }
      this.mem.set(k, e)
      return e.v
    } catch {
      return undefined
    }
  }

  set(k: string, v: T): void {
    const e: Entrada<T> = { v, exp: this.ahora() + this.ttlMs }
    this.mem.set(k, e)
    if (!this.persistir) return
    const st = this.almacen()
    if (!st) return
    try {
      st.setItem(this.clave(k), JSON.stringify(e))
    } catch {
      // Cuota de sessionStorage llena: queda solo en memoria.
    }
  }

  delete(k: string): void {
    this.mem.delete(k)
    if (!this.persistir) return
    try {
      this.almacen()?.removeItem(this.clave(k))
    } catch {
      // sin almacenamiento
    }
  }
}
