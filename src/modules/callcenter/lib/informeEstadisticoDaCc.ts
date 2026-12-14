/**
 * Informe estadístico DA — Call Center (cuadros 1–5, H/M).
 * Fuente: filas estilo DB_DatosCCSIAC / gestiones origen CALLCENTER.
 */

export type SexoHm = 'HOMBRE' | 'MUJER' | ''

export type FilaDatosCcDa = {
  canal?: string
  tipoServicio?: string
  motivos?: string
  sexo?: string
  sectorEmpresa?: string
  clasificacionEmpresa?: string
  tipoLlamada?: string
}

export type ConteoHm = { hombres: number; mujeres: number; sinDato: number }

export type IndicadorDa = {
  n: number
  etiqueta: string
  seccion: string
  esTotal?: boolean
}

export type FilaEficienciaCc = {
  mes: number
  mesNombre: string
  completadas: number
  total: number
  eficiencia: number
  /** Días del mes con datos en tbl_transacciones (GAS nuevo). */
  diasConDatos?: number
  diasMes?: number
}

export type InformeEstadisticoDa = {
  anio: number
  mes: number
  mesNombre: string
  oficina: string
  indicadores: Array<IndicadorDa & ConteoHm & { total: number }>
  filasUsadas: number
  /** Cuadro Eficiencia (tbl_transacciones); solo si el generador lo aporta (GAS/SICAP). */
  eficiencia?: {
    ok: boolean
    message?: string
    filas: FilaEficienciaCc[]
    total: { completadas: number; total: number; eficiencia: number }
    mes?: FilaEficienciaCc & { ok?: boolean; message?: string }
  }
  /** Eficiencia del mes del informe (debajo del año en Excel / pantalla). */
  eficienciaMes?: FilaEficienciaCc & {
    ok: boolean
    message?: string
    /** Rango del mes calendario usado (día 1 al último día). */
    desde?: string
    hasta?: string
    primerDia?: string
    ultimoDia?: string
  }
}

const MES_NOMBRES = [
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
]

/** Catálogo fijo del Excel DA (typos oficiales conservados). */
export const INDICADORES_DA: IndicadorDa[] = [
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
  {
    n: 29,
    seccion: 'Cuadro 2. Asesorías',
    etiqueta: 'Total de asesorías atendidas por medio del Call Center',
    esTotal: true,
  },
  { n: 30, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Agricultura' },
  { n: 31, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Industria' },
  { n: 32, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Comercio' },
  { n: 33, seccion: 'Cuadro 3. Solicitud de Inspección por sector económico', etiqueta: 'Servicios' },
  {
    n: 34,
    seccion: 'Cuadro 3. Solicitud de Inspección por sector económico',
    etiqueta: 'Total de solicitudes de inspección por sector económico',
    esTotal: true,
  },
  {
    n: 35,
    seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño',
    etiqueta: 'Emprendedurismo',
  },
  {
    n: 36,
    seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño',
    etiqueta: 'Microempresa (Hasta 10 trabajadores)',
  },
  {
    n: 37,
    seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño',
    etiqueta: 'Pequeña empresa (Entre 11 y 50 trabajadores)',
  },
  {
    n: 38,
    seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño',
    etiqueta: 'Mediana empresa (Entre 51 y 100 trabajadores)',
  },
  {
    n: 39,
    seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño',
    etiqueta: 'Gran empresa (Más de 100 trabajadores)',
  },
  {
    n: 40,
    seccion: 'Cuadro 4. Solicitudes de Inspección Clasificación / Tamaño',
    etiqueta: 'Total de solicitudes de inspección por tamañano de empresa',
    esTotal: true,
  },
  { n: 41, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Accidete de Trabajo' },
  {
    n: 42,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Ley General de Prevensión de Riesgo',
  },
  {
    n: 43,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Seguridad e Higiene Ocupacional',
  },
  {
    n: 44,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Programa de Gestión de Prevención de Riesgos',
  },
  {
    n: 45,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Acreditación de Peritos evaluadores en Seguridad Ocupacional',
  },
  { n: 46, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Comités SSO' },
  {
    n: 47,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Protocolo de bioseguridad',
  },
  {
    n: 48,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Equipo de Protección personal',
  },
  { n: 49, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Acoso laboral' },
  { n: 50, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Acosos sexual' },
  { n: 51, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Adeudo de salarios' },
  { n: 52, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Aguinaldo' },
  { n: 53, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Cotización AFP' },
  { n: 54, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Afiliación ISSS' },
  { n: 55, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Propinas' },
  { n: 56, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Mujeres embarazadas' },
  { n: 57, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Lactancia' },
  {
    n: 58,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Subsidio por incapacidad',
  },
  { n: 59, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Trabajo infantil' },
  { n: 60, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Riesgos psicosocial' },
  { n: 61, seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos', etiqueta: 'Otras causas' },
  {
    n: 62,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Total de solicitudes de inspección de trabajo',
    esTotal: true,
  },
  {
    n: 63,
    seccion: 'Cuadro 5. Solicitudes de inspección desagregada por motivos',
    etiqueta: 'Quejas sobre procedimientos o tratos a los usuarios',
  },
]

function fold(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function etiquetaSexoDa(raw: string | undefined): SexoHm {
  const f = fold(String(raw || ''))
  if (!f) return ''
  if (f === 'H' || f === 'MASCULINO' || f === 'HOMBRE' || f.startsWith('HOMB')) return 'HOMBRE'
  if (f === 'M' || f === 'FEMENINO' || f === 'MUJER' || f.startsWith('MUJ')) return 'MUJER'
  return ''
}

function vacioHm(): ConteoHm {
  return { hombres: 0, mujeres: 0, sinDato: 0 }
}

function bump(c: ConteoHm, sexo: SexoHm): void {
  if (sexo === 'HOMBRE') c.hombres++
  else if (sexo === 'MUJER') c.mujeres++
  else c.sinDato++
}

/**
 * Reparte sinDato entre H y M (mitad/mitad; el impar va a Mujeres)
 * para que H+M = total en auditoría línea y columna.
 */
export function distribuirSinDatoHm(c: ConteoHm): ConteoHm {
  const s = Math.max(0, Number(c.sinDato) || 0)
  if (!s) return { hombres: c.hombres, mujeres: c.mujeres, sinDato: 0 }
  const aH = Math.floor(s / 2)
  const aM = s - aH
  return {
    hombres: c.hombres + aH,
    mujeres: c.mujeres + aM,
    sinDato: 0,
  }
}

function partirMotivos(raw: string | undefined): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of String(raw || '').split('|')) {
    const n = part.replace(/\s+/g, ' ').trim()
    if (!n) continue
    const k = fold(n)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(n)
  }
  return out
}

function esTipoInspeccionMotivo(nombre: string): boolean {
  const f = fold(nombre)
  if (f.includes('DENUNCIA') && f.includes('ANONIM')) return true
  if (f.includes('INSPECCION ESPECIAL')) return true
  if (f.includes('SOLICITUD DE INSPECCION ESPECIAL')) return true
  return false
}

function mapCanalGestion(canal: string): 'llamadas' | 'correos' | 'grabaciones' | '' {
  const f = fold(canal)
  if (!f) return ''
  if (f.includes('GRABACION') || f.includes('VOICEMAIL') || f.includes('CORREO DE VOZ')) {
    return 'grabaciones'
  }
  if (f.includes('LLAMADA') || f.includes('TELEFON')) {
    return 'llamadas'
  }
  if (f.includes('CORREO') || f === 'EMAIL' || f.includes('BUZON') || f.includes('REDES')) {
    return 'correos'
  }
  return ''
}

/** Motivo asesoría → etiqueta DA (n 6–28). */
export function mapMotivoAsesoriaDa(raw: string): string {
  const f = fold(raw)
  if (!f) return 'Otras asesorías'
  const rules: Array<[RegExp, string]> = [
    [/LEY AMOR|CRECER JUNTOS|CONVERTIDO EN ALIMENTO/, 'Asesoría Ley Amor Convertido en Alimento y Crecer Juntos'],
    [/SINDICATO/, 'Asesoría a sindicatos'],
    [/CENTRO.?S? DE RECRE|RECREACION/, 'Asesoría para uso de Centros de Recreación'],
    [/COMITE.?S?\s*SSO|COMITES SSO|COMITE.*SEGURIDAD/, 'Asesoría para Comité SSO'],
    [/DERECHO.?S?\s*LABORAL/, 'Asesoría sobre derechos laborales'],
    [/ACCIDENTE.?S? LABORAL/, 'Asesoría por accidentes laborales'],
    [/ADEUDO.*SALARIO|SALARIO.*ADEUDO|SUELDO.*ADEUDO/, 'Asesoría por adeudo de salarios'],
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
    [/INDEMNIZACION|CALCULO DE PRESTACION/, 'Asesoría sobre cálculo de indemnización'],
    [/DESCUENTO.?S? ILEGAL/, 'Asesoría sobre descuentos Ilegales'],
    [/HORA.?S? EXTRA/, 'Asesoría sobre horas extras'],
    [/COTIZACION AFP|CUOTA.?S? AFP|\bAFP\b/, 'Asesorías por cotización AFP'],
  ]
  for (const [re, lab] of rules) {
    if (re.test(f)) return lab
  }
  return 'Otras asesorías'
}

export function mapSectorDa(raw: string): string {
  const f = fold(raw)
  // Vacío u otro → Servicios (toda inspección debe caer en una fila del cuadro 3).
  if (!f) return 'Servicios'
  if (/AGRICULTURA|AGROPECUARI|AGRO\b|GANADER|PESCA|SILVICULT/.test(f)) return 'Agricultura'
  if (/COMERCIO|COMERCIAL|VENTA|MAYORISTA|MINORISTA|RETAIL/.test(f)) return 'Comercio'
  if (/INDUSTRIA|MANUFACTUR|FABRIC|CONSTRUCC|MINER|EXTRACTIV|ENERGIA|ELECTRIC/.test(f)) {
    return 'Industria'
  }
  return 'Servicios'
}

export function mapClasificacionDa(raw: string): string {
  const f = fold(raw)
  // Vacío / no mapeado → Emprendedurismo (residual; cuadro 4 debe cuadrar 35–39 = 40).
  if (!f) return 'Emprendedurismo'
  if (/EMPRENDED/.test(f)) return 'Emprendedurismo'
  if (/GRAN EMPR|GRAN EMPESA|MAS DE 100|MÁS DE 100|250/.test(f)) {
    return 'Gran empresa (Más de 100 trabajadores)'
  }
  if (/MEDIANA|51 Y 100|ENTRE 51|50 Y 249|ENTRE 50/.test(f)) {
    return 'Mediana empresa (Entre 51 y 100 trabajadores)'
  }
  if (/MICRO|HASTA 10/.test(f)) return 'Microempresa (Hasta 10 trabajadores)'
  if (/PEQUEN|11 Y 50|11 Y 49|ENTRE 11/.test(f)) {
    return 'Pequeña empresa (Entre 11 y 50 trabajadores)'
  }
  return 'Emprendedurismo'
}

export function mapMotivoInspeccionDa(raw: string): string {
  const f = fold(raw)
  if (!f) return 'Otras causas'
  const rules: Array<[RegExp, string]> = [
    [/ACCIDENT/, 'Accidete de Trabajo'],
    [/LEY GENERAL.*PREVENS|LEY GENERAL.*PREVENC|PREVENCION DE RIESGO/, 'Ley General de Prevensión de Riesgo'],
    [/SEGURIDAD E HIGIENE|HIGIENE OCUPACIONAL/, 'Seguridad e Higiene Ocupacional'],
    [/PROGRAMA DE GESTION|GESTION DE PREVENCION/, 'Programa de Gestión de Prevención de Riesgos'],
    [/PERITO|ACREDITACION/, 'Acreditación de Peritos evaluadores en Seguridad Ocupacional'],
    [/COMITE.?S?\s*SSO|COMITES SSO|COMITE.*SEGURIDAD/, 'Comités SSO'],
    [/BIOSEGURIDAD/, 'Protocolo de bioseguridad'],
    [/EQUIPO DE PROTECCION|EPP\b/, 'Equipo de Protección personal'],
    [/ACOSO LABORAL/, 'Acoso laboral'],
    [/ACOSO.?S?\s*SEXUAL|ACOSOS SEXUAL/, 'Acosos sexual'],
    [/ADEUDO.*SALARIO|SALARIO.*ADEUDO/, 'Adeudo de salarios'],
    [/AGUINALDO/, 'Aguinaldo'],
    [/COTIZACION AFP|\bAFP\b/, 'Cotización AFP'],
    [/AFILIACION ISSS|\bISSS\b/, 'Afiliación ISSS'],
    [/PROPINA/, 'Propinas'],
    [/EMBARAZAD/, 'Mujeres embarazadas'],
    [/LACTANCIA/, 'Lactancia'],
    [/SUBSIDIO.*INCAPACIDAD|INCAPACIDAD/, 'Subsidio por incapacidad'],
    [/TRABAJO INFANTIL|INFANTIL/, 'Trabajo infantil'],
    [/PSICOSOCIAL/, 'Riesgos psicosocial'],
  ]
  for (const [re, lab] of rules) {
    if (re.test(f)) return lab
  }
  return 'Otras causas'
}

function esAsesoria(tipo: string): boolean {
  const t = fold(tipo)
  return t === 'ASESORIA' || t === 'SOLICITUD DE TRAMITE'
}

function esInspeccion(tipo: string): boolean {
  const t = fold(tipo)
  return t.includes('INSPECCION')
}

function esQueja(tipo: string): boolean {
  return fold(tipo).includes('QUEJA')
}

function esConmutador(tipo: string): boolean {
  return fold(tipo) === 'CONMUTADOR'
}

/**
 * Agrega filas DB_DatosCCSIAC / gestiones CC al informe DA del mes.
 */
export function agregarInformeEstadisticoDa(
  filas: FilaDatosCcDa[],
  opts: { anio: number; mes: number; oficina?: string }
): InformeEstadisticoDa {
  const buckets = new Map<number, ConteoHm>()
  for (const ind of INDICADORES_DA) buckets.set(ind.n, vacioHm())

  const bumpN = (n: number, sexo: SexoHm) => {
    const b = buckets.get(n)
    if (b) bump(b, sexo)
  }

  for (const fila of filas) {
    const sexo = etiquetaSexoDa(fila.sexo)
    const tipo = String(fila.tipoServicio || '')
    const canal = String(fila.canal || '')

    if (esConmutador(tipo)) {
      bumpN(5, sexo)
    } else {
      const grupo = mapCanalGestion(canal)
      if (grupo === 'correos') bumpN(3, sexo)
      else if (grupo === 'grabaciones') bumpN(4, sexo)
      else bumpN(2, sexo)
    }

    if (esAsesoria(tipo)) {
      bumpN(29, sexo)
      const motivos = partirMotivos(fila.motivos)
      const cats = motivos.length ? motivos : ['']
      const seen = new Set<string>()
      for (const m of cats) {
        const lab = mapMotivoAsesoriaDa(m)
        if (seen.has(lab)) continue
        seen.add(lab)
        const ind = INDICADORES_DA.find((i) => i.n >= 6 && i.n <= 28 && i.etiqueta === lab)
        if (ind) bumpN(ind.n, sexo)
        else bumpN(28, sexo)
      }
    }

    if (esInspeccion(tipo)) {
      // Cuadro 3: una sola fila de sector por solicitud.
      const sec = mapSectorDa(String(fila.sectorEmpresa || ''))
      if (sec === 'Agricultura') bumpN(30, sexo)
      else if (sec === 'Industria') bumpN(31, sexo)
      else if (sec === 'Comercio') bumpN(32, sexo)
      else bumpN(33, sexo)

      // Cuadro 4: una sola clasificación / tamaño por solicitud.
      const cla = mapClasificacionDa(String(fila.clasificacionEmpresa || ''))
      const claInd = INDICADORES_DA.find((i) => i.n >= 35 && i.n <= 39 && i.etiqueta === cla)
      bumpN(claInd?.n ?? 35, sexo)

      // Cuadro 5: el total 62 = solicitudes (una vez por solicitud, como 29 en asesorías).
      bumpN(62, sexo)

      // Filas 41–61: cada motivo distinto (ya mapeado) de la solicitud cuenta, como en asesorías;
      // se excluyen «Denuncia anónima» / «Inspección especial»; sin motivos → «Otras causas».
      // Pueden sumar más que 62.
      const motivos = partirMotivos(fila.motivos).filter((m) => !esTipoInspeccionMotivo(m))
      const cats = motivos.length ? motivos : ['']
      const seenI = new Set<string>()
      for (const m of cats) {
        const lab = mapMotivoInspeccionDa(m)
        if (seenI.has(lab)) continue
        seenI.add(lab)
        const motInd = INDICADORES_DA.find((i) => i.n >= 41 && i.n <= 61 && i.etiqueta === lab)
        bumpN(motInd?.n ?? 61, sexo)
      }
    }

    if (esQueja(tipo)) bumpN(63, sexo)
  }

  // 1) Reparte sin sexo en cada fila de desglose (y totales propios 29/62/63).
  // 2) Totales 1/34/40 = suma ya repartida → cuadra fila y columna.
  //    29 (asesorías) y 62 (solicitudes de inspección) cuentan gestiones/solicitudes; sus filas
  //    por motivo (6–28 y 41–61) pueden sumar más porque una gestión puede tener varios motivos.
  const TOTALES_DERIVADOS = new Set([1, 34, 40])
  for (const ind of INDICADORES_DA) {
    if (TOTALES_DERIVADOS.has(ind.n)) continue
    buckets.set(ind.n, distribuirSinDatoHm(buckets.get(ind.n) || vacioHm()))
  }

  const sumRango = (desde: number, hasta: number): ConteoHm => {
    const o = vacioHm()
    for (let n = desde; n <= hasta; n++) {
      const c = buckets.get(n) || vacioHm()
      o.hombres += c.hombres
      o.mujeres += c.mujeres
      o.sinDato += c.sinDato
    }
    return o
  }
  buckets.set(1, sumRango(2, 5))
  buckets.set(34, sumRango(30, 33))
  buckets.set(40, sumRango(35, 39))

  const indicadores = INDICADORES_DA.map((ind) => {
    const c = buckets.get(ind.n) || vacioHm()
    return {
      ...ind,
      hombres: c.hombres,
      mujeres: c.mujeres,
      sinDato: 0,
      total: c.hombres + c.mujeres,
    }
  })

  return {
    anio: opts.anio,
    mes: opts.mes,
    mesNombre: MES_NOMBRES[opts.mes] || String(opts.mes),
    oficina: opts.oficina || 'San Salvador',
    indicadores,
    filasUsadas: filas.length,
  }
}

export function rangoMesCalendario(anio: number, mes: number): { desde: string; hasta: string } {
  const mm = String(mes).padStart(2, '0')
  const desde = `${anio}-${mm}-01`
  const last = new Date(anio, mes, 0).getDate()
  const hasta = `${anio}-${mm}-${String(last).padStart(2, '0')}`
  return { desde, hasta }
}

export function mesNombreDa(mes: number): string {
  return MES_NOMBRES[mes] || String(mes)
}
