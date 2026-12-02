/**
 * SIAC — ISO 3166-2:SV (departamentos El Salvador).
 * valorExtra DEPARTAMENTO: lat|lng|SV-XX
 * También resuelve geografía atómica (distrito / municipio / departamento).
 */

var REGION_ISO_SV_MAP_ = {
  ahuachapan: 'SV-AH',
  cabanas: 'SV-CA',
  chalatenango: 'SV-CH',
  cuscatlan: 'SV-CU',
  'la libertad': 'SV-LI',
  'la paz': 'SV-PA',
  'la union': 'SV-UN',
  morazan: 'SV-MO',
  'san miguel': 'SV-SM',
  'san salvador': 'SV-SS',
  'san vicente': 'SV-SV',
  'santa ana': 'SV-SA',
  sonsonate: 'SV-SO',
  usulutan: 'SV-US',
};

function _regionIsoFold_(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/á/g, 'a')
    .replace(/é/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó/g, 'o')
    .replace(/ú/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/ü/g, 'u')
    .trim();
}

/** @param {string} departamento */
function regionIsoDeDepartamento_(departamento) {
  var key = _regionIsoFold_(departamento);
  if (!key) return '';
  return REGION_ISO_SV_MAP_[key] || '';
}

/**
 * Separa "DISTRITO, MUNICIPIO, DEPARTAMENTO" (label legacy) en partes.
 * @returns {{ distrito: string, municipio: string, departamento: string }|null}
 */
function _regionIsoParseLabelGeo_(raw) {
  var s = String(raw || '').trim();
  if (!s || s.indexOf(',') < 0) return null;
  var parts = s.split(',').map(function (p) {
    return String(p || '').trim();
  });
  if (parts.length < 3) return null;
  return {
    distrito: parts[0],
    municipio: parts[1],
    departamento: parts.slice(2).join(', ').trim(),
  };
}

/**
 * Resuelve geografía atómica para informe CC.
 * @param {Object} extra
 * @param {Object=} geoMetaById  DIS-* → {distrito,municipio,departamento,regionIso}
 */
function _regionIsoResolverGeo_(extra, geoMetaById) {
  extra = extra || {};
  geoMetaById = geoMetaById || {};

  var geoId = String(extra.geoId || '')
    .trim()
    .toUpperCase();
  var meta = geoId && geoMetaById[geoId] ? geoMetaById[geoId] : null;

  var distrito = String(extra.distrito || '').trim();
  var municipio = String(extra.municipio || '').trim();
  var departamento = String(extra.departamento || '').trim();
  var lugar = String(extra.lugarContacto || '').trim();

  var parsed =
    _regionIsoParseLabelGeo_(distrito) ||
    _regionIsoParseLabelGeo_(lugar) ||
    null;

  if (parsed) {
    if (!distrito || distrito.indexOf(',') >= 0) distrito = parsed.distrito;
    if (!municipio) municipio = parsed.municipio;
    if (!departamento) departamento = parsed.departamento;
  }

  if (meta) {
    if (!distrito || distrito.indexOf(',') >= 0) distrito = meta.distrito || distrito;
    if (!municipio) municipio = meta.municipio || '';
    if (!departamento) departamento = meta.departamento || '';
  }

  var lugarCorto = distrito;
  if (lugarCorto.indexOf(',') >= 0) {
    lugarCorto = (parsed && parsed.distrito) || lugarCorto.split(',')[0].trim();
  }

  var regionIso = String(extra.regionIso || extra.region_iso_code || '')
    .trim()
    .toUpperCase();
  if (!/^SV-[A-Z]{2}$/.test(regionIso)) {
    regionIso =
      (meta && meta.regionIso) ||
      regionIsoDeDepartamento_(departamento) ||
      '';
  }

  return {
    lugarContacto: lugarCorto,
    distrito: lugarCorto,
    municipio: municipio,
    departamento: departamento,
    geoId: geoId || (meta && meta.geoId) || '',
    regionIso: regionIso,
  };
}

/**
 * Resuelve ISO para una gestión CC (datosExtra o geoId vía seed geografía).
 * @param {Object} extra
 * @param {Object=} geoIdToIso  mapa DIS-* → SV-XX
 */
function regionIsoDesdeExtra_(extra, geoIdToIso) {
  extra = extra || {};
  var stored = String(extra.regionIso || extra.region_iso_code || '').trim().toUpperCase();
  if (/^SV-[A-Z]{2}$/.test(stored)) return stored;

  var fromDept = regionIsoDeDepartamento_(extra.departamento || '');
  if (fromDept) return fromDept;

  var geoId = String(extra.geoId || '')
    .trim()
    .toUpperCase();
  if (geoId && geoIdToIso && geoIdToIso[geoId]) return geoIdToIso[geoId];

  var parsed =
    _regionIsoParseLabelGeo_(extra.distrito) ||
    _regionIsoParseLabelGeo_(extra.lugarContacto);
  if (parsed) return regionIsoDeDepartamento_(parsed.departamento);

  return '';
}

/** Mapa geoId (DIS-*) → region ISO desde GeografiaData. */
function _regionIsoMapaDesdeGeoSeed_() {
  var map = {};
  var meta = _regionIsoMetaDesdeGeoSeed_();
  for (var id in meta) {
    if (meta[id] && meta[id].regionIso) map[id] = meta[id].regionIso;
  }
  return map;
}

/**
 * Mapa geoId → { distrito, municipio, departamento, regionIso }.
 */
function _regionIsoMetaDesdeGeoSeed_() {
  var map = {};
  if (typeof siacGeografiaSeedRows_ !== 'function') return map;
  var rows = siacGeografiaSeedRows_();
  for (var i = 0; i < rows.length; i++) {
    var g = rows[i];
    var tipo = String(g.tipo || '').toUpperCase();
    if (tipo !== 'DISTRITO' || !g.id) continue;
    var iso =
      g.regionIso ||
      regionIsoDeDepartamento_(g.departamento || '');
    map[String(g.id).toUpperCase()] = {
      geoId: String(g.id).toUpperCase(),
      distrito: g.distrito || g.label || '',
      municipio: g.municipio || '',
      departamento: g.departamento || '',
      regionIso: iso || '',
    };
  }
  return map;
}
