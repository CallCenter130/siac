/**
 * Validación de empresa / patrono en Solicitud de Inspección.
 *
 * Mínimo de la captura: personería, patrono, dirección de casa matriz, lugar
 * denunciado y distrito. El patrono se satisface con UNA de estas opciones:
 * una empresa del catálogo, la razón social escrita a mano o el nombre del
 * dueño / propietario. El DUI y el NIT NUNCA son obligatorios ni se validan
 * por formato: el denunciante (trabajador) normalmente los desconoce.
 */
import type { DatosDenuncianteCc, DatosEmpresaCc } from '../api/gestionesCc'
import { esPersoneriaNatural } from './catalogosCc'
import { esRowIdPatronoValido, generarRowIdPatronoCc } from './patronoRowIdCc'

export function soloDigitosIdPatrono(raw: string): string {
  return String(raw || '').replace(/\D/g, '')
}

export function esDuiPatronoValido(raw: string): boolean {
  return /^\d{9}$/.test(soloDigitosIdPatrono(raw))
}

/** NIT de El Salvador: 14 dígitos (0000-000000-000-0). */
export function esNitPatronoValido(raw: string): boolean {
  return /^\d{14}$/.test(soloDigitosIdPatrono(raw))
}

export function pareceIdPatrono(raw: string): boolean {
  const d = soloDigitosIdPatrono(raw)
  return d.length === 9 || d.length === 14
}

export function normalizarIdPatrono(raw: string, personeria?: string): string {
  const d = soloDigitosIdPatrono(raw)
  if (!d) return ''
  if (esPersoneriaNatural(personeria || '') || d.length === 9) {
    if (d.length === 9) return `${d.slice(0, 8)}-${d.slice(8)}`
  }
  if (d.length === 14) {
    return `${d.slice(0, 4)}-${d.slice(4, 10)}-${d.slice(10, 13)}-${d.slice(13)}`
  }
  return String(raw || '').trim().toUpperCase()
}

export type PatronoManualArmado = Pick<
  DatosEmpresaCc,
  | 'nombre'
  | 'patrono'
  | 'comercial'
  | 'empresaCod'
  | 'patronoNoRegistrado'
  | 'patronoRowId'
>

/** Arma el alta manual de un empleador que no está en LIST_EMPRESA. */
export function armarPatronoNoRegistrado(input: {
  texto?: string
  nombre?: string
  patrono?: string
  comercial?: string
  personeria?: string
  /** ROWID ya asignado: se conserva; si falta, se genera uno. */
  patronoRowId?: string
}): PatronoManualArmado {
  const texto = String(input.texto || '').trim()
  let nombre = String(input.nombre || '').trim()
  let patrono = String(input.patrono || '').trim()
  if (texto) {
    if (pareceIdPatrono(texto) && !patrono) {
      patrono = texto
    } else if (!nombre) {
      nombre = texto
    }
  }
  if (patrono) patrono = normalizarIdPatrono(patrono, input.personeria)
  const comercial = String(input.comercial || '').trim()
  return {
    nombre: nombre.toUpperCase(),
    patrono,
    comercial: comercial ? comercial.toUpperCase() : undefined,
    empresaCod: patrono,
    patronoNoRegistrado: true,
    patronoRowId: esRowIdPatronoValido(input.patronoRowId)
      ? String(input.patronoRowId).trim()
      : generarRowIdPatronoCc(),
  }
}

export function validarIdPatronoCc(
  personeria: string,
  patrono: string,
  opts?: { requerido?: boolean; validarFormato?: boolean }
): string | null {
  const id = String(patrono || '').trim()
  const natural = esPersoneriaNatural(personeria)
  if (!id) {
    if (opts?.requerido) {
      return natural
        ? 'Inspección: indique el DUI del patrono'
        : 'Inspección: indique el NIT del patrono'
    }
    return null
  }
  if (!opts?.validarFormato) return null
  if (natural) {
    if (!esDuiPatronoValido(id)) {
      return 'Inspección: el DUI del patrono no tiene un formato válido (00000000-0)'
    }
  } else if (!esNitPatronoValido(id)) {
    return 'Inspección: el NIT del patrono no tiene un formato válido (0000-000000-000-0)'
  }
  return null
}

/**
 * Reglas del bloque Empresa / Denunciante al finalizar una Solicitud de Inspección.
 * El patrono se acepta con empresa del catálogo, razón social escrita o nombre
 * del dueño. El DUI/NIT no se exige ni se valida en ningún caso.
 */
export function validarEmpresaInspeccionCc(
  datosEmpresa: DatosEmpresaCc | null | undefined,
  opts?: { denunciaAnonima?: boolean; datosUsuario?: DatosDenuncianteCc | null }
): string | null {
  if (!datosEmpresa?.personeria?.trim()) {
    return 'Inspección: seleccione personería (NATURAL / JURÍDICA)'
  }
  if (!datosEmpresa?.nombre?.trim() && !datosEmpresa?.nombreDueno?.trim()) {
    return 'Inspección: indique el patrono (razón social o nombre del dueño); el NIT/DUI no es obligatorio'
  }
  if (!datosEmpresa?.direccion?.trim()) {
    return 'Inspección: la dirección de la empresa (casa matriz) es obligatoria'
  }
  if (!(datosEmpresa.tipoLugarDenuncia || datosEmpresa.lugarDenuncia)?.trim()) {
    return 'Inspección: seleccione lugar denunciado (CASA MATRIZ / SUCURSAL)'
  }
  if (!datosEmpresa.distritoDenuncia?.trim()) {
    return 'Inspección: seleccione el distrito del lugar de denuncia'
  }
  if (!opts?.denunciaAnonima) {
    const du = opts?.datosUsuario
    if (!du?.nombre?.trim()) {
      return 'Inspección: nombre del denunciante obligatorio (o marque denuncia anónima)'
    }
    if (!du?.dui?.trim()) {
      return 'Inspección: DUI/documento del denunciante obligatorio (o marque denuncia anónima)'
    }
    if (!du?.celular?.trim() && !du?.fijo?.trim()) {
      return 'Inspección: teléfono del denunciante obligatorio (o marque denuncia anónima)'
    }
    if (!du?.distritoResidencia?.trim()) {
      return 'Inspección: distrito de residencia del denunciante obligatorio (o marque denuncia anónima)'
    }
  }
  return null
}
