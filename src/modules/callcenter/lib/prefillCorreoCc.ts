/**
 * Prefill desde buzones Gmail (iframe CRM → postMessage MTPS_CC_ATTEND_EMAIL).
 */
export type PrefillCorreoCc = {
  emailThreadId?: string
  emailRemitente?: string
  nombreRemitente?: string
  asunto?: string
  cuerpo?: string
  buzon?: string
  buzonBadge?: string
  /** YYYY-MM-DD */
  fechaRecibido?: string
  /** HH:mm */
  horaRecibido?: string
}
