/**
 * SIAC — Cierre diario de la meta KPI por colaborador (historial inmutable).
 *
 * Colección Firestore `ccKpiMetaDiaria`:
 *   - doc de día `dia_{fechaSv}`: meta del equipo y los insumos usados;
 *   - doc por colaborador `{fechaSv}_{claveCorreo}`: meta ajustada por pausas fuera de línea y gestiones.
 *
 * Después de las 23:59 America/El_Salvador el disparador `cerrarKpiMetaDiariaCcTrigger` cierra el día
 * anterior (y cualquier día de los últimos 62 que siga sin cerrar). Solo CREA: si el día ya está
 * cerrado no se toca (precondición exists:false). Réplica en Apps Script del cálculo de
 * src/modules/callcenter/api/metaKpiDiaCc.ts evaluado con «hoy» = el día que se cierra, usando el
 * recálculo aplicado vigente al terminar ese día (historial de ccKpiRecalculoAplicado).
 *
 * Funciones para ejecutar desde el editor (archivo gas/siac/KpiMetaDiariaCc.js):
 *   - instalarTriggerCierreKpiMetaDiariaCc(): instala el disparador diario 00:15 SV.
 *   - cerrarKpiMetaDiariaCcTrigger(): lo ejecuta el disparador.
 *   - cerrarKpiMetaDiariaAyerCc(): cierra manualmente el día anterior y los pendientes recientes.
 */

var KPI_META_COL = 'ccKpiMetaDiaria';
var KPI_META_VERSION = 1;
var KPI_META_JORNADA_MIN = 480;
var KPI_META_LOOKBACK_DIAS = 62;

function kpiMetaHoySv_() {
  return Utilities.formatDate(new Date(), 'America/El_Salvador', 'yyyy-MM-dd');
}

function kpiMetaSumarDias_(ymd, n) {
  var x = new Date(ymd + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

function kpiMetaFechas_(desde, hasta) {
  var out = [];
  var f = desde;
  var guard = 0;
  while (f <= hasta && guard < 400) {
    out.push(f);
    f = kpiMetaSumarDias_(f, 1);
    guard++;
  }
  return out;
}

function kpiMetaDow_(ymd) {
  return new Date(ymd + 'T12:00:00Z').getUTCDay();
}

function kpiMetaNum_(v, d) {
  var n = Number(v);
  return isFinite(n) && v !== null && v !== '' ? n : d || 0;
}

function kpiMetaRed2_(n) {
  return Math.round(n * 100) / 100;
}

function kpiMetaNorm_(raw, fallback, min, max) {
  var n = typeof raw === 'number' ? raw : Number(raw);
  if (raw === null || raw === undefined || raw === '' || !isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function kpiMetaNombre_(nombre, email) {
  var n = String(nombre || '').trim();
  if (n) return n.toUpperCase();
  var local = String(email.split('@')[0] || email).trim();
  return local.replace(/[._]+/g, ' ').toUpperCase() || String(email).toUpperCase();
}

function kpiMetaClaveCorreo_(email) {
  return String(email || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

function kpiMetaQueryFecha_(coleccion, campo, fecha, limiteLlamadas) {
  var q = {
    from: [{ collectionId: coleccion }],
    where: {
      fieldFilter: {
        field: { fieldPath: campo },
        op: 'EQUAL',
        value: { stringValue: fecha },
      },
    },
  };
  // ccLlamadasDia: la app lee como máximo 500 docs por día, los más recientes primero.
  if (limiteLlamadas) {
    q.orderBy = [{ field: { fieldPath: 'startedAt' }, direction: 'DESCENDING' }];
    q.limit = limiteLlamadas;
  }
  var res = siacFsRunQuery_(q);
  var filas = Array.isArray(res) ? res : [];
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var d = filas[i] && filas[i].document;
    if (d && d.fields) out.push(_siacFsFromFields_(d.fields));
  }
  return out;
}

function kpiMetaDoc_(coleccion, id) {
  var r = siacFsGetDocument(coleccion, id);
  return r && r.success ? r.data : null;
}

function kpiMetaUltimoCicloCerrado_(hoy) {
  var day = kpiMetaDow_(hoy);
  var atras = ((day - 3 + 7) % 7) || 7;
  var hasta = kpiMetaSumarDias_(hoy, -atras);
  return { desde: kpiMetaSumarDias_(hasta, -6), hasta: hasta };
}

function kpiMetaEsCiclo_(desde, hasta) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return false;
  var dias = Math.round((Date.parse(hasta + 'T12:00:00Z') - Date.parse(desde + 'T12:00:00Z')) / 86400000);
  return kpiMetaDow_(desde) === 4 && kpiMetaDow_(hasta) === 3 && dias === 6;
}

function kpiMetaFechaSvDeIso_(iso) {
  var ms = Date.parse(iso);
  if (!isFinite(ms)) return '';
  return new Date(ms - 6 * 3600000).toISOString().slice(0, 10);
}

function kpiMetaSiguienteJueves_(ymd) {
  var dow = kpiMetaDow_(ymd);
  var delta = ((4 - dow + 7) % 7) || 7;
  return kpiMetaSumarDias_(ymd, delta);
}

/** Recálculo aplicado vigente al terminar fechaSv. */
function kpiMetaRecalculoVigente_(fechaSv) {
  var fin = Date.parse(kpiMetaSumarDias_(fechaSv, 1) + 'T06:00:00.000Z');
  var actual = kpiMetaDoc_('ccKpiRecalculoAplicado', 'actual');
  var hist = kpiMetaHistorialRecalculo_();
  var orden = hist
    .filter(function (h) { return isFinite(Date.parse(h.aplicadoEn)); })
    .sort(function (a, b) { return Date.parse(a.aplicadoEn) - Date.parse(b.aplicadoEn); });
  function val(v, aplicadoEn) {
    return {
      colaboradoresEvaluados: kpiMetaNum_(v.colaboradoresEvaluados, 6),
      pisoGestionesDia: kpiMetaNum_(v.pisoGestionesDia, 35),
      cicloDesde: String(v.cicloDesde || ''),
      cicloHasta: String(v.cicloHasta || ''),
      aplicadoEn: aplicadoEn,
    };
  }
  if (!orden.length) {
    if (actual && Date.parse(actual.aplicadoEn) < fin) return val(actual, String(actual.aplicadoEn || ''));
    return null;
  }
  var vigente = null;
  var posterior = null;
  for (var i = 0; i < orden.length; i++) {
    if (Date.parse(orden[i].aplicadoEn) < fin) vigente = orden[i];
    else if (!posterior) posterior = orden[i];
  }
  if (vigente) return val(vigente, String(vigente.aplicadoEn || ''));
  if (posterior && posterior.anterior) return val(posterior.anterior, '');
  return null;
}

function kpiMetaHistorialRecalculo_() {
  var out = [];
  var token = '';
  try {
    do {
      var res = _siacFsFetch_(
        '/ccKpiRecalculoAplicado/actual/historial?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''),
        { method: 'get' }
      );
      var docs = (res && res.documents) || [];
      for (var i = 0; i < docs.length; i++) {
        if (docs[i] && docs[i].fields) out.push(_siacFsFromFields_(docs[i].fields));
      }
      token = (res && res.nextPageToken) || '';
    } while (token);
  } catch (e) {
    return [];
  }
  return out;
}

/** Recálculo de la meta de correos (doc «correos») vigente al terminar fechaSv. null = automático. */
function kpiMetaRecalculoCorreosVigente_(fechaSv) {
  var fin = Date.parse(kpiMetaSumarDias_(fechaSv, 1) + 'T06:00:00.000Z');
  var actual = kpiMetaDoc_('ccKpiRecalculoAplicado', 'correos');
  var hist = kpiMetaHistorialRecalculoCorreos_();
  var orden = hist
    .filter(function (h) { return isFinite(Date.parse(h.aplicadoEn)); })
    .sort(function (a, b) { return Date.parse(a.aplicadoEn) - Date.parse(b.aplicadoEn); });
  function val(v, aplicadoEn) {
    var c = v.colaboradoresEvaluadosCorreos;
    return {
      colaboradoresEvaluadosCorreos: typeof c === 'number' && isFinite(c) && c >= 1 ? Math.round(c) : null,
      pisoCorreosDia: Math.max(0, kpiMetaNum_(v.pisoCorreosDia, 0)),
      cicloDesde: String(v.cicloDesde || ''),
      cicloHasta: String(v.cicloHasta || ''),
      aplicadoEn: aplicadoEn,
    };
  }
  if (!orden.length) {
    if (actual && Date.parse(actual.aplicadoEn) < fin) return val(actual, String(actual.aplicadoEn || ''));
    return null;
  }
  var vigente = null;
  var posterior = null;
  for (var i = 0; i < orden.length; i++) {
    if (Date.parse(orden[i].aplicadoEn) < fin) vigente = orden[i];
    else if (!posterior) posterior = orden[i];
  }
  if (vigente) return val(vigente, String(vigente.aplicadoEn || ''));
  if (posterior && posterior.anterior) return val(posterior.anterior, '');
  return null;
}

function kpiMetaHistorialRecalculoCorreos_() {
  var out = [];
  var token = '';
  try {
    do {
      var res = _siacFsFetch_(
        '/ccKpiRecalculoAplicado/correos/historial?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''),
        { method: 'get' }
      );
      var docs = (res && res.documents) || [];
      for (var i = 0; i < docs.length; i++) {
        if (docs[i] && docs[i].fields) out.push(_siacFsFromFields_(docs[i].fields));
      }
      token = (res && res.nextPageToken) || '';
    } while (token);
  } catch (e) {
    return [];
  }
  return out;
}

/** Ciclo vigente del recálculo aplicado (cicloVigenteRecalculoAplicadoCc). */
function kpiMetaCicloVigente_(aplicado, hoy) {
  if (!aplicado) return null;
  var cerrado = kpiMetaUltimoCicloCerrado_(hoy);
  // Igual que cicloVigenteRecalculoAplicadoCc: sin fecha de aplicación válida → último ciclo cerrado.
    var fechaAplic = kpiMetaFechaSvDeIso_(aplicado.aplicadoEn);
  if (!fechaAplic) return cerrado;
  if (hoy >= kpiMetaSiguienteJueves_(fechaAplic)) return cerrado;
  var valido = /^\d{4}-\d{2}-\d{2}$/.test(aplicado.cicloDesde) && /^\d{4}-\d{2}-\d{2}$/.test(aplicado.cicloHasta) && aplicado.cicloDesde <= aplicado.cicloHasta;
  if (valido) return { desde: aplicado.cicloDesde, hasta: aplicado.cicloHasta };
  return cerrado;
}

function kpiMetaMesActual_(hoy) {
  // rangoMesActualSv: del 1.º del mes hasta hoy.
  return { desde: hoy.slice(0, 8) + '01', hasta: hoy };
}

function kpiMetaMesAnterior_(hoy) {
  var ini = hoy.slice(0, 8) + '01';
  var finPrev = kpiMetaSumarDias_(ini, -1);
  return { desde: finPrev.slice(0, 8) + '01', hasta: finPrev };
}

/** Ventana de ponderación (resolverVentanaMetaKpiCc) con el ciclo aplicado si corresponde. */
function kpiMetaVentana_(hoy, modo, aplicado) {
  if (modo === 'MANUAL') return { desde: hoy, hasta: hoy, fase: 'MANUAL', desc: 'Umbral fijo manual (Mantenimiento)' };
  if (modo === 'AUTO_RANGO') return { desde: hoy, hasta: hoy, fase: 'RANGO', desc: 'Rango consultado (' + hoy + ' a ' + hoy + ')' };
  if (modo === 'AUTO_MES_ANTERIOR') {
    var p = kpiMetaMesAnterior_(hoy);
    return { desde: p.desde, hasta: p.hasta, fase: 'MES_ANTERIOR', desc: 'Mes anterior completo (' + p.desde + ' a ' + p.hasta + ')' };
  }
  if (modo === 'AUTO_MES_ACTUAL') {
    var m = kpiMetaMesActual_(hoy);
    return { desde: m.desde, hasta: m.hasta, fase: 'MES_ACTUAL_TIEMPO_REAL', desc: 'Mes actual acumulado (' + m.desde + ' a ' + m.hasta + ')' };
  }
  var cicloAplicado = kpiMetaCicloVigente_(aplicado, hoy);
  var ciclo;
  if (cicloAplicado && kpiMetaEsCiclo_(cicloAplicado.desde, cicloAplicado.hasta)) ciclo = { desde: cicloAplicado.desde, hasta: cicloAplicado.hasta, sel: true };
  else if (cicloAplicado) ciclo = { desde: kpiMetaUltimoCicloCerrado_(hoy).desde, hasta: kpiMetaUltimoCicloCerrado_(hoy).hasta, sel: false };
  else ciclo = { desde: kpiMetaUltimoCicloCerrado_(hoy).desde, hasta: kpiMetaUltimoCicloCerrado_(hoy).hasta, sel: false };
  // Si el ciclo aplicado es un rango cualquiera (no ciclo exacto), el cálculo vigente lo ignora igual que cicloKpiRecalculoCc.
  return {
    desde: ciclo.desde,
    hasta: ciclo.hasta,
    fase: 'ULTIMA_SEMANA_MES_ANTERIOR',
    desc: ciclo.sel ? 'Ciclo Jue–Mié seleccionado (' + ciclo.desde + ' a ' + ciclo.hasta + ')' : 'Último ciclo Jue–Mié cerrado (' + ciclo.desde + ' a ' + ciclo.hasta + ')',
  };
}

function kpiMetaDiasEfectivos_(fechas) {
  var habiles = 0;
  for (var i = 0; i < fechas.length; i++) {
    var d = kpiMetaDow_(fechas[i]);
    if (d >= 1 && d <= 5) habiles++;
  }
  return habiles > 0 ? habiles : Math.max(1, fechas.length);
}

function kpiMetaEsCorreo_(canal) {
  var c = String(canal || '').trim().toUpperCase();
  return c === 'CORREOS' || c === 'EMAIL' || c === 'MEDIOS DIGITALES';
}

function kpiMetaGestionesDia_(fecha) {
  var docs = kpiMetaQueryFecha_('gestiones', 'fechaSv', fecha);
  var out = { total: 0, correos: 0, porAgente: {} };
  for (var i = 0; i < docs.length; i++) {
    var g = docs[i];
    var origen = String(g.origen || '');
    if (origen && origen !== 'CALLCENTER') continue;
    var em = String(g.agenteEmail || '').trim().toLowerCase();
    if (!em) continue;
    out.total++;
    if (kpiMetaEsCorreo_(g.canal)) out.correos++;
    if (!out.porAgente[em]) out.porAgente[em] = { nombre: kpiMetaNombre_(g.agenteNombre, em), count: 0 };
    out.porAgente[em].count++;
  }
  return out;
}

function kpiMetaPlantaDia_(fecha) {
  var entradas = [];
  var resumen = kpiMetaDoc_('ccDesempenoDia', fecha);
  if (resumen && resumen.metricas) entradas.push({ hora: String(resumen.hora || ''), metricas: resumen.metricas });
  var snaps = kpiMetaQueryFecha_('ccDesempenoSnapshots', 'fecha', fecha);
  snaps.sort(function (a, b) { return String(b.slot || '').localeCompare(String(a.slot || '')); });
  if (snaps.length && snaps[0].metricas) entradas.push({ hora: String(snaps[0].slotLabel || ''), metricas: snaps[0].metricas });
  var best = null;
  for (var i = 0; i < entradas.length; i++) {
    var e = entradas[i];
    var tot = kpiMetaNum_(e.metricas.totalLlamadas, 0);
    if (!best) { best = { hora: e.hora, total: tot }; continue; }
    if (tot > best.total || (tot === best.total && String(e.hora) > String(best.hora))) best = { hora: e.hora, total: tot };
  }
  return best;
}

function kpiMetaBuzonTotal_(fechas, buzones) {
  var lista = [];
  for (var i = 0; i < fechas.length; i++) if (buzones[fechas[i]]) lista.push(buzones[fechas[i]]);
  if (!lista.length) return 0;
  function t(c) { return c ? kpiMetaNum_(c.total, 0) : 0; }
  var first = lista[0];
  var total = t(first.carga) > 0 ? t(first.carga) : t(first.acarreo) + t(first.nuevos);
  for (var j = 1; j < lista.length; j++) total += t(lista[j].nuevos);
  return total;
}

function kpiMetaDivisor_(colab, activos) {
  var c = Math.round(kpiMetaNum_(colab, 0));
  if (c >= 1) return { divisor: c, configurado: true };
  return { divisor: Math.max(1, Math.round(activos) || 1), configurado: false };
}

/** Calcula la meta del día fechaSv con valores de fin de día. */
function calcularCierreKpiMetaDiaCc_(fechaSv) {
  var cfgDoc = kpiMetaDoc_('configOperativo', 'current');
  var u = (cfgDoc && cfgDoc.kpiUmbralesCc) || {};
  var modos = ['AUTO_HIBRIDO_MES', 'AUTO_RANGO', 'AUTO_MES_ACTUAL', 'AUTO_MES_ANTERIOR', 'MANUAL'];
  var modo = String(u.gestionesDiaModo || 'AUTO_HIBRIDO_MES').trim().toUpperCase();
  if (modos.indexOf(modo) === -1) modo = 'AUTO_HIBRIDO_MES';
  // Misma normalización que normalizeKpiUmbralesCc (Mantenimiento → Operativo).
  var manual = kpiMetaNorm_(u.gestionesDiaMin, 8, 0, 500);
  var pisoOperativo = kpiMetaNorm_(u.pisoGestionesDia, 35, 0, 500);
  var colabOperativo = kpiMetaNorm_(u.colaboradoresEvaluados, 6, 1, 500);
  var aplicado = kpiMetaRecalculoVigente_(fechaSv);
  var colabCfg = aplicado ? aplicado.colaboradoresEvaluados : colabOperativo;
  var pisoCfg = aplicado ? aplicado.pisoGestionesDia : pisoOperativo;
  var ventana = kpiMetaVentana_(fechaSv, modo, aplicado);
  var fechas = kpiMetaFechas_(ventana.desde, ventana.hasta);
  var dias = kpiMetaDiasEfectivos_(fechas);

  var totalGest = 0;
  var totalCorreosGest = 0;
  var agentes = {};
  var totalSiac = 0;
  var demanda = 0;
  var diasPlanta = 0;
  var diasSiac = 0;
  var buzones = {};
  for (var i = 0; i < fechas.length; i++) {
    var f = fechas[i];
    var g = kpiMetaGestionesDia_(f);
    totalGest += g.total;
    totalCorreosGest += g.correos;
    for (var em in g.porAgente) if (g.porAgente[em].count > 0) agentes[em] = true;
    var ll = kpiMetaQueryFecha_('ccLlamadasDia', 'fecha', f, modo === 'AUTO_RANGO' ? 120 : 300).filter(function (x) { return x.registroTipo !== 'PAUSA_CC'; });
    totalSiac += ll.length;
    for (var k = 0; k < ll.length; k++) {
      var le = String(ll[k].agenteEmail || '').trim().toLowerCase();
      if (le) agentes[le] = true;
    }
    var p = kpiMetaPlantaDia_(f);
    if (p && p.total > 0) { demanda += p.total; diasPlanta++; }
    else if (ll.length > 0) { demanda += ll.length; diasSiac++; }
    var b = kpiMetaDoc_('ccBuzonDia', f);
    if (b) buzones[f] = b;
  }
  var fuenteDemanda = diasPlanta > 0 && diasSiac > 0 ? 'Planta + SIAC' : diasPlanta > 0 ? 'Planta Telefónica' : diasSiac > 0 ? 'Llamadas SIAC' : null;
  var agentesActivos = Math.max(1, Object.keys(agentes).length);

  var meta;
  var fallbackUsado = false;
  var etiquetaModo;
  if (modo === 'MANUAL') {
    var dv = kpiMetaDivisor_(colabCfg, 1);
    meta = { metaPorAgenteDia: kpiMetaRed2_(Math.max(0, manual)), totalRecibidas: Math.round(Math.max(0, manual) * dv.divisor), dias: 1, agentesActivos: dv.divisor, fuente: 'Manual', metaPorDemanda: kpiMetaRed2_(Math.max(0, manual)), pisoGestionesDia: 0, pisoAplicado: false, divisorConfigurado: dv.configurado };
    etiquetaModo = 'Manual (Mantenimiento)';
  } else {
    var d2 = kpiMetaDivisor_(colabCfg, agentesActivos);
    var piso = Math.max(0, kpiMetaNum_(pisoCfg, 0));
    var totalRec = 0;
    var fuente = 'Gestiones equipo';
    if (demanda > 0) { totalRec = demanda; fuente = fuenteDemanda || 'Planta Telefónica'; }
    else if (totalSiac > 0) { totalRec = totalSiac; fuente = 'Llamadas SIAC'; }
    else { totalRec = totalGest; fuente = 'Gestiones equipo'; }
    var porDemanda = totalRec / dias / d2.divisor;
    var pisoAplicado = piso > porDemanda;
    meta = {
      metaPorAgenteDia: kpiMetaRed2_(pisoAplicado ? piso : porDemanda),
      totalRecibidas: totalRec,
      dias: dias,
      agentesActivos: d2.divisor,
      fuente: fuente,
      metaPorDemanda: kpiMetaRed2_(porDemanda),
      pisoGestionesDia: piso,
      pisoAplicado: pisoAplicado,
      divisorConfigurado: d2.configurado,
    };
    etiquetaModo = modo === 'AUTO_MES_ACTUAL' ? 'Automático · mes actual' : modo === 'AUTO_MES_ANTERIOR' ? 'Automático · mes anterior' : modo === 'AUTO_RANGO' ? 'Automático · demanda del día/rango' : 'Automático · ciclo Jue–Mié (último cerrado o seleccionado)';
    if (meta.totalRecibidas === 0 && manual > 0 && !meta.pisoAplicado) {
      fallbackUsado = true;
      meta.metaPorAgenteDia = manual;
      meta.fuente = 'Manual';
      etiquetaModo += ' (base inicial)';
    }
  }

  // Correos (con el recálculo de la meta de correos vigente al terminar el día, si lo hay)
  var aplicadoCorreos = kpiMetaRecalculoCorreosVigente_(fechaSv);
  var fechasCorreos = fechas;
  var ventanaCorreosC = aplicadoCorreos && modo === 'AUTO_HIBRIDO_MES' ? kpiMetaCicloVigente_(aplicadoCorreos, fechaSv) : null;
  if (ventanaCorreosC && (ventanaCorreosC.desde !== ventana.desde || ventanaCorreosC.hasta !== ventana.hasta)) {
    fechasCorreos = kpiMetaFechas_(ventanaCorreosC.desde, ventanaCorreosC.hasta);
  }
  var totalCorreosGestC = totalCorreosGest;
  var buzonesC = buzones;
  var agentesCorreosVentana = null;
  if (fechasCorreos !== fechas) {
    totalCorreosGestC = 0;
    buzonesC = {};
    var agC = {};
    for (var ic = 0; ic < fechasCorreos.length; ic++) {
      var fc = fechasCorreos[ic];
      var gc = kpiMetaGestionesDia_(fc);
      totalCorreosGestC += gc.correos;
      for (var ec in gc.porAgente) if (gc.porAgente[ec].count > 0) agC[ec] = true;
      var lc = kpiMetaQueryFecha_('ccLlamadasDia', 'fecha', fc, 300).filter(function (x) { return x.registroTipo !== 'PAUSA_CC'; });
      for (var kc = 0; kc < lc.length; kc++) {
        var lce = String(lc[kc].agenteEmail || '').trim().toLowerCase();
        if (lce) agC[lce] = true;
      }
      var bc = kpiMetaDoc_('ccBuzonDia', fc);
      if (bc) buzonesC[fc] = bc;
    }
    agentesCorreosVentana = Math.max(1, Object.keys(agC).length);
  }
  var totalBuzon = kpiMetaBuzonTotal_(fechasCorreos, buzonesC);
  var diasCorreos = modo === 'MANUAL' || fechasCorreos !== fechas ? kpiMetaDiasEfectivos_(fechasCorreos) : dias;
  var agentesCorreos = agentesCorreosVentana !== null ? agentesCorreosVentana : agentesActivos;
  if (modo === 'MANUAL') {
    var soloGest = {};
    for (var ig = 0; ig < fechas.length; ig++) {
      var gg = kpiMetaGestionesDia_(fechas[ig]);
      for (var eg in gg.porAgente) if (gg.porAgente[eg].count > 0) soloGest[eg] = true;
    }
    agentesCorreos = Math.max(1, Object.keys(soloGest).length);
  }
  if (aplicadoCorreos && aplicadoCorreos.colaboradoresEvaluadosCorreos) {
    agentesCorreos = aplicadoCorreos.colaboradoresEvaluadosCorreos;
  }
  var pisoCorreos = aplicadoCorreos ? Math.max(0, kpiMetaNum_(aplicadoCorreos.pisoCorreosDia, 0)) : 0;
  var cTotal = 0;
  var cFuente = 'Sin datos';
  if (totalBuzon > 0) { cTotal = totalBuzon; cFuente = 'Buzón institucional'; }
  else if (totalCorreosGestC > 0) { cTotal = totalCorreosGestC; cFuente = 'Gestiones correo'; }
  var metaCorreos;
  if (cTotal > 0) {
    var cDemanda = cTotal / diasCorreos / Math.max(1, agentesCorreos);
    metaCorreos = kpiMetaRed2_(pisoCorreos > cDemanda ? pisoCorreos : cDemanda);
  } else {
    metaCorreos = pisoCorreos > 0 ? kpiMetaRed2_(pisoCorreos) : 0;
  }

  // Colaboradores del día y pausas fuera de línea
  var dia = kpiMetaGestionesDia_(fechaSv);
  var nombres = {};
  var gest = {};
  for (var e1 in dia.porAgente) {
    nombres[e1] = dia.porAgente[e1].nombre;
    gest[e1] = dia.porAgente[e1].count;
  }
  var llDia = kpiMetaQueryFecha_('ccLlamadasDia', 'fecha', fechaSv, 500);
  var finDia = Date.parse(kpiMetaSumarDias_(fechaSv, 1) + 'T06:00:00.000Z') - 1;
  var minutos = {};
  for (var q = 0; q < llDia.length; q++) {
    var r = llDia[q];
    var em2 = String(r.agenteEmail || '').trim().toLowerCase();
    if (!em2) continue;
    if (r.registroTipo !== 'PAUSA_CC') {
      if (!nombres[em2]) nombres[em2] = em2;
      continue;
    }
    var tipo = String(r.pausaTipo || 'DESCANSO').trim().toUpperCase();
    if (['CAPACITACION', 'MISION_OFICIAL', 'CLINICA'].indexOf(tipo) === -1) continue;
    var auth = r.authEstado;
    if (auth === 'PENDIENTE' || auth === 'RECHAZADA' || auth === 'CANCELADA') continue;
    var ini = Date.parse(r.startedAt);
    if (!isFinite(ini)) continue;
    var seg = 0;
    if (r.endedAt && isFinite(Date.parse(r.endedAt))) {
      seg = kpiMetaNum_(r.duracionSeg, 0) > 0 ? kpiMetaNum_(r.duracionSeg, 0) : (Date.parse(r.endedAt) - ini) / 1000;
    } else if (!r.endedAt) {
      seg = (finDia - ini) / 1000;
    }
    if (seg <= 0) continue;
    minutos[em2] = (minutos[em2] || 0) + seg / 60;
    if (!nombres[em2]) nombres[em2] = em2;
  }
  var agentesLista = Object.keys(nombres).sort().map(function (em3) {
    var m = Math.round((minutos[em3] || 0) * 10) / 10;
    var desc = Math.min(1, m / KPI_META_JORNADA_MIN);
    return {
      email: em3,
      nombre: String(nombres[em3] || em3),
      gestiones: gest[em3] || 0,
      minutosNoLinea: m,
      metaAjustadaDia: kpiMetaRed2_(meta.metaPorAgenteDia * (1 - desc)),
    };
  });

  return {
    metaDia: meta.metaPorAgenteDia,
    metaCorreosDia: metaCorreos,
    agentes: agentesLista,
    insumos: {
      modo: modo,
      etiquetaModo: etiquetaModo,
      ventanaDesde: modo === 'MANUAL' ? fechaSv : ventana.desde,
      ventanaHasta: modo === 'MANUAL' ? fechaSv : ventana.hasta,
      faseVentana: ventana.fase,
      descripcionVentana: ventana.desc,
      totalRecibidas: meta.totalRecibidas,
      fuente: meta.fuente,
      dias: meta.dias,
      agentesActivos: meta.agentesActivos,
      colaboradoresEvaluados: meta.divisorConfigurado ? meta.agentesActivos : null,
      pisoGestionesDia: meta.pisoGestionesDia,
      metaPorDemanda: meta.metaPorDemanda,
      pisoAplicado: meta.pisoAplicado,
      manualUmbral: manual,
      fallbackUsado: fallbackUsado,
      aplicadoRecalculo: aplicado,
      correos: { metaPorAgenteDia: metaCorreos, fuente: cFuente, totalRecibidas: cTotal },
      aplicadoRecalculoCorreos: aplicadoCorreos,
      soloDiasHabiles: true,
      jornadaMin: KPI_META_JORNADA_MIN,
    },
  };
}

/** Cierra un día pasado si no está cerrado. Solo crea. */
function cerrarKpiMetaDiaCc_(fechaSv, hoy) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaSv) || fechaSv >= hoy) return 'no_es_dia_pasado';
  if (kpiMetaDoc_(KPI_META_COL, 'dia_' + fechaSv)) return 'ya_cerrado';
  var c = calcularCierreKpiMetaDiaCc_(fechaSv);
  var cerradoEn = new Date().toISOString();
  var cerradoTarde = kpiMetaHoySv_() > kpiMetaSumarDias_(fechaSv, 1);
  var base = {
    version: KPI_META_VERSION,
    fechaSv: fechaSv,
    origen: 'trigger_gas',
    cerradoTarde: cerradoTarde,
    cerradoEn: cerradoEn,
    cerradoPor: 'apps-script',
  };
  var writes = [{
    collection: KPI_META_COL,
    docId: 'dia_' + fechaSv,
    precondicion: { exists: false },
    data: Object.assign({ tipo: 'dia', metaDia: c.metaDia, metaCorreosDia: c.metaCorreosDia, insumos: c.insumos, agentes: c.agentes }, base),
  }];
  c.agentes.slice(0, 400).forEach(function (a) {
    writes.push({
      collection: KPI_META_COL,
      docId: fechaSv + '_' + kpiMetaClaveCorreo_(a.email),
      precondicion: { exists: false },
      data: Object.assign({ tipo: 'agente', email: a.email, nombre: a.nombre, gestiones: a.gestiones, minutosNoLinea: a.minutosNoLinea, metaDia: c.metaDia, metaAjustadaDia: a.metaAjustadaDia }, base),
    });
  });
  // Commit atómico con precondición exists:false en cada escritura.
  var root = 'projects/' + _siacFsProjectId() + '/databases/' + _siacFsDatabaseId() + '/documents';
  var ws = writes.map(function (w) {
    return {
      update: { name: root + '/' + w.collection + '/' + w.docId, fields: _siacFsToFields_(w.data) },
      currentDocument: { exists: false },
    };
  });
  try {
    siacFsCommit_(ws);
    return 'cerrado';
  } catch (e) {
    if (kpiMetaDoc_(KPI_META_COL, 'dia_' + fechaSv)) return 'ya_cerrado';
    throw e;
  }
}

/** Cierra los días sin registro desde hace KPI_META_LOOKBACK_DIAS hasta ayer. */
function cerrarKpiMetaDiasPendientesCc_() {
  var hoy = kpiMetaHoySv_();
  var desde = kpiMetaSumarDias_(hoy, -KPI_META_LOOKBACK_DIAS);
  var ayer = kpiMetaSumarDias_(hoy, -1);
  var res = { cerrados: [], yaCerrados: 0, errores: [] };
  var fechas = kpiMetaFechas_(desde, ayer);
  for (var i = 0; i < fechas.length; i++) {
    try {
      var r = cerrarKpiMetaDiaCc_(fechas[i], hoy);
      if (r === 'cerrado') res.cerrados.push(fechas[i]);
      else if (r === 'ya_cerrado') res.yaCerrados++;
    } catch (e) {
      res.errores.push(fechas[i] + ': ' + (e && e.message ? e.message : e));
    }
  }
  return res;
}

/** Disparador diario (00:15 SV): cierra el día anterior y cualquier día reciente sin cerrar. */
function cerrarKpiMetaDiariaCcTrigger() {
  var r = cerrarKpiMetaDiasPendientesCc_();
  try {
    r.sheets = exportarKpiMetaCerradaSheets();
  } catch (eSh) {
    r.sheets = { ok: false, message: String(eSh && eSh.message ? eSh.message : eSh) };
  }
  try {
    logAction('INFO', 'cerrarKpiMetaDiariaCcTrigger', JSON.stringify(r));
  } catch (ignore) {}
  return r;
}

/** Manual: cierra el día anterior y los días recientes sin cerrar. Archivo: gas/siac/KpiMetaDiariaCc.js */
function cerrarKpiMetaDiariaAyerCc() {
  var r = cerrarKpiMetaDiasPendientesCc_();
  Logger.log(JSON.stringify(r));
  return r;
}

/** Instala el disparador diario a las 00:15 SV. Archivo: gas/siac/KpiMetaDiariaCc.js */
function instalarTriggerCierreKpiMetaDiariaCc() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'cerrarKpiMetaDiariaCcTrigger') ScriptApp.deleteTrigger(triggers[i]);
  }
  ScriptApp.newTrigger('cerrarKpiMetaDiariaCcTrigger')
    .timeBased()
    .atHour(0)
    .nearMinute(15)
    .everyDays(1)
    .inTimezone('America/El_Salvador')
    .create();
  try {
    logAction('AUDIT', 'instalarTriggerCierreKpiMetaDiariaCc', 'Trigger 00:15 America/El_Salvador');
  } catch (ignore) {}
  return { ok: true, message: 'Trigger instalado: cerrarKpiMetaDiariaCcTrigger · 00:15 SV' };
}

/**
 * Copia a Google Sheets (secundario) los días cerrados de ccKpiMetaDiaria que aún no se copiaron.
 * Hoja SIAC_HIST_KPI_META (dominio KPI_META, rota por capacidad en 08_BACKUP). Solo agrega filas;
 * nunca modifica filas anteriores. Deduplica con un índice en Script Properties (días ya copiados),
 * sin leer la hoja completa.
 */
var KPI_META_SHEETS_HEADERS = [
  'fechaSv',
  'agenteEmail',
  'agenteNombre',
  'metaDia',
  'metaAjustadaDia',
  'metaCorreosDia',
  'gestiones',
  'minutosNoLinea',
  'origen',
  'cerradoTarde',
  'cerradoEn',
  'ventanaDesde',
  'ventanaHasta',
  'fuente',
  'divisor',
  'piso',
];
var KPI_META_SHEETS_PROP_INDICE = 'KPI_META_SHEETS_DIAS_COPIADOS';

function kpiMetaSheetsIndiceLeer_() {
  var raw = PropertiesService.getScriptProperties().getProperty(KPI_META_SHEETS_PROP_INDICE);
  try {
    var o = raw ? JSON.parse(raw) : {};
    return o && typeof o === 'object' ? o : {};
  } catch (e) {
    return {};
  }
}

function kpiMetaSheetsDiasCerrados_() {
  var out = [];
  var res = siacFsRunQuery_({
    from: [{ collectionId: 'ccKpiMetaDiaria' }],
    where: { fieldFilter: { field: { fieldPath: 'tipo' }, op: 'EQUAL', value: { stringValue: 'dia' } } },
  });
  var filas = Array.isArray(res) ? res : [];
  for (var i = 0; i < filas.length; i++) {
    var d = filas[i] && filas[i].document;
    if (d && d.fields) out.push(_siacFsFromFields_(d.fields));
  }
  out.sort(function (a, b) { return String(a.fechaSv).localeCompare(String(b.fechaSv)); });
  return out;
}

function exportarKpiMetaCerradaSheets() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(60 * 1000)) return { ok: false, message: 'Otra copia de meta KPI en curso' };
  try {
    var indice = kpiMetaSheetsIndiceLeer_();
    var dias = kpiMetaSheetsDiasCerrados_();
    var copiados = [];
    var filasTotal = 0;
    for (var i = 0; i < dias.length; i++) {
      var d = dias[i];
      var f = String(d.fechaSv || '');
      if (!f || indice[f]) continue;
      var ins = d.insumos || {};
      var agentes = Array.isArray(d.agentes) ? d.agentes : [];
      var rows = agentes.length
        ? agentes.map(function (a) {
            return [f, a.email || '', a.nombre || '', d.metaDia, a.metaAjustadaDia, d.metaCorreosDia || 0, a.gestiones || 0, a.minutosNoLinea || 0, d.origen || '', d.cerradoTarde === true, d.cerradoEn || '', ins.ventanaDesde || '', ins.ventanaHasta || '', ins.fuente || '', ins.agentesActivos == null ? '' : ins.agentesActivos, ins.pisoGestionesDia == null ? '' : ins.pisoGestionesDia];
          })
        : [[f, '', '(sin colaboradores)', d.metaDia, d.metaDia, d.metaCorreosDia || 0, 0, 0, d.origen || '', d.cerradoTarde === true, d.cerradoEn || '', ins.ventanaDesde || '', ins.ventanaHasta || '', ins.fuente || '', ins.agentesActivos == null ? '' : ins.agentesActivos, ins.pisoGestionesDia == null ? '' : ins.pisoGestionesDia]];
      respaldoSheetsAppend_('KPI_META', 'DATOS', KPI_META_SHEETS_HEADERS, rows);
      indice[f] = new Date().toISOString();
      PropertiesService.getScriptProperties().setProperty(KPI_META_SHEETS_PROP_INDICE, JSON.stringify(indice));
      copiados.push(f);
      filasTotal += rows.length;
    }
    return { ok: true, dias: copiados, filas: filasTotal };
  } finally {
    lock.releaseLock();
  }
}
