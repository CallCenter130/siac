/**
 * Categorías del PDF «CALL CENTER INFORME MENSUAL» — etiquetas exactas.
 * Conmutador es la excepción (usa tipoLlamada: NO CONTESTA, etc.).
 * El resto se normaliza al rótulo del PDF vía palabras clave (fold sin acentos).
 */

var INFORME_CC_PDF_GESTION = ['Llamadas atendidas', 'Correos atendidos'];

var INFORME_CC_PDF_ASESORIA = [
  'Asesoría Ley Amor Convertido en Alimento y Crecer Juntos',
  'Asesoría a sindicatos',
  'Asesoría para uso de Centros de Recreación',
  'Asesoría por accidentes laborales',
  'Asesoría por adeudo de salarios',
  'Asesoría por cambio de horario',
  'Asesoría por citatorio de audiencia conciliatoria',
  'Asesoría por despido con justa causa',
  'Asesoría por despido injustificado',
  'Asesoría por incapacidad',
  'Asesoría por licencias',
  'Asesoría por renuncia (Art. 54)',
  'Asesoría por renuncia voluntaria',
  'Asesoría por vacaciones',
  'Asesoría sobre Reglamento Interno de Trabajo',
  'Asesoría sobre cotrato Individual de Trabajo',
  'Asesoría sobre cálculo de indemnización',
  'Asesoría sobre descuentos Ilegales',
  'Asesoría sobre horas extras',
  'Asesorías por cotización AFP',
  'Otras asesorías',
];

var INFORME_CC_PDF_SECTOR = ['AGRICULTURA', 'COMERCIO', 'INDUSTRIA', 'SERVICIO'];

var INFORME_CC_PDF_CLASIFICACION = [
  'EMPRENDEDURISMO',
  'GRAN EMPESA',
  'MEDIANA EMPRESA',
  'MICRO EMPRESA',
  'PEQUEÑA EMPRESA',
];

var INFORME_CC_PDF_INSPECCION = [
  'Accidete de Trabajo',
  'Comités SSO',
  'Propinas',
  'Cotización AFP',
  'Afiliación ISSS',
  'Adeudo de salarios',
  'Acosos sexual',
  'Otras causas',
];

var INFORME_CC_PDF_QUEJAS = 'BUZON DE QUEJAS';

function _informeCcPdfFold_(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {string} raw
 * @returns {string} etiqueta PDF Gestión o ''
 */
function _informeCcPdfMapGestion_(raw) {
  var f = _informeCcPdfFold_(raw);
  if (f.indexOf('LLAMADA') >= 0 || f.indexOf('CORREO DE VOZ') >= 0 || f.indexOf('TELEFON') >= 0) {
    return 'Llamadas atendidas';
  }
  if (
    f.indexOf('CORREO') >= 0 ||
    f === 'EMAIL' ||
    f.indexOf('BUZON') >= 0 ||
    f.indexOf('REDES') >= 0
  ) {
    return 'Correos atendidos';
  }
  return '';
}

/**
 * Motivo SIAC → fila exacta del PDF Asesorías.
 * @param {string} raw
 * @returns {string}
 */
function _informeCcPdfMapAsesoria_(raw) {
  var f = _informeCcPdfFold_(raw);
  if (!f) return 'Otras asesorías';

  // Orden: más específico primero
  var rules = [
    [/LEY AMOR|CRECER JUNTOS|CONVERTIDO EN ALIMENTO/, 'Asesoría Ley Amor Convertido en Alimento y Crecer Juntos'],
    [/SINDICATO/, 'Asesoría a sindicatos'],
    [/CENTRO.?S? DE RECRE|RECREACION/, 'Asesoría para uso de Centros de Recreación'],
    [/ACCIDENTE.?S? LABORAL/, 'Asesoría por accidentes laborales'],
    [/ADEUDO.*SALARIO|SALARIO.*ADEUDO|SUELDO.*ADEUDO|ADEUDO DE SALARIO/, 'Asesoría por adeudo de salarios'],
    [/CAMBIO DE HORARIO|HORARIO DE TRABAJO/, 'Asesoría por cambio de horario'],
    [/CITATORIO|AUDIENCIA CONCILIATOR/, 'Asesoría por citatorio de audiencia conciliatoria'],
    [/DESPIDO.*JUSTA CAUSA|JUSTA CAUSA/, 'Asesoría por despido con justa causa'],
    [/DESPIDO.*INJUSTIFIC|INJUSTIFICAD/, 'Asesoría por despido injustificado'],
    [/INCAPACIDAD/, 'Asesoría por incapacidad'],
    [/LICENCIA/, 'Asesoría por licencias'],
    [/RENUNCIA.*54|ART\.?\s*54|ARTICULO\s*54/, 'Asesoría por renuncia (Art. 54)'],
    [/RENUNCIA VOLUNTARIA|RENUNCIA VOLUNT/, 'Asesoría por renuncia voluntaria'],
    [/VACACION/, 'Asesoría por vacaciones'],
    [/REGLAMENTO INTERNO/, 'Asesoría sobre Reglamento Interno de Trabajo'],
    [/CONTRATO INDIVIDUAL|COTRATO INDIVIDUAL/, 'Asesoría sobre cotrato Individual de Trabajo'],
    [/INDEMNIZACION|CALCULO DE PRESTACION.*DESPIDO/, 'Asesoría sobre cálculo de indemnización'],
    [/DESCUENTO.?S? ILEGAL/, 'Asesoría sobre descuentos Ilegales'],
    [/HORA.?S? EXTRA/, 'Asesoría sobre horas extras'],
    [/COTIZACION AFP|CUOTA.?S? AFP|\bAFP\b/, 'Asesorías por cotización AFP'],
  ];

  for (var i = 0; i < rules.length; i++) {
    if (rules[i][0].test(f)) return rules[i][1];
  }

  // Match exacto / contiene etiqueta PDF ya canónica
  for (var j = 0; j < INFORME_CC_PDF_ASESORIA.length; j++) {
    var lab = INFORME_CC_PDF_ASESORIA[j];
    if (lab === 'Otras asesorías') continue;
    if (_informeCcPdfFold_(lab) === f) return lab;
    if (f.indexOf(_informeCcPdfFold_(lab)) >= 0) return lab;
  }

  return 'Otras asesorías';
}

/**
 * Catálogo SIAC → las 4 del PDF (por similitud económica).
 * CONSTRUCCION→INDUSTRIA; TRANSPORTE/FINANCIERO/EDUCACION/SALUD/OTRO→SERVICIO.
 * @param {string} raw
 * @returns {string} '' si vacío
 */
function _informeCcPdfMapSector_(raw) {
  var f = _informeCcPdfFold_(raw);
  if (!f) return '';
  if (/AGRICULTURA|AGROPECUARI|AGRO\b|GANADER|PESCA|SILVICULT/.test(f)) {
    return 'AGRICULTURA';
  }
  if (/COMERCIO|COMERCIAL|VENTA|MAYORISTA|MINORISTA|RETAIL/.test(f)) {
    return 'COMERCIO';
  }
  if (
    /INDUSTRIA|MANUFACTUR|FABRIC|CONSTRUCC|MINER|EXTRACTIV|ENERGIA|ELECTRIC/.test(f)
  ) {
    return 'INDUSTRIA';
  }
  if (
    /SERVICIO|TRANSPORTE|FINANCIER|BANCAR|SEGURO|EDUCACION|SALUD|HOTELER|TURISM|COMUNICACION|TELECOM|OTRO/.test(
      f
    )
  ) {
    return 'SERVICIO';
  }
  // Cualquier otro sector con texto → SERVICIO (más cercano al PDF)
  return 'SERVICIO';
}

/**
 * @param {string} raw
 * @returns {string} '' si no mapea
 */
function _informeCcPdfMapClasificacion_(raw) {
  var f = _informeCcPdfFold_(raw);
  if (!f) return '';
  if (/EMPRENDED/.test(f)) return 'EMPRENDEDURISMO';
  if (/GRAN EMPR|GRAN EMPESA|250/.test(f)) return 'GRAN EMPESA';
  if (/MEDIANA/.test(f)) return 'MEDIANA EMPRESA';
  if (/MICRO/.test(f)) return 'MICRO EMPRESA';
  if (/PEQUEN/.test(f)) return 'PEQUEÑA EMPRESA';
  return '';
}

/**
 * Causas de inspección → etiqueta exacta del PDF (incl. typos del PDF).
 * @param {string} raw
 * @returns {string}
 */
function _informeCcPdfMapInspeccion_(raw) {
  var f = _informeCcPdfFold_(raw);
  if (!f) return 'Otras causas';

  var rules = [
    [/ACCIDENT/, 'Accidete de Trabajo'],
    [/COMITE.?S?\s*SSO|COMITES SSO|\bSSO\b.*COMITE|COMITE.*SEGURIDAD/, 'Comités SSO'],
    [/PROPINA/, 'Propinas'],
    [/COTIZACION AFP|\bAFP\b/, 'Cotización AFP'],
    [/AFILIACION ISSS|\bISSS\b/, 'Afiliación ISSS'],
    [/ADEUDO.*SALARIO|SALARIO.*ADEUDO/, 'Adeudo de salarios'],
    [/ACOSO.?S?\s*SEXUAL|ACOSOS SEXUAL/, 'Acosos sexual'],
  ];
  for (var i = 0; i < rules.length; i++) {
    if (rules[i][0].test(f)) return rules[i][1];
  }
  for (var j = 0; j < INFORME_CC_PDF_INSPECCION.length; j++) {
    var lab = INFORME_CC_PDF_INSPECCION[j];
    if (lab === 'Otras causas') continue;
    if (_informeCcPdfFold_(lab) === f) return lab;
  }
  return 'Otras causas';
}

function _informeCcPdfMapQuejas_(raw) {
  return INFORME_CC_PDF_QUEJAS;
}
