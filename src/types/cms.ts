/**
 * CMS — Identidad institucional + UI Copy (F0.6 / F0.7 / F0.9)
 * @see docs/08-modulo-identidad-institucional.md
 */

export interface IdentityColorToken {
  hex: string
  rgb?: string
  cmyk?: string
  pantone?: string | null
}

export interface IdentityColors {
  primario: IdentityColorToken
  secundario: IdentityColorToken
  apoyo: IdentityColorToken
  confirmacion: IdentityColorToken
  advertencia: IdentityColorToken
  error: IdentityColorToken
  informacion: IdentityColorToken
  prioridad: IdentityColorToken
}

export interface IdentityFontFamily {
  family: string
  fallbacks?: string[]
  /** URL de hoja de estilos (ej. Google Fonts) para cargar la tipografía en runtime. */
  googleFontsUrl?: string
}

export interface IdentityTypographyStyle {
  size: string
  weight: number
}

export interface IdentityTypographyScale {
  h1: IdentityTypographyStyle
  h2: IdentityTypographyStyle
  h3: IdentityTypographyStyle
  h4: IdentityTypographyStyle
  body: IdentityTypographyStyle
  auxiliar: IdentityTypographyStyle
}

export interface IdentityTipografia {
  principal: IdentityFontFamily
  secundaria: IdentityFontFamily
  escala: IdentityTypographyScale
}

export interface IdentityLogoAsset {
  url: string
  minHeightPx?: number
  /** Márgenes propios del logo (px) — espacio de respeto alrededor de la imagen al mostrarla (header, kiosco, TV, login, tickets). */
  margenTopPx?: number
  margenBottomPx?: number
  margenLeftPx?: number
  margenRightPx?: number
  /** Muestra una placa de color detrás del logo (útil sobre fondos oscuros/de color). Si es false, solo se ve el logo (transparente). */
  fondoVisible?: boolean
  /** Color (hex) de la placa cuando `fondoVisible` es true. */
  fondoColor?: string
  /** Invierte los colores de la imagen (filtro CSS) — variante clara/oscura sin subir otro archivo. */
  invertir?: boolean
}

export interface IdentityLogos {
  isotipo: IdentityLogoAsset
  imagotipoHorizontal: IdentityLogoAsset
  imagotipoVertical: IdentityLogoAsset
  monoClaro: IdentityLogoAsset
  monoOscuro: IdentityLogoAsset
  gris: IdentityLogoAsset
}

export interface IdentityLocucion {
  /** `SpeechSynthesisVoice.voiceURI` — vacío = mejor voz es-SV/es disponible. */
  vozUri?: string
  /** Velocidad de la voz (0.7…1.3). Default 0.95. */
  velocidad?: number
  /** Preset del ding antes de hablar: clasico | grave | agudo | triple | campana. */
  dingId?: string

  // ── Calibración del atenuado automático del video (ducking) ──
  /**
   * Bajada: fracción del volumen que conserva el video mientras habla la locución (0…1).
   * 0 = mudo, 1 = sin atenuar. Default 0.05.
   */
  atenuacionVideo?: number
  /** Subida: margen antes de devolverle el volumen al video, en ms (0…5000). Default 700. */
  liberarVideoMs?: number
  /**
   * Refuerzo de la voz sobre el deslizador de audio de la TV (1…3).
   * `speechSynthesis` topa en 1, así que este factor solo adelanta el techo. Default 1.55.
   */
  boostVoz?: number
  /** Nivel del ding respecto al deslizador (0…1). Bajo para que no tape la voz. Default 0.35. */
  gananciaDing?: number
}

export interface IdentityMedios {
  /**
   * Espejo del primer ID de `tvYoutubeIds` (compatibilidad / lectura rápida).
   * La fuente de verdad de la cola de videos es `tvYoutubeIds`.
   */
  tvYoutubeId?: string
  /**
   * Lista local completa de videoIds YouTube (1 = único video; N = secuencia en loop).
   * Se reproduce vía parámetro `playlist=` (sin lista PL ni franja de miniaturas).
   */
  tvYoutubeIds?: string[]
  /**
   * @deprecated Preferir `tvYoutubeIds`. Se ignora en el player.
   * Lista PL de YouTube (mostraba la franja de miniaturas).
   */
  tvYoutubePlaylistId?: string
  tvYoutubePrivacy?: string
  /** Mensaje del riel inferior del player (doc 11). */
  tvMensajeRail?: string
  /** Locución de la TV (voz + ding). Editable en Identidad → Medios. */
  locucion?: IdentityLocucion
  /** Recorte del chrome de YouTube (px), patrón Academy / doc 11. */
  cropTopPx?: number
  cropBottomPx?: number
}

export interface IdentityProteccion {
  margenMinPct?: number
  restricciones?: string[]
}

export interface IdentityDoc {
  nombreOficial: string
  acronimo: string
  eslogan?: string
  /** Número de versión publicada (0 = sin publicar aún). */
  version: number
  /** true = hay cambios sin publicar (identity/draft más reciente que identity/current). */
  draft: boolean
  logos: IdentityLogos
  colores: IdentityColors
  tipografia: IdentityTipografia
  /** clave → URL (SVG/PNG), sin lista cerrada — anti-hardcode. */
  iconos: Record<string, string>
  medios: IdentityMedios
  proteccion: IdentityProteccion
  publishedAt?: string
  publishedBy?: string
}

/** Snapshot inmutable en identity/current/versions/{version}. */
export interface IdentityVersionDoc extends IdentityDoc {
  versionId: string
  createdAt: string
}

export interface UiCopyDoc {
  clave: string
  modulo: string
  valor: string
  descripcion?: string
  activo: boolean
  updatedAt?: string
  updatedBy?: string
}
