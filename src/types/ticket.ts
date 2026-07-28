/**
 * Plantilla de ticket térmico (F0.8) — solo layout/contenido editable en CMS.
 * La impresión ESC/POS real (hardware) es Fase 0.6/F06 — ver docs/14 §8 §10.
 *
 * Nota de diseño: una impresora térmica ESC/POS de rollo continuo (58/80mm) solo imprime en
 * un sentido (vertical, de arriba hacia abajo del rollo) y el **largo real del ticket lo define
 * el contenido** — no existe "orientación horizontal" ni un largo fijo independiente del
 * contenido en este tipo de hardware (a diferencia de una hoja A4). Los controles reales que sí
 * existen en ESC/POS y se modelan aquí: justificación por línea (`ESC a n`), negrita
 * (`ESC E n`), tamaño de fuente/doble ancho-alto (`GS !  n`) y margen izquierdo (`GS L`).
 * @see docs/13-plan-de-trabajo.md (F0.8)
 */

export type TicketAnchoMm = 58 | 80

export type TicketAlineacion = 'izquierda' | 'centro' | 'derecha'

/** Tamaño de fuente — equivalente a Fuente B (pequeña), Fuente A (normal) o doble ancho/alto ESC/POS. */
export type TicketTamano = 'pequena' | 'normal' | 'doble'

export interface TicketCampoConfig {
  visible: boolean
  alineacion: TicketAlineacion
  tamano: TicketTamano
  negrita: boolean
}

export type TicketCampoKey = 'logo' | 'sede' | 'cola' | 'codigoTurno' | 'nombreCiudadano' | 'fechaHora'

export type TicketCampos = Record<TicketCampoKey, TicketCampoConfig>

export interface TicketQrConfig {
  habilitado: boolean
  /** Plantilla de URL/contenido; admite el placeholder `{codigo}` (código de turno). */
  plantilla: string
  /**
   * 'columnas': QR a un lado y código de turno grande al otro (ahorra largo de rollo).
   * 'columnas-logo': QR a un lado y el logo institucional (imagotipo) al otro.
   * 'apilado': código arriba, QR abajo (más alto, más legible a distancia).
   */
  layout: 'columnas' | 'columnas-logo' | 'apilado'
  /** Invierte los colores del logo institucional (solo aplica con layout 'columnas-logo') — variante clara/oscura sin subir otro archivo. */
  logoInvertido?: boolean
}

export interface TicketPieFormato {
  alineacion: TicketAlineacion
  tamano: TicketTamano
  negrita: boolean
}

export interface TicketTemplateDoc {
  anchoMm: TicketAnchoMm
  /** Ancho en caracteres de la fuente ESC/POS (Fuente A ≈ 48 @ 80mm, 32 @ 58mm). */
  anchoCaracteres: number
  /** Columnas en blanco reservadas a cada lado (margen impreso), dentro de `anchoCaracteres`. */
  margenLateralCh: number
  /** Espaciado entre secciones — controla qué tan largo sale el ticket impreso. */
  densidad: 'compacta' | 'normal'
  campos: TicketCampos
  /** Líneas de pie institucional/legal (canales de denuncia, avisos, etc.), en orden. */
  pie: string[]
  pieFormato: TicketPieFormato
  qr: TicketQrConfig
  version: number
  updatedAt?: string
  updatedBy?: string
}
