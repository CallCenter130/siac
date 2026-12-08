/**
 * SIAC — Informe estadístico DA (cuadros 1–5) desde hoja DB_DatosCCSIAC.
 * Escribe hoja Informe_DA_YYYY-MM en el mismo spreadsheet de gestiones CC.
 * Complementa el Excel generado en Supervisión SIAC (misma lógica).
 */

var INFORME_DA_MES_NOMBRES = [
  '',
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** @returns {{n:number,seccion:string,etiqueta:string,esTotal?:boolean}[]} */
function _informeDaCatalogo_() {
  return [
    { n: 1, seccion: 'Cuadro 1. Call Center (General)', etiqueta: 'Total de gestiones atendidas por medio del Call Center' },
    { n: 2, seccion: 'Cuadro 1. Call Center (General)', etiqueta: 'Llamadas atendidas' },
    { n: 3, seccion: 'Cuadro 1. Call Center (General)', etiqueta: 'Correos atendidos' },
    { n: 4, seccion: 'Cuadro 1. Call Center (General)', etiqueta: 'Grabaciones recibidas' },
    { n: 5, seccion: 'Cuadro 1. Call Center (General)', etiqueta: 'Atención conmutador' },
    { n: 6, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría para uso de Centros de Recreación' },
    { n: 7, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por renuncia voluntaria' },
    { n: 8, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por renuncia (Art. 54)' },
    { n: 9, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por despido injustificado' },
    { n: 10, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por despido con justa causa' },
    { n: 11, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría sobre cotrato Individual de Trabajo' },
    { n: 12, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría sobre Reglamento Interno de Trabajo' },
    { n: 13, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría Ley Amor Convertido en Alimento y Crecer Juntos' },
    { n: 14, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por citatorio de audiencia conciliatoria' },
    { n: 15, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría a sindicatos' },
    { n: 16, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por cambio de horario' },
    { n: 17, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría para Comité SSO' },
    { n: 18, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por accidentes laborales' },
    { n: 19, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría sobre derechos laborales' },
    { n: 20, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría sobre cálculo de indemnización' },
    { n: 21, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por vacaciones' },
    { n: 22, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por adeudo de salarios' },
    { n: 23, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por incapacidad' },
    { n: 24, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría por licencias' },
    { n: 25, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría sobre horas extras' },
    { n: 26, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesoría sobre descuentos Ilegales' },
    { n: 27, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Asesorías por cotización AFP' },
    { n: 28, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Otras asesorías' },
    { n: 29, seccion: 'Cuadro 2. Asesorías', etiqueta: 'Total de asesorías atendidas por medio del Call Center', esTotal: true },
    { n: 30, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Agricultura' },
    { n: 31, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Industria' },
    { n: 32, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Comercio' },
    { n: 33, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Servicios' },
    { n: 34, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Total de solicitudes de inspección por sector económico', esTotal: true },
    { n: 35, seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño', etiqueta: 'Emprendedurismo' },
    { n: 36, seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño', etiqueta: 'Microempresa (Hasta 10 trabajadores)' },
    { n: 37, seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño', etiqueta: 'Pequeña empresa (Entre 11 y 50 trabajadores)' },
    { n: 38, seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño', etiqueta: 'Mediana empresa (Entre 51 y 100 trabajadores)' },
    { n: 39, seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño', etiqueta: 'Gran empresa (Más de 100 trabajadores)' },
    { n: 40, seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño', etiqueta: 'Total de solicitudes de inspección por tamañano de empresa', esTotal: true },
    { n: 41, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Accidete de Trabajo' },
    { n: 42, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Ley General de Prevensión de Riesgo' },
    { n: 43, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Seguridad e Higiene Ocupacional' },
    { n: 44, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Programa de Gestión de Prevención de Riesgos' },
    { n: 45, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Acreditación de Peritos evaluadores en Seguridad Ocupacional' },
    { n: 46, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Comités SSO' },
    { n: 47, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Protocolo de bioseguridad' },
    { n: 48, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Equipo de Protección personal' },
    { n: 49, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Acoso laboral' },
    { n: 50, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Acosos sexual' },
    { n: 51, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Adeudo de salarios' },
    { n: 52, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Aguinaldo' },
    { n: 53, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Cotización AFP' },
    { n: 54, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Afiliación ISSS' },
    { n: 55, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Propinas' },
    { n: 56, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Mujeres embarazadas' },
    { n: 57, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Lactancia' },
    { n: 58, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Subsidio por incapacidad' },
    { n: 59, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Trabajo infantil' },
    { n: 60, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Riesgos psicosocial' },
    { n: 61, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Otras causas' },
    { n: 62, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Total de solicitudes de inspección de trabajo', esTotal: true },
    { n: 63, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Quejas sobre procedimientos o tratos a los usuarios' },
  ];
}

function _informeDaFold_(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function _informeDaSexo_(raw) {
  var f = _informeDaFold_(raw);
  if (!f) return '';
  if (f === 'H' || f.indexOf('HOMB') === 0 || f === 'MASCULINO') return 'HOMBRE';
  if (f === 'M' || f.indexOf('MUJ') === 0 || f === 'FEMENINO') return 'MUJER';
  return '';
}

function _informeDaMapAsesoria_(raw) {
  if (typeof _informeCcPdfMapAsesoria_ === 'function') {
    var lab = _informeCcPdfMapAsesoria_(raw);
    if (lab === 'Asesoría Ley Amor Convertido en Alimento y Crecer Juntos') return lab;
    // Ampliar etiquetas DA ausentes en PDF
  }
  var f = _informeDaFold_(raw);
  if (!f) return 'Otras asesorías';
  var rules = [
    [/LEY AMOR|CRECER JUNTOS|CONVERTIDO EN ALIMENTO/, 'Asesoría Ley Amor Convertido en Alimento y Crecer Juntos'],
    [/SINDICATO/, 'Asesoría a sindicatos'],
    [/CENTRO.?S? DE RECRE|RECREACION/, 'Asesoría para uso de Centros de Recreación'],
    [/COMITE.?S?\s*SSO|COMITES SSO/, 'Asesoría para Comité SSO'],
    [/DERECHO.?S?\s*LABORAL/, 'Asesoría sobre derechos laborales'],
    [/ACCIDENTE.?S? LABORAL/, 'Asesoría por accidentes laborales'],
    [/ADEUDO.*SALARIO|SALARIO.*ADEUDO/, 'Asesoría por adeudo de salarios'],
    [/CAMBIO DE HORARIO/, 'Asesoría por cambio de horario'],
    [/CITATORIO|AUDIENCIA CONCILIATOR/, 'Asesoría por citatorio de audiencia conciliatoria'],
    [/DESPIDO.*JUSTA CAUSA|JUSTA CAUSA/, 'Asesoría por despido con justa causa'],
    [/DESPIDO.*INJUSTIFIC|INJUSTIFICAD/, 'Asesoría por despido injustificado'],
    [/INCAPACIDAD/, 'Asesoría por incapacidad'],
    [/LICENCIA/, 'Asesoría por licencias'],
    [/RENUNCIA.*54|ART\.?\s*54/, 'Asesoría por renuncia (Art. 54)'],
    [/RENUNCIA VOLUNT/, 'Asesoría por renuncia voluntaria'],
    [/VACACION/, 'Asesoría por vacaciones'],
    [/REGLAMENTO INTERNO/, 'Asesoría sobre Reglamento Interno de Trabajo'],
    [/CONTRATO INDIVIDUAL|COTRATO INDIVIDUAL/, 'Asesoría sobre cotrato Individual de Trabajo'],
    [/INDEMNIZACION/, 'Asesoría sobre cálculo de indemnización'],
    [/DESCUENTO.?S? ILEGAL/, 'Asesoría sobre descuentos Ilegales'],
    [/HORA.?S? EXTRA/, 'Asesoría sobre horas extras'],
    [/COTIZACION AFP|\bAFP\b/, 'Asesorías por cotización AFP'],
  ];
  for (var i = 0; i < rules.length; i++) {
    if (rules[i][0].test(f)) return rules[i][1];
  }
  return 'Otras asesorías';
}

function _informeDaMapSector_(raw) {
  var f = _informeDaFold_(raw);
  // Vacío u otro → Servicios (cuadro 3 debe cuadrar).
  if (!f) return 'Servicios';
  if (/AGRICULTURA|AGRO/.test(f)) return 'Agricultura';
  if (/COMERCIO|VENTA|RETAIL/.test(f)) return 'Comercio';
  if (/INDUSTRIA|MANUFACTUR|CONSTRUCC/.test(f)) return 'Industria';
  return 'Servicios';
}

function _informeDaMapClasificacion_(raw) {
  var f = _informeDaFold_(raw);
  // Vacío / no mapeado → Emprendedurismo (residual; cuadro 4 debe cuadrar).
  if (!f) return 'Emprendedurismo';
  if (/EMPRENDED/.test(f)) return 'Emprendedurismo';
  if (/GRAN EMPR|GRAN EMPESA|250|MAS DE 100/.test(f)) return 'Gran empresa (Más de 100 trabajadores)';
  if (/MEDIANA|51 Y 100|50 Y 249|ENTRE 50|ENTRE 51/.test(f)) {
    return 'Mediana empresa (Entre 51 y 100 trabajadores)';
  }
  if (/MICRO|HASTA 10/.test(f)) return 'Microempresa (Hasta 10 trabajadores)';
  if (/PEQUEN|11 Y 50|11 Y 49|ENTRE 11/.test(f)) {
    return 'Pequeña empresa (Entre 11 y 50 trabajadores)';
  }
  return 'Emprendedurismo';
}

function _informeDaMapInspeccion_(raw) {
  var f = _informeDaFold_(raw);
  if (!f) return 'Otras causas';
  var rules = [
    [/ACCIDENT/, 'Accidete de Trabajo'],
    [/LEY GENERAL.*PREVENS|LEY GENERAL.*PREVENC|PREVENCION DE RIESGO/, 'Ley General de Prevensión de Riesgo'],
    [/SEGURIDAD E HIGIENE|HIGIENE OCUPACIONAL/, 'Seguridad e Higiene Ocupacional'],
    [/PROGRAMA DE GESTION|GESTION DE PREVENCION/, 'Programa de Gestión de Prevención de Riesgos'],
    [/PERITO|ACREDITACION/, 'Acreditación de Peritos evaluadores en Seguridad Ocupacional'],
    [/COMITE.?S?\s*SSO|COMITES SSO/, 'Comités SSO'],
    [/BIOSEGURIDAD/, 'Protocolo de bioseguridad'],
    [/EQUIPO DE PROTECCION|EPP\b/, 'Equipo de Protección personal'],
    [/ACOSO LABORAL/, 'Acoso laboral'],
    [/ACOSO.?S?\s*SEXUAL/, 'Acosos sexual'],
    [/ADEUDO.*SALARIO/, 'Adeudo de salarios'],
    [/AGUINALDO/, 'Aguinaldo'],
    [/COTIZACION AFP|\bAFP\b/, 'Cotización AFP'],
    [/AFILIACION ISSS|\bISSS\b/, 'Afiliación ISSS'],
    [/PROPINA/, 'Propinas'],
    [/EMBARAZAD/, 'Mujeres embarazadas'],
    [/LACTANCIA/, 'Lactancia'],
    [/SUBSIDIO.*INCAPACIDAD|INCAPACIDAD/, 'Subsidio por incapacidad'],
    [/TRABAJO INFANTIL|INFANTIL/, 'Trabajo infantil'],
    [/PSICOSOCIAL/, 'Riesgos psicosocial'],
  ];
  for (var i = 0; i < rules.length; i++) {
    if (rules[i][0].test(f)) return rules[i][1];
  }
  return 'Otras causas';
}

function _informeDaPartirMotivos_(raw) {
  var out = [];
  var seen = {};
  var parts = String(raw || '').split('|');
  for (var i = 0; i < parts.length; i++) {
    var n = parts[i].replace(/\s+/g, ' ').trim();
    if (!n) continue;
    var k = _informeDaFold_(n);
    if (seen[k]) continue;
    seen[k] = true;
    out.push(n);
  }
  return out;
}

function _informeDaEsTipoInspeccion_(nombre) {
  var f = _informeDaFold_(nombre);
  if (f.indexOf('DENUNCIA') >= 0 && f.indexOf('ANONIM') >= 0) return true;
  if (f.indexOf('INSPECCION ESPECIAL') >= 0) return true;
  return false;
}

function _informeDaCanalGrupo_(canal) {
  var f = _informeDaFold_(canal);
  if (!f) return '';
  if (f.indexOf('GRABACION') >= 0 || f.indexOf('CORREO DE VOZ') >= 0) return 'grabaciones';
  if (f.indexOf('LLAMADA') >= 0 || f.indexOf('TELEFON') >= 0) return 'llamadas';
  if (f.indexOf('CORREO') >= 0 || f === 'EMAIL' || f.indexOf('BUZON') >= 0 || f.indexOf('REDES') >= 0) {
    return 'correos';
  }
  return '';
}

/**
 * @param {Object[]} filas {canal,tipoServicio,motivos,sexo,sectorEmpresa,clasificacionEmpresa}
 * @returns {Object.<number,{h:number,m:number,s:number}>}
 */
function _informeDaAgregar_(filas) {
  var cat = _informeDaCatalogo_();
  var buckets = {};
  var etiquetaAN = {};
  for (var c = 0; c < cat.length; c++) {
    buckets[cat[c].n] = { h: 0, m: 0, s: 0 };
    if (!cat[c].esTotal) etiquetaAN[cat[c].etiqueta] = cat[c].n;
  }
  function bump(n, sexo) {
    var b = buckets[n];
    if (!b) return;
    if (sexo === 'HOMBRE') b.h++;
    else if (sexo === 'MUJER') b.m++;
    else b.s++;
  }

  for (var i = 0; i < filas.length; i++) {
    var fila = filas[i] || {};
    var sexo = _informeDaSexo_(fila.sexo);
    var tipo = _informeDaFold_(fila.tipoServicio);
    if (tipo === 'CONMUTADOR') {
      bump(5, sexo);
    } else {
      var g = _informeDaCanalGrupo_(fila.canal);
      if (g === 'correos') bump(3, sexo);
      else if (g === 'grabaciones') bump(4, sexo);
      else bump(2, sexo);
    }

    if (tipo === 'ASESORIA' || tipo === 'SOLICITUD DE TRAMITE') {
      bump(29, sexo);
      var mots = _informeDaPartirMotivos_(fila.motivos);
      if (!mots.length) mots = [''];
      var seenA = {};
      for (var a = 0; a < mots.length; a++) {
        var labA = _informeDaMapAsesoria_(mots[a]);
        if (seenA[labA]) continue;
        seenA[labA] = true;
        bump(etiquetaAN[labA] || 28, sexo);
      }
    }

    if (tipo.indexOf('INSPECCION') >= 0) {
      // Cuadro 3: un sector por solicitud.
      var sec = _informeDaMapSector_(fila.sectorEmpresa);
      if (sec === 'Agricultura') bump(30, sexo);
      else if (sec === 'Industria') bump(31, sexo);
      else if (sec === 'Comercio') bump(32, sexo);
      else bump(33, sexo);
      // Cuadro 4: una clasificación por solicitud.
      var cla = _informeDaMapClasificacion_(fila.clasificacionEmpresa);
      bump(etiquetaAN[cla] || 35, sexo);
      // Cuadro 5: el total 62 = solicitudes (una vez por solicitud, como 29 en asesorías).
      bump(62, sexo);
      // Filas 41–61: cada motivo distinto (ya mapeado) cuenta; sin motivos → «Otras causas».
      // Pueden sumar más que 62.
      var motsI = _informeDaPartirMotivos_(fila.motivos).filter(function (m) {
        return !_informeDaEsTipoInspeccion_(m);
      });
      if (!motsI.length) motsI = [''];
      var seenI = {};
      for (var q = 0; q < motsI.length; q++) {
        var labI = _informeDaMapInspeccion_(motsI[q]);
        if (seenI[labI]) continue;
        seenI[labI] = true;
        bump(etiquetaAN[labI] || 61, sexo);
      }
    }

    if (tipo.indexOf('QUEJA') >= 0) bump(63, sexo);
  }

  /** Reparte s (sin sexo) mitad/mitad; el impar va a mujeres. */
  function repartirSinSexo_(b) {
    var s = b && b.s ? b.s : 0;
    if (!s) return { h: (b && b.h) || 0, m: (b && b.m) || 0, s: 0 };
    var aH = Math.floor(s / 2);
    var aM = s - aH;
    return { h: ((b && b.h) || 0) + aH, m: ((b && b.m) || 0) + aM, s: 0 };
  }

  // 1) Reparte sin sexo en desgloses (y totales propios 29/62); 2) totales 1/34/40 = suma repartida.
  //    29 y 62 cuentan gestiones/solicitudes; las filas por motivo pueden sumar más.
  var derivados = { 1: 1, 34: 1, 40: 1 };
  for (var k = 0; k < cat.length; k++) {
    var nn = cat[k].n;
    if (derivados[nn]) continue;
    buckets[nn] = repartirSinSexo_(buckets[nn] || { h: 0, m: 0, s: 0 });
  }

  function sumRango(desde, hasta) {
    var o = { h: 0, m: 0, s: 0 };
    for (var n = desde; n <= hasta; n++) {
      var c = buckets[n] || { h: 0, m: 0, s: 0 };
      o.h += c.h;
      o.m += c.m;
      o.s += c.s;
    }
    return o;
  }
  buckets[1] = sumRango(2, 5);
  buckets[34] = sumRango(30, 33);
  buckets[40] = sumRango(35, 39);
  return buckets;
}

function _informeDaLeerFilasMes_(sh, anio, mes) {
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  var data = sh.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = data[0].map(function (h) {
    return String(h || '').trim();
  });
  function idx(name) {
    var i = headers.indexOf(name);
    return i;
  }
  var iFecha = idx('fecha_sv');
  var iCanal = idx('canal');
  var iTipo = idx('tipoServicio');
  var iMotivos = idx('motivos');
  var iSexo = idx('sexo');
  var iSector = idx('sectorEmpresa');
  var iCla = idx('clasificacionEmpresa');
  if (iFecha < 0 || iTipo < 0) {
    throw new Error('DB_DatosCCSIAC sin columnas fecha_sv / tipoServicio');
  }
  var pref = anio + '-' + (mes < 10 ? '0' : '') + mes;
  var out = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var fecha = String(row[iFecha] || '').trim().slice(0, 10);
    if (fecha.indexOf(pref) !== 0) continue;
    out.push({
      canal: iCanal >= 0 ? row[iCanal] : '',
      tipoServicio: row[iTipo],
      motivos: iMotivos >= 0 ? row[iMotivos] : '',
      sexo: iSexo >= 0 ? row[iSexo] : '',
      sectorEmpresa: iSector >= 0 ? row[iSector] : '',
      clasificacionEmpresa: iCla >= 0 ? row[iCla] : '',
    });
  }
  return out;
}

/**
 * @param {number=} eficienciaMes valor numérico del mes (opcional)
 */
function _informeDaAoa_(anio, mes, buckets, filasUsadas, eficienciaMes) {
  var cat = _informeDaCatalogo_();
  var mesNombre = INFORME_DA_MES_NOMBRES[mes] || String(mes);
  // Sin filas en blanco entre encabezado (sin «entre líneas»).
  var rows = [
    ['', 'Ministerio de Trabajo y Previsión Social'],
    ['', 'Dirección Administrativa'],
    ['', 'CALL CENTER'],
    ['', '', '', '', 'Oficina departamental:', '', 'San Salvador'],
    ['', '', '', '', 'Mes:', '', mesNombre],
    ['', '', '', '', 'Año:', '', anio],
    [
      '',
      '',
      '',
      '',
      'Eficiencia:',
      '',
      eficienciaMes == null || eficienciaMes === '' ? '' : eficienciaMes,
    ],
    ['', 'SECCIÓN / UNIDAD / PROCESO', 'N', 'INDICADOR/ SERVICIO / ACTIVIDADES', 'SEXO', '', 'TOTAL'],
    ['', '', '', '', 'HOMBRES', 'MUJERES', ''],
  ];
  var seccionPrev = '';
  for (var i = 0; i < cat.length; i++) {
    var ind = cat[i];
    var b = buckets[ind.n] || { h: 0, m: 0, s: 0 };
    var secCell = ind.seccion !== seccionPrev ? ind.seccion : '';
    seccionPrev = ind.seccion;
    rows.push(['', secCell, ind.n, ind.etiqueta, b.h, b.m, b.h + b.m]);
  }
  var tot = buckets[1] || { h: 0, m: 0, s: 0 };
  rows.push([
    '',
    'Total Gestiones Realizadas en',
    'Call Center',
    '',
    tot.h,
    tot.m,
    tot.h + tot.m,
  ]);
  rows.push([
    '',
    'Generado SIAC GAS · ' + filasUsadas + ' gestiones · ' + new Date().toISOString(),
  ]);
  return { rows: rows, mesNombre: mesNombre };
}

/**
 * @param {number=} anio
 * @param {number=} mes 1-12; default mes calendario anterior
 */
function generarInformeEstadisticoDaDesdeSheet(anio, mes) {
  try {
    var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
    var parts = hoy.split('-');
    var y = Number(parts[0]);
    var m = Number(parts[1]);
    if (!mes || !anio) {
      m = m - 1;
      if (m < 1) {
        m = 12;
        y = y - 1;
      }
      anio = anio || y;
      mes = mes || m;
    }
    var ss = SpreadsheetApp.openById(_gestCcDriveSsId_());
    var shDatos = ss.getSheetByName(_gestCcDriveHoja_());
    if (!shDatos) {
      return { ok: false, message: 'No existe hoja ' + _gestCcDriveHoja_() };
    }
    var filas = _informeDaLeerFilasMes_(shDatos, anio, mes);
    var buckets = _informeDaAgregar_(filas);
    var efiMes =
      typeof calcularEficienciaCcMes_ === 'function'
        ? calcularEficienciaCcMes_(anio, mes)
        : { ok: false, eficiencia: '', message: 'Módulo eficiencia no cargado' };
    var efiAnio =
      typeof calcularEficienciaCcAnio_ === 'function'
        ? calcularEficienciaCcAnio_(anio)
        : { ok: false, filas: [], total: { eficiencia: 0 } };
    var efiValor =
      efiMes && efiMes.ok && efiMes.eficiencia != null ? efiMes.eficiencia : '';
    var built = _informeDaAoa_(anio, mes, buckets, filas.length, efiValor);
    var nombreHoja = ('Informe_DA_' + anio + '-' + (mes < 10 ? '0' : '') + mes).slice(0, 100);
    var shOut = ss.getSheetByName(nombreHoja);
    if (!shOut) shOut = ss.insertSheet(nombreHoja);
    shOut.clearContents();
    if (built.rows.length) {
      shOut.getRange(1, 1, built.rows.length, 7).setValues(built.rows);
    }
    var efi = {
      ok: !!(efiAnio && efiAnio.ok),
      anio: anio,
      filas: (efiAnio && efiAnio.filas) || [],
      total: (efiAnio && efiAnio.total) || { completadas: 0, total: 0, eficiencia: 0 },
      message: (efiAnio && efiAnio.message) || '',
      mes: efiMes || null,
    };
    var cat = _informeDaCatalogo_();
    var indicadores = [];
    for (var i = 0; i < cat.length; i++) {
      var ind = cat[i];
      var b = buckets[ind.n] || { h: 0, m: 0, s: 0 };
      indicadores.push({
        n: ind.n,
        seccion: ind.seccion,
        etiqueta: ind.etiqueta,
        hombres: b.h,
        mujeres: b.m,
        sinDato: 0,
        total: b.h + b.m,
      });
    }
    var url =
      'https://docs.google.com/spreadsheets/d/' +
      ss.getId() +
      '/edit#gid=' +
      shOut.getSheetId();
    var msg =
      'OK informe DA ' +
      built.mesNombre +
      ' ' +
      anio +
      ' · ' +
      filas.length +
      ' gestiones → hoja ' +
      nombreHoja;
    if (efiMes && efiMes.ok) msg += ' · eficiencia mes ' + efiMes.eficiencia;
    else if (efiMes && efiMes.message) msg += ' · eficiencia: ' + efiMes.message;
    logAction('AUDIT', 'generarInformeEstadisticoDaDesdeSheet', msg);
    return {
      ok: true,
      message: msg,
      hoja: nombreHoja,
      filas: filas.length,
      anio: anio,
      mes: mes,
      mesNombre: built.mesNombre,
      url: url,
      spreadsheetId: ss.getId(),
      indicadores: indicadores,
      eficiencia: efi,
    };
  } catch (e) {
    var err = e && e.message ? e.message : String(e);
    logAction('ERROR', 'generarInformeEstadisticoDaDesdeSheet', err);
    return { ok: false, message: err };
  }
}

/**
 * API SICAP — { token, anio, mes }. Genera Informe_DA_YYYY-MM desde DB_DatosCCSIAC.
 */
function handleInformeEstadisticoDaSicapPost_(body) {
  var b = body || {};
  assertSicapServiceToken_(b.token);
  sicapLimitarTasa_(b.token);
  var anio = Number(b.anio);
  var mes = Number(b.mes);
  if (!anio || anio < 2020 || anio > 2100 || !mes || mes < 1 || mes > 12) {
    throw new Error('VALIDACION: anio/mes inválidos (AAAA y mes 1-12)');
  }
  var out = generarInformeEstadisticoDaDesdeSheet(anio, mes);
  if (!out || !out.ok) {
    throw new Error('VALIDACION: ' + ((out && out.message) || 'No se pudo generar el informe DA'));
  }
  return {
    ok: true,
    anio: out.anio,
    mes: out.mes,
    mesNombre: out.mesNombre,
    hoja: out.hoja,
    filas: out.filas,
    url: out.url,
    spreadsheetId: out.spreadsheetId,
    indicadores: out.indicadores,
    eficiencia: out.eficiencia || null,
    eficienciaMes: (out.eficiencia && out.eficiencia.mes) || null,
  };
}

function generarInformeEstadisticoDaMesAnteriorUi() {
  var out = generarInformeEstadisticoDaDesdeSheet();
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (e) {}
  return out;
}

function generarInformeEstadisticoDaMesActualUi() {
  var hoy = Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
  var parts = hoy.split('-');
  var out = generarInformeEstadisticoDaDesdeSheet(Number(parts[0]), Number(parts[1]));
  try {
    SpreadsheetApp.getUi().alert(out.message || (out.ok ? 'OK' : 'Error'));
  } catch (e) {}
  return out;
}
