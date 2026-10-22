/**
 * Aviso legal de reCAPTCHA Enterprise (App Check, `src/core/firebase.ts`).
 * El sello/badge de Google queda oculto por defecto en el modo «invisible»
 * usado por `ReCaptchaEnterpriseProvider`; Google exige este texto visible
 * cuando el badge no se muestra. Ver diagnóstico: docs/recaptcha-badge.md.
 */
export function RecaptchaNotice() {
  return (
    <p className="text-[10px] leading-snug text-mtps-ink/60">
      Este sitio está protegido por reCAPTCHA y se aplican la{' '}
      <a
        href="https://policies.google.com/privacy"
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:text-mtps-ink"
      >
        Política de privacidad
      </a>{' '}
      y los{' '}
      <a
        href="https://policies.google.com/terms"
        target="_blank"
        rel="noopener noreferrer"
        className="underline hover:text-mtps-ink"
      >
        Términos del servicio
      </a>{' '}
      de Google.
    </p>
  )
}
