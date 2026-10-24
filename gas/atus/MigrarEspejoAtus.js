/**
 * SIAC — Migración única de atusEspejo al formato sin nombre completo.
 * Reescribe CADA documento de atusEspejo (no solo las filas del Sheet) a:
 *   { keyAtus, registrado: true, nombreCorto, actualizadoEn, fuente }
 * y elimina el campo `nombre` (nombre completo) que dejó la versión anterior del sync.
 *
 * Por defecto es dryRun: cuenta y no escribe. No registra nombres en logs ni en el resultado.
 * Se ejecuta con candado de script, por lotes y con cursor (Script Property
 * ATUS_ESPEJO_MIGRA_CURSOR, solo avanza en aplicación sin fallos).
 * Uso desde el editor: migrarEspejoAtusDryRun() → revisar → migrarEspejoAtusAplicar()
 * y repetir Aplicar hasta que `terminado` sea true.
 * @see docs/ventanilla/RUNBOOK-LUNES.md
 */

var MIGRA_ESPEJO_ATUS = {
  COLLECTION: 'atusEspejo',
  CURSOR_PROP: 'ATUS_ESPEJO_MIGRA_CURSOR',
  PAGINA: 300,
  MAX_DOCS_DEFECTO: 3000,
  MAX_MS: 240000,
  CAMPOS: ['keyAtus', 'registrado', 'nombreCorto', 'actualizadoEn', 'fuente'],
};

function migrarEspejoAtusDryRun(opciones) {
  var o = opciones || {};
  o.dryRun = true;
  return migrarEspejoAtus(o);
}

function migrarEspejoAtusAplicar(opciones) {
  var o = opciones || {};
  o.dryRun = false;
  return migrarEspejoAtus(o);
}

/**
 * @param {{dryRun?: boolean, desde?: string, maxDocs?: number}} [opciones]
 *   dryRun: por defecto true. desde: id de documento desde el que seguir (exclusivo).
 *   En aplicación, si no se indica desde se usa el cursor guardado.
 */
function migrarEspejoAtus(opciones) {
  var o = opciones || {};
  var dryRun = o.dryRun !== false;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30 * 1000)) {
    return { success: false, error: 'Otra sincronización o migración ATUS en curso' };
  }
  try {
    return _migrarEspejoAtusCore_(dryRun, o);
  } finally {
    lock.releaseLock();
  }
}

function _migrarEspejoAtusCore_(dryRun, o) {
  try {
    var desde = String(o.desde || '').trim();
    if (!desde && !dryRun) desde = String(getProp(MIGRA_ESPEJO_ATUS.CURSOR_PROP) || '').trim();
    var maxDocs = Number(o.maxDocs || MIGRA_ESPEJO_ATUS.MAX_DOCS_DEFECTO);
    var inicio = new Date().getTime();
    var ahora = fmtDate();

    var res = {
      success: true,
      dryRun: dryRun,
      desde: desde,
      revisados: 0,
      yaMigrados: 0,
      aMigrar: 0,
      migrados: 0,
      sinNombre: 0,
      conflictos: 0,
      fallidos: 0,
      terminado: false,
      siguiente: desde,
    };
    var ultimo = desde;
    var agotado = false;

    while (res.revisados < maxDocs) {
      if (new Date().getTime() - inicio > MIGRA_ESPEJO_ATUS.MAX_MS) break;
      var pagina = _migraEspejoLeerPagina_(ultimo, Math.min(MIGRA_ESPEJO_ATUS.PAGINA, maxDocs - res.revisados));
      if (!pagina.length) {
        agotado = true;
        break;
      }
      var writes = [];
      pagina.forEach(function (d) {
        res.revisados++;
        ultimo = d.id;
        var plan = _migraEspejoPlanDocumento_(d.id, d.data, ahora);
        if (plan.accion === 'ok') {
          res.yaMigrados++;
          return;
        }
        res.aMigrar++;
        if (!plan.data.nombreCorto) res.sinNombre++;
        writes.push({
          collection: MIGRA_ESPEJO_ATUS.COLLECTION,
          docId: d.id,
          data: plan.data,
          precondicion: d.updateTime ? { updateTime: d.updateTime } : undefined,
        });
      });
      if (writes.length && !dryRun) {
        var batch = siacFsBatchSetEstricto(writes);
        res.migrados += batch.count;
        batch.fallidos.forEach(function (f) {
          // 9 = FAILED_PRECONDITION: otro proceso cambió el documento (ya reescrito por el sync).
          if (f.code === 9) res.conflictos++;
          else res.fallidos++;
        });
        if (res.fallidos > 0) break;
      }
    }

    res.terminado = agotado && res.fallidos === 0;
    res.siguiente = res.terminado ? '' : ultimo;
    if (res.fallidos > 0) {
      res.success = false;
      res.error = 'Hubo escrituras fallidas: el cursor no avanza. Revise y repita.';
    } else if (!dryRun) {
      PropertiesService.getScriptProperties().setProperty(
        MIGRA_ESPEJO_ATUS.CURSOR_PROP,
        res.terminado ? '' : ultimo
      );
    }
    Logger.log(
      'Migrar espejo ATUS dryRun=' + dryRun +
        ' revisados=' + res.revisados +
        ' aMigrar=' + res.aMigrar +
        ' migrados=' + res.migrados +
        ' conflictos=' + res.conflictos +
        ' fallidos=' + res.fallidos +
        ' terminado=' + res.terminado
    );
    return res;
  } catch (e) {
    Logger.log('migrarEspejoAtus error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/** Lee una página de atusEspejo ordenada por id de documento, desde `despuesDe` (exclusivo). */
function _migraEspejoLeerPagina_(despuesDe, limite) {
  var q = {
    from: [{ collectionId: MIGRA_ESPEJO_ATUS.COLLECTION }],
    orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
    limit: limite,
  };
  if (despuesDe) {
    q.startAt = {
      values: [
        {
          referenceValue:
            'projects/' + _siacFsProjectId() + '/databases/' + _siacFsDatabaseId() +
            '/documents/' + MIGRA_ESPEJO_ATUS.COLLECTION + '/' + despuesDe,
        },
      ],
      before: false,
    };
  }
  var filas = siacFsRunQuery_(q) || [];
  var out = [];
  filas.forEach(function (f) {
    if (!f || !f.document) return;
    var nombre = String(f.document.name || '');
    out.push({
      id: nombre.substring(nombre.lastIndexOf('/') + 1),
      data: _siacFsFromFields_(f.document.fields || {}),
      updateTime: f.document.updateTime || '',
    });
  });
  return out;
}

/**
 * Decide si un documento ya tiene el formato nuevo. Función pura (sin Firestore).
 * @returns {{accion: 'ok'} | {accion: 'migrar', data: Object}}
 */
function _migraEspejoPlanDocumento_(docId, data, ahora) {
  var d = data || {};
  var claves = Object.keys(d);
  var soloCamposNuevos = claves.every(function (k) {
    return MIGRA_ESPEJO_ATUS.CAMPOS.indexOf(k) >= 0;
  });
  var corto = typeof d.nombreCorto === 'string' ? d.nombreCorto : '';
  if (soloCamposNuevos && d.registrado === true && d.keyAtus === docId && typeof d.nombreCorto === 'string') {
    return { accion: 'ok' };
  }
  if (!corto) corto = _migraEspejoNombreCortoDesdeCompleto_(d.nombre);
  return {
    accion: 'migrar',
    data: {
      keyAtus: docId,
      registrado: true,
      nombreCorto: corto,
      actualizadoEn: ahora,
      fuente: String(d.fuente || 'ATUS_SHEET'),
    },
  };
}

/**
 * Del nombre completo del espejo viejo a «PRIMER-NOMBRE INICIAL.». Igual criterio que
 * partirNombreCompleto del cliente: con 3 o más palabras el apellido empieza en la 2.ª
 * (3 palabras) o en la 3.ª (4 o más).
 */
function _migraEspejoNombreCortoDesdeCompleto_(nombreCompleto) {
  var p = String(nombreCompleto || '')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(function (x) {
      return x;
    });
  if (!p.length) return '';
  var inicioApellido = p.length === 2 ? 1 : p.length === 3 ? 1 : p.length >= 4 ? 2 : -1;
  var corto = inicioApellido > 0 ? p[0] + ' ' + p[inicioApellido].charAt(0) + '.' : p[0];
  return corto.substring(0, 40);
}
