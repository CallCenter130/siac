/** Catálogos CRM 130 — F2.2d escritorio nativo (captura + buzones) */

export const CC_CANALES_LLAMADA = [
  'LLAMADA ENTRANTE',
  'LLAMADA SALIENTE',
  'CORREO DE VOZ',
] as const

/** Tab Buzones: correos (buzones Gmail) o redes sociales. */
export const CC_CANALES_BUZONES = ['CORREOS', 'REDES SOCIALES'] as const

export const CC_CANALES = [
  ...CC_CANALES_LLAMADA,
  ...CC_CANALES_BUZONES,
  'EMAIL',
  'PRESENCIAL',
] as const

/**
 * Subcanal cuando canal = REDES SOCIALES.
 * OTRAS → campo libre `subcanalOtro`.
 */
export const CC_SUBCANALES_DIGITALES = [
  'INSTAGRAM',
  'FACEBOOK',
  'MESSENGER',
  'WEB SITE',
  'TIK TOK',
  'X',
  'OTRAS',
] as const

/** Subcanal cuando canal = CORREOS (buzones Gmail CRM). */
export const CC_BUZONES_MEDIOS = [
  'ASESORIALABORAL@MTPS.GOB.SV',
  'BUZON.SUGERENCIAS@MTPS.GOB.SV',
] as const

export const CC_TIPOS_SERVICIO = [
  'ASESORIA',
  'SOLICITUD DE INSPECCION',
  'CONMUTADOR',
  'BUZON DE QUEJAS',
  'SOLICITUD DE TRAMITE',
  'CENTROS DE RECREACION',
  'ALCALDIA MUNICIPAL',
] as const

export const CC_ESTADOS = ['CERRADA', 'ABIERTA', 'EN_PROCESO', 'DERIVADA_PRESENCIAL'] as const

export const CC_PRIORIDADES = ['NORMAL', 'URGENTE'] as const

export const CC_OPCIONES_CONMUTADOR = [
  'TRANSFERENCIA INTERNA',
  'INFORMACION GENERAL',
  'NO CONTESTA',
  'NUMERO EQUIVOCADO',
  'OTRO',
] as const

/** Centros de recreación (fallback CRM; fuente: listasMaestras CENTRORECRE). */
export const CC_CENTROS_RECREACION = [
  'CENTRO DE RECREACION LOS PLANES DE RENDEROS',
  'CENTRO DE RECREACION COSTA DEL SOL',
  'CENTRO DE RECREACION EL BOQUERON',
  'OTRO / CONSULTAR',
] as const

/** Inspección — personería (fallback; fuente: listasMaestras PERSONERIA). */
export const CC_PERSONERIA = [
  { value: 'NATURAL', label: 'NATURAL' },
  { value: 'JURÍDICA', label: 'JURÍDICA' },
] as const

/** Lugar denunciado (fallback; fuente: LUGARDENUNCIA). */
export const CC_LUGAR_DENUNCIADO = [
  { value: 'CASA MATRIZ', label: 'CASA MATRIZ' },
  { value: 'SUCURSAL', label: 'SUCURSAL' },
] as const

/** Sectores económicos (fallback; fuente: SECTORECONOMICO). */
export const CC_SECTORES_ECONOMICOS = [
  'AGROPECUARIO',
  'INDUSTRIA',
  'COMERCIO',
  'SERVICIOS',
  'CONSTRUCCION',
  'TRANSPORTE',
  'FINANCIERO',
  'EDUCACION',
  'SALUD',
  'OTRO',
] as const

/** Clasificación empresa (fallback; fuente: CLASIFICACIONEMP). */
export const CC_CLASIFICACION_EMP = [
  { value: 'Emprendimiento', label: 'Emprendimiento' },
  {
    value: 'Microempresa: Hasta 10 trabajadores',
    label: 'Microempresa: Hasta 10 trabajadores',
  },
  {
    value: 'Pequeña empresa: Entre 11 y 49 trabajadores',
    label: 'Pequeña empresa: Entre 11 y 49 trabajadores',
  },
  {
    value: 'Mediana empresa: Entre 50 y 249 trabajadores',
    label: 'Mediana empresa: Entre 50 y 249 trabajadores',
  },
  {
    value: 'Gran empresa: 250 o más trabajadores',
    label: 'Gran empresa: 250 o más trabajadores',
  },
] as const

/** Códigos de categoría en Mantenimiento → Listas (alineados a CRM BaseLista). */
export const CC_CAT_PERSONERIA = 'PERSONERIA'
export const CC_CAT_LUGAR_DENUNCIA = 'LUGARDENUNCIA'
export const CC_CAT_SECTOR = 'SECTORECONOMICO'
export const CC_CAT_CLASIFICACION = 'CLASIFICACIONEMP'
/** Centros de recreación — tipo servicio CENTROS DE RECREACION (Dirección DA). */
export const CC_CAT_CENTRO_RECRE = 'CENTRORECRE'
/** Geografía SV (reforma 2023) — Sheet GEOGRAFIA / menú seedGeografiaSv. */
export const CC_CAT_DEPARTAMENTO = 'DEPARTAMENTO'
export const CC_CAT_MUNICIPIO = 'MUNICIPIO'
export const CC_CAT_DISTRITO = 'DISTRITO'
/** Países ISO — codLista = country_code NumLookup; lista = nombre ES. */
export const CC_CAT_PAIS = 'LIST_PAIS'
/** Correo RNCAM — solicitud de información alcaldía municipal. */
export const CC_CORREO_RNCAM = 'rncam@mtps.gob.sv'
/** Buzón de quejas — sedes MTPS (14 oficinas). */
export const CC_CAT_SEDE = 'SEDE'
/** Buzón de quejas — dirección denunciada (fallback: LIST_DIREC). */
export const CC_CAT_DIRECCION_DENUNCIADA = 'DIRECCION_DENUNCIADA'
/** Buzón de quejas — motivo de la queja (obligatorio; editable en Mantenimiento → Listas). */
export const CC_CAT_MOTIVO_QUEJA = 'MOTIVO_QUEJA'
/** Empleadores / patronos unificados para typeahead de inspección. */
export const CC_CAT_EMPRESA = 'LIST_EMPRESA'

export function esPersoneriaNatural(personeria: string): boolean {
  return personeria.trim().toUpperCase().includes('NATURAL')
}

export function labelIdPatrono(personeria: string, requerido = true): string {
  const base = esPersoneriaNatural(personeria) ? 'ID patrono (DUI)' : 'ID patrono (NIT)'
  return requerido ? `${base} *` : `${base} (opcional)`
}

export function labelNombrePatrono(personeria: string): string {
  return esPersoneriaNatural(personeria)
    ? 'Nombre del propietario *'
    : 'Nombre del patrono / razón social *'
}

/**
 * Distritos / municipios SV (operativo CC).
 * Fuente operativa completa: hoja Geografia del CRM → publicar a listasMaestras.
 */
export const CC_DISTRITOS = [
  'AHUACHAPAN / AH',
  'APANECA / AH',
  'ATIQUIZAYA / AH',
  'CONCEPCION DE ATACO / AH',
  'SAN FRANCISCO MENENDEZ / AH',
  'TACUBA / AH',
  'SENSUNTEPEQUE / CA',
  'ILOBASCO / CA',
  'CHALATENANGO / CH',
  'NUEVA CONCEPCION / CH',
  'LA PALMA / CH',
  'COJUTEPEQUE / CU',
  'SUCHITOTO / CU',
  'SANTA CRUZ MICHAPA / CU',
  'SANTA ANA / SA',
  'CHALCHUAPA / SA',
  'METAPAN / SA',
  'TEXISTEPEQUE / SA',
  'EL CONGO / SA',
  'SONSONATE / SO',
  'ACAJUTLA / SO',
  'IZALCO / SO',
  'NAHUIZALCO / SO',
  'ARMENIA / SO',
  'SAN SALVADOR / SS',
  'SOYAPANGO / SS',
  'MEJICANOS / SS',
  'DELGADO / SS',
  'ILOPANGO / SS',
  'TONACATEPEQUE / SS',
  'APOPA / SS',
  'NEJAPA / SS',
  'AYUTUXTEPEQUE / SS',
  'CUSCATANCINGO / SS',
  'SAN MARCOS / SS',
  'SANTO TOMAS / SS',
  'SANTIAGO TEXACUANGOS / SS',
  'PAZ / SS',
  'CIUDAD DELGADO / SS',
  'ANTIGUO CUSCATLAN / LL',
  'SANTA TECLA / LL',
  'COLON / LL',
  'QUEZALTEPEQUE / LL',
  'OPICO / LL',
  'ZARAGOZA / LL',
  'LA LIBERTAD / LL',
  'HUIZUCAR / LL',
  'NUEVO CUSCATLAN / LL',
  'ZACATECOLUCA / PZ',
  'SANTIAGO NONUALCO / PZ',
  'SAN JUAN NONUALCO / PZ',
  'OLOCUILTA / PZ',
  'SAN PEDRO MASAHUAT / PZ',
  'SAN VICENTE / SV',
  'TECOLUCA / SV',
  'APASTEPEQUE / SV',
  'USULUTAN / US',
  'BERLIN / US',
  'SANTIAGO DE MARIA / US',
  'JUCUAPA / US',
  'PUERTO EL TRIUNFO / US',
  'SAN MIGUEL / SM',
  'CHINAMECA / SM',
  'CIUDAD BARRIOS / SM',
  'MONCAGUA / SM',
  'EL TRANSITO / SM',
  'MORAZAN / MO',
  'SAN FRANCISCO GOTERA / MO',
  'OSICALA / MO',
  'LA UNION / LU',
  'SANTA ROSA DE LIMA / LU',
  'CONCHAGUA / LU',
  'INTERNACIONAL o N/A',
] as const

export type CcPanelSeccion =
  | 'asesoria'
  | 'inspeccion'
  | 'conmutador'
  | 'centroRecre'
  | 'alcaldia'
  | 'quejas'
  | 'sinPanel'

export function panelParaTipoServicio(tipo: string): CcPanelSeccion {
  const t = tipo.trim().toUpperCase()
  if (t === 'ASESORIA' || t === 'SOLICITUD DE TRAMITE') return 'asesoria'
  if (t === 'SOLICITUD DE INSPECCION') return 'inspeccion'
  if (t === 'CONMUTADOR') return 'conmutador'
  if (t === 'CENTROS DE RECREACION') return 'centroRecre'
  if (t === 'ALCALDIA MUNICIPAL') return 'alcaldia'
  if (t === 'BUZON DE QUEJAS') return 'quejas'
  return 'sinPanel'
}

export function esCanalLlamada(canal: string): boolean {
  const c = canal.trim().toUpperCase()
  return (
    c === 'LLAMADA ENTRANTE' ||
    c === 'LLAMADA SALIENTE' ||
    c === 'CORREO DE VOZ'
  )
}

export function esCanalDigital(canal: string): boolean {
  const c = canal.trim().toUpperCase()
  return (
    c === 'CORREOS' ||
    c === 'REDES SOCIALES' ||
    c === 'EMAIL' ||
    c === 'MEDIOS DIGITALES'
  )
}

export function esCanalCorreos(canal: string): boolean {
  const c = canal.trim().toUpperCase()
  return c === 'CORREOS' || c === 'EMAIL' || c === 'MEDIOS DIGITALES'
}

export function esCanalRedes(canal: string): boolean {
  return canal.trim().toUpperCase() === 'REDES SOCIALES'
}

/** Requiere subcanal (buzón Gmail o red social). */
export function requiereSubcanalMedios(canal: string): boolean {
  return esCanalCorreos(canal) || esCanalRedes(canal)
}

export type CcCanal = (typeof CC_CANALES)[number]
export type CcTipoServicio = (typeof CC_TIPOS_SERVICIO)[number]
export type CcEstado = (typeof CC_ESTADOS)[number]
export type CcPrioridad = (typeof CC_PRIORIDADES)[number]
export type CcDistrito = (typeof CC_DISTRITOS)[number]
