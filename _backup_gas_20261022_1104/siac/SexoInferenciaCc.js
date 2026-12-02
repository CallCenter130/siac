/**
 * SIAC — Inferencia de sexo para gestiones Call Center (informes Drive).
 * Orden: explícito → ficha ciudadano → NO CONTESTA/anónimo → nombre → correo → comentarios.
 * No inventa sexo en NO CONTESTA / anónimo (van a sinDato, no son “huérfanos”).
 */

/** @returns {{ label: string, fuente: string }} label HOMBRE|MUJER|'' ; fuente código */
function _sexoCcResolver_(g, civ) {
  g = g || {};
  civ = civ || {};
  var extra = g.datosExtra || {};
  var sec = extra.seccionServicio || g.seccionServicio || {};
  var du = sec.datosUsuario || extra.datosUsuario || {};

  var noContesta = _sexoCcEsNoContesta_(g, sec, extra);
  var anonimo =
    noContesta ||
    extra.anonimo === true ||
    _sexoCcEsAnonimoTexto_(extra.contactoNombres) ||
    _sexoCcEsAnonimoTexto_(extra.contactoNombre) ||
    _sexoCcEsAnonimoTexto_(du.nombre);

  // 1) Campo explícito en gestión / denunciante
  var exp = _gestCcDriveEtiquetaSexo_(
    g.sexo || extra.sexo || sec.sexo || du.sexo || ''
  );
  if (exp === 'HOMBRE' || exp === 'MUJER') {
    if (noContesta) {
      // NO CONTESTA no debió llevar sexo; no forzar H/M en informe
      return { label: '', fuente: 'NO_CONTESTA' };
    }
    return { label: exp, fuente: 'EXPLICITO' };
  }

  // 2) Ficha ciudadano
  var civS = _gestCcDriveEtiquetaSexo_(civ.sexo || '');
  if ((civS === 'HOMBRE' || civS === 'MUJER') && !noContesta && !anonimo) {
    return { label: civS, fuente: 'CIUDADANO' };
  }

  // 3) Sin contacto real
  if (noContesta) return { label: '', fuente: 'NO_CONTESTA' };
  if (anonimo) return { label: '', fuente: 'ANONIMO' };

  var nombre = String(
    extra.contactoNombre ||
      [extra.contactoNombres, extra.contactoApellidos].filter(Boolean).join(' ') ||
      civ.nombre ||
      du.nombre ||
      ''
  ).trim();

  // 4) Nombre de pila
  var fromNom = _sexoCcDesdeNombre_(nombre);
  if (fromNom) return { label: fromNom, fuente: 'NOMBRE' };

  // 5) Correo (local-part)
  var correo = String(
    extra.correoUsuario || du.correo || civ.correo || g.correo || ''
  ).trim();
  var fromMail = _sexoCcDesdeCorreo_(correo);
  if (fromMail) return { label: fromMail, fuente: 'CORREO' };

  // 6) Comentarios / respuesta
  var texto =
    String(g.comentarioUsuario || extra.comentarioUsuario || '') +
    ' ' +
    String(g.respuestaColaborador || extra.respuestaColaborador || '') +
    ' ' +
    String(sec.detalle || '');
  var fromCom = _sexoCcDesdeComentario_(texto);
  if (fromCom) return { label: fromCom, fuente: 'COMENTARIO' };

  return { label: '', fuente: 'HUERFANO' };
}

function _sexoCcEsNoContesta_(g, sec, extra) {
  var tipo = String(g.tipoServicio || g.tramiteCod || '')
    .trim()
    .toUpperCase();
  var llamada = String((sec && sec.tipoLlamada) || '')
    .trim()
    .toUpperCase();
  if (tipo === 'CONMUTADOR' && llamada === 'NO CONTESTA') return true;
  var com = String(g.comentarioUsuario || (extra && extra.comentarioUsuario) || '')
    .toUpperCase();
  if (com.indexOf('NO CONTESTA') >= 0 && tipo === 'CONMUTADOR') return true;
  return false;
}

function _sexoCcEsAnonimoTexto_(s) {
  var t = String(s || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return t === 'ANONIMO' || t.indexOf('ANONIMO') === 0;
}

function _sexoCcFold_(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function _sexoCcPrimerNombre_(nombreCompleto) {
  var f = _sexoCcFold_(nombreCompleto);
  if (!f) return '';
  var parts = f.split(' ');
  // Saltar títulos
  var skip = { DON: 1, DONA: 1, SR: 1, SRA: 1, SRTA: 1, DR: 1, DRA: 1, LIC: 1 };
  for (var i = 0; i < parts.length; i++) {
    if (!skip[parts[i]] && parts[i].length > 1) return parts[i];
  }
  return parts[0] || '';
}

/** Listas cortas SV / latinas frecuentes + heurística -A. */
function _sexoCcDesdeNombre_(nombreCompleto) {
  var n = _sexoCcPrimerNombre_(nombreCompleto);
  if (!n || n === 'ANONIMO' || n === 'CONTACTO') return '';

  var hombres = {
    JOSE: 1,
    JUAN: 1,
    CARLOS: 1,
    LUIS: 1,
    JORGE: 1,
    MIGUEL: 1,
    PEDRO: 1,
    FRANCISCO: 1,
    ANTONIO: 1,
    MANUEL: 1,
    RICARDO: 1,
    ROBERTO: 1,
    DAVID: 1,
    DANIEL: 1,
    DIEGO: 1,
    ANDRES: 1,
    ALEJANDRO: 1,
    FERNANDO: 1,
    EDUARDO: 1,
    RAFAEL: 1,
    OSCAR: 1,
    HECTOR: 1,
    VICTOR: 1,
    MARIO: 1,
    SERGIO: 1,
    ALBERTO: 1,
    ENRIQUE: 1,
    GUILLERMO: 1,
    RODRIGO: 1,
    JULIO: 1,
    CESAR: 1,
    IVAN: 1,
    KEVIN: 1,
    BRYAN: 1,
    JONATHAN: 1,
    CHRISTIAN: 1,
    CRISTIAN: 1,
    JAVIER: 1,
    PABLO: 1,
    SAMUEL: 1,
    MAURICIO: 1,
    ERNESTO: 1,
    ARTURO: 1,
    RAMON: 1,
    ALFREDO: 1,
    FELIPE: 1,
    GABRIEL: 1,
    JOAQUIN: 1,
    NELSON: 1,
    WILFREDO: 1,
    WILLIAM: 1,
    HENRY: 1,
    ALEX: 1,
    ALEXIS: 1,
    JOSUE: 1,
    ELIAS: 1,
    ISAAC: 1,
    NOE: 1,
    SAUL: 1,
    TOMAS: 1,
    MATIAS: 1,
    NICOLAS: 1,
    SEBASTIAN: 1,
    EMILIO: 1,
    ADOLFO: 1,
    ARMANDO: 1,
    GERARDO: 1,
    HUGO: 1,
    ISMAEL: 1,
    JAIME: 1,
    MARCOS: 1,
    MARTIN: 1,
    RAUL: 1,
    RUBEN: 1,
    SALVADOR: 1,
    VICENTE: 1,
    XAVIER: 1,
    YOSHI: 1,
  };
  var mujeres = {
    MARIA: 1,
    ANA: 1,
    CARMEN: 1,
    ROSA: 1,
    LUCIA: 1,
    LAURA: 1,
    PATRICIA: 1,
    SANDRA: 1,
    CLAUDIA: 1,
    ELENA: 1,
    SOFIA: 1,
    ISABEL: 1,
    MARTA: 1,
    TERESA: 1,
    GLORIA: 1,
    BEATRIZ: 1,
    ADRIANA: 1,
    ALEJANDRA: 1,
    ANDREA: 1,
    ANGELA: 1,
    CAROLINA: 1,
    CATALINA: 1,
    CECILIA: 1,
    CRISTINA: 1,
    DANIELA: 1,
    DIANA: 1,
    ELIZABETH: 1,
    EVELYN: 1,
    FERNANDA: 1,
    GABRIELA: 1,
    GRACIELA: 1,
    IRMA: 1,
    JACKELINE: 1,
    JESSICA: 1,
    JIMENA: 1,
    KARLA: 1,
    KATHERINE: 1,
    LILIAN: 1,
    LORENA: 1,
    MAGALY: 1,
    MARGARITA: 1,
    MARINA: 1,
    MERCEDES: 1,
    MIRIAM: 1,
    MONICA: 1,
    NANCY: 1,
    NATALIA: 1,
    NORMA: 1,
    OLGA: 1,
    PAOLA: 1,
    PAULA: 1,
    REBECA: 1,
    ROXANA: 1,
    SILVIA: 1,
    SUSANA: 1,
    VALERIA: 1,
    VANESSA: 1,
    VERONICA: 1,
    VIRGINIA: 1,
    XIOMARA: 1,
    YESENIA: 1,
    YOLANDA: 1,
    BLANCA: 1,
    DOLORES: 1,
    ESPERANZA: 1,
    GUADALUPE: 1,
    JUANA: 1,
    LUZ: 1,
    PILAR: 1,
    RUTH: 1,
    SARA: 1,
    STEFANY: 1,
    STEPHANIE: 1,
  };

  if (hombres[n]) return 'HOMBRE';
  if (mujeres[n]) return 'MUJER';

  // Compuestos JOSE MARIA → hombre; MARIA JOSE → mujer (primer token ya evaluado)
  // Heurística: termina en A y longitud >= 4 → mujer (salvo excepciones)
  var excepcionA = {
    JOSHUA: 1,
    NICOLA: 1,
    ELIA: 1,
    ELIAS: 1,
    MESIAS: 1,
    TOMAS: 1,
    MATIAS: 1,
    LUKAS: 1,
    JONAS: 1,
    ANIAS: 1,
    BARNABAS: 1,
  };
  if (n.charAt(n.length - 1) === 'A' && n.length >= 4 && !excepcionA[n]) {
    return 'MUJER';
  }
  if (n.charAt(n.length - 1) === 'O' && n.length >= 4) {
    return 'HOMBRE';
  }
  return '';
}

function _sexoCcDesdeCorreo_(correo) {
  var local = String(correo || '')
    .split('@')[0] || '';
  local = local.replace(/[._\-+0-9]+/g, ' ');
  var fold = _sexoCcFold_(local);
  if (!fold) return '';
  var parts = fold.split(' ');
  for (var i = 0; i < parts.length; i++) {
    if (parts[i].length < 3) continue;
    var hit = _sexoCcDesdeNombre_(parts[i]);
    if (hit) return hit;
  }
  return '';
}

function _sexoCcDesdeComentario_(texto) {
  var t = _sexoCcFold_(texto);
  if (!t || t.length < 8) return '';

  // Pistas explícitas
  if (
    /\b(SENORA|SRA|SRTA|DONA|LA USUARIA|LA CIUDADANA|LA TRABAJADORA|ELLA\b|FEMENIN)/.test(
      t
    )
  ) {
    return 'MUJER';
  }
  if (
    /\b(SENOR\b|SR\b|DON\b|EL USUARIO|EL CIUDADANO|EL TRABAJADOR|EL PATRONO|EL\b|MASCULIN)/.test(
      t
    )
  ) {
    // "EL" solo es débil; exigir más contexto
    if (
      /\b(SENOR\b|SR\b|DON\b|USUARIO|CIUDADANO|TRABAJADOR|PATRONO|MASCULIN)/.test(t)
    ) {
      return 'HOMBRE';
    }
  }

  // "llama la sra X" / "habla el sr Y"
  var mSra = t.match(/\b(?:SRA|SRTA|DONA|SENORA)\s+([A-Z]{3,})/);
  if (mSra) {
    var fs = _sexoCcDesdeNombre_(mSra[1]);
    if (fs) return fs;
    return 'MUJER';
  }
  var mSr = t.match(/\b(?:SR|DON|SENOR)\s+([A-Z]{3,})/);
  if (mSr) {
    var fh = _sexoCcDesdeNombre_(mSr[1]);
    if (fh) return fh;
    return 'HOMBRE';
  }

  return '';
}
