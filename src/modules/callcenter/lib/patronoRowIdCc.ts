/**
 * Identificador único (ROWID) de un patrono no registrado.
 *
 * Misma convención que el ROWID del ATUS/CRM (`generateRowId_`): marca de tiempo
 * `yyMMddHHmmssSSS` en hora de El Salvador (UTC-6, sin horario de verano) más
 * 3 dígitos aleatorios (100-999) → 18 dígitos, p. ej. `261204083015123482`.
 * Se asigna una sola vez, al crear el patrono, y nunca cambia: es la clave del
 * documento `ccPatronos/{rowId}` y lo que la solicitud referencia en
 * `datosEmpresa.patronoRowId`.
 *
 * Los patronos del catálogo (`LIST_EMPRESA`) no usan ROWID: su clave estable es
 * `codLista` (doc `listasMaestras/LIST_EMPRESA_<codLista>`), que ya viaja en
 * `datosEmpresa.empresaCod`.
 */
import type { DatosEmpresaCc } from '../api/gestionesCc'

const OFFSET_SV_MS = -6 * 3600 * 1000

function p2(n: number): string {
  return String(n).padStart(2, '0')
}

export function generarRowIdPatronoCc(
  ahora: Date = new Date(),
  aleatorio: () => number = Math.random
): string {
  const d = new Date(ahora.getTime() + OFFSET_SV_MS)
  const ms = String(d.getUTCMilliseconds()).padStart(3, '0')
  const ts =
    String(d.getUTCFullYear()).slice(-2) +
    p2(d.getUTCMonth() + 1) +
    p2(d.getUTCDate()) +
    p2(d.getUTCHours()) +
    p2(d.getUTCMinutes()) +
    p2(d.getUTCSeconds()) +
    ms
  return ts + String(Math.floor(aleatorio() * 900 + 100))
}

export function esRowIdPatronoValido(raw: unknown): boolean {
  return /^\d{18}$/.test(String(raw ?? '').trim())
}

/**
 * Prepara `datosEmpresa` para guardarlo en la solicitud:
 * - Recorta textos.
 * - Si solo se indicó el nombre del dueño, también queda como nombre del patrono
 *   (los informes y el Drive leen `nombre`); `nombreDueno` se conserva.
 * - Un patrono no registrado siempre sale con su ROWID (se crea si faltara).
 * El DUI/NIT nunca se exige ni se valida aquí.
 */
export function normalizarEmpresaParaGuardarCc(
  emp: DatosEmpresaCc | null | undefined,
  nuevoRowId: () => string = generarRowIdPatronoCc
): DatosEmpresaCc | null {
  if (!emp) return null
  const out: DatosEmpresaCc = { ...emp }
  const nombre = String(out.nombre || '').trim()
  const dueno = String(out.nombreDueno || '').trim()
  out.nombre = nombre || dueno
  if (dueno) out.nombreDueno = dueno
  else delete out.nombreDueno
  if (out.patronoNoRegistrado) {
    const rid = String(out.patronoRowId || '').trim()
    out.patronoRowId = esRowIdPatronoValido(rid) ? rid : nuevoRowId()
  }
  return out
}

/** Campos del patrono que se guardan en `ccPatronos/{rowId}` (todo opcional salvo el nombre). */
export function armarRegistroPatronoCc(
  emp: DatosEmpresaCc
): Record<string, string> | null {
  const rowId = String(emp.patronoRowId || '').trim()
  if (!esRowIdPatronoValido(rowId) || !emp.patronoNoRegistrado) return null
  const nombre = String(emp.nombre || emp.nombreDueno || '').trim()
  if (!nombre) return null
  const campos: Record<string, string | undefined> = {
    rowId,
    nombre,
    nombreDueno: emp.nombreDueno,
    patrono: emp.patrono, // NIT / DUI (opcional)
    comercial: emp.comercial,
    personeria: emp.personeria,
    direccion: emp.direccion,
    sector: emp.sector,
    clasificacion: emp.clasificacion,
    telefonoEmpresa: emp.telefonoEmpresa,
    emailEmpresa: emp.emailEmpresa,
  }
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(campos)) {
    const s = String(v ?? '').trim()
    out[k] = s
  }
  return out
}
