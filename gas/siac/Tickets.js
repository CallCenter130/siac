/**
 * Tickets de cambio. La misma expresión que src/core/tickets.ts.
 * // SIAC-2026-10-0001
 */

var TICKET_SIAC_REGEX_SRC_ = '^SIAC-\\d{4}-\\d{2}-\\d{4}$';
var TICKET_REF_REGEX_SRC_ = '^(SIAC|SICAP)-\\d{4}-\\d{2}-\\d{4}$';

function mesTicketValido_(ticket) {
  var m = String(ticket || '').match(/^[A-Z]+-(\d{4})-(\d{2})-(\d{4})$/);
  if (!m) return false;
  var mes = Number(m[2]);
  return mes >= 1 && mes <= 12;
}

/** Cambio nacido en SIAC. // SIAC-2026-10-0001 */
function ticketSiacValido_(ticket) {
  return new RegExp(TICKET_SIAC_REGEX_SRC_).test(String(ticket || '')) && mesTicketValido_(ticket);
}

/** Referencia cruzada SIAC o SICAP. // SIAC-2026-10-0001 */
function ticketRefValido_(ticket) {
  return new RegExp(TICKET_REF_REGEX_SRC_).test(String(ticket || '')) && mesTicketValido_(ticket);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TICKET_SIAC_REGEX_SRC_: TICKET_SIAC_REGEX_SRC_,
    TICKET_REF_REGEX_SRC_: TICKET_REF_REGEX_SRC_,
    ticketSiacValido_: ticketSiacValido_,
    ticketRefValido_: ticketRefValido_,
  };
}
