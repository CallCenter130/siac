import containerQueries from '@tailwindcss/container-queries'

/** @type {import('tailwindcss').Config} */
/**
 * Tokens según Manual de marca GOES — Ministerios y dependencias (2019–2024).
 * PANTONE 2748 C / 432 C / 7604 C.
 *
 * Colores/tipografía viven en variables CSS (ver src/index.css :root) para que
 * el CMS de Identidad (Mantenimiento → Identidad) pueda sobrescribirlas en vivo
 * sin rebuild — ver src/core/cms/theme.ts (applyIdentityTheme).
 * El formato `rgb(var(--x) / <alpha-value>)` conserva soporte de opacidad
 * (`bg-mtps-navy/95`, `text-mtps-ink/70`, etc.) ya usado en el código.
 */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        mtps: {
          /** PANTONE 2748 C — azul institucional (header, CTAs, negativo). Editable: Identidad → primario */
          navy: 'rgb(var(--mtps-navy) / <alpha-value>)',
          /** Variante hover / nav secundaria. Editable: Identidad → secundario */
          'navy-mid': 'rgb(var(--mtps-navy-mid) / <alpha-value>)',
          /** PANTONE 432 C — texto e ink (neutro, no editable desde Identidad) */
          ink: 'rgb(var(--mtps-ink) / <alpha-value>)',
          /** Gris ~10% — fondos claros autorizados con emblema positivo (neutro) */
          mist: 'rgb(var(--mtps-mist) / <alpha-value>)',
          /** Emblema / líneas (neutro) */
          line: 'rgb(var(--mtps-line) / <alpha-value>)',
          /** PANTONE 7604 C — acento cálido. Editable: Identidad → apoyo */
          accent: 'rgb(var(--mtps-accent) / <alpha-value>)',
          /** Blanco puro — fondos de emblema positivo (neutro) */
          paper: 'rgb(var(--mtps-paper) / <alpha-value>)',
          /** Paleta funcional — editable desde Identidad → colores */
          success: 'rgb(var(--mtps-success) / <alpha-value>)',
          warning: 'rgb(var(--mtps-warning) / <alpha-value>)',
          danger: 'rgb(var(--mtps-danger) / <alpha-value>)',
          info: 'rgb(var(--mtps-info) / <alpha-value>)',
          priority: 'rgb(var(--mtps-priority) / <alpha-value>)',
        },
      },
      fontFamily: {
        /** Museo Sans (manual) → Source Sans 3 en web. Editable: Identidad → tipografía secundaria */
        sans: ['var(--mtps-font-secundaria)', 'Segoe UI', 'system-ui', 'sans-serif'],
        /** Bembo Std (manual) → Libre Baskerville en web. Editable: Identidad → tipografía principal */
        display: ['var(--mtps-font-principal)', 'Georgia', 'serif'],
      },
      maxWidth: {
        shell: '72rem',
      },
    },
  },
  plugins: [containerQueries],
}
