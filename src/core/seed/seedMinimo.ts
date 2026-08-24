/**
 * Seed mínimo embebido en el bundle (F0.10) — permite a ROOT "Resembrar" desde el
 * navegador sin credenciales de Admin SDK, para recuperar catálogo base si algo
 * se corrompe/borra por error. Copia de `infra/firestore-seed/sedes.json` — si
 * cambia el catálogo nacional de sedes, actualiza ambos archivos.
 * @see docs/13-plan-de-trabajo.md (F0.10) · scripts/seed-f02.mjs (equivalente Admin SDK)
 */
import type { Sede } from '@/types/siac'

export const SEED_SEDES: Sede[] = [
  // Pin Google Maps: Ministerio de Trabajo y Previsión Social (San Salvador)
  { sedeId: 'SS-CENTRAL', tipo: 'CENTRAL', nombre: 'Sede Central — San Salvador', departamentoGeo: 'SAN SALVADOR', activo: true, orden: 1, latitud: 13.7055318, longitud: -89.200286, radioMetros: 1500 },
  { sedeId: 'AHU-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Ahuachapán', departamentoGeo: 'AHUACHAPAN', activo: true, orden: 2 },
  { sedeId: 'SA-REG', tipo: 'REGIONAL', nombre: 'Oficina Regional Occidente — Santa Ana', departamentoGeo: 'SANTA ANA', activo: true, orden: 3 },
  { sedeId: 'SON-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Sonsonate', departamentoGeo: 'SONSONATE', activo: true, orden: 4 },
  { sedeId: 'CHA-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Chalatenango', departamentoGeo: 'CHALATENANGO', activo: true, orden: 5 },
  { sedeId: 'LIB-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental La Libertad', departamentoGeo: 'LA LIBERTAD', activo: true, orden: 6 },
  { sedeId: 'CUS-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Cuscatlán', departamentoGeo: 'CUSCATLAN', activo: true, orden: 7 },
  { sedeId: 'CAB-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Cabañas', departamentoGeo: 'CABAÑAS', activo: true, orden: 8 },
  { sedeId: 'PAZ-REG', tipo: 'REGIONAL', nombre: 'Oficina Regional Paracentral — La Paz', departamentoGeo: 'LA PAZ', activo: true, orden: 9 },
  { sedeId: 'SVI-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental San Vicente', departamentoGeo: 'SAN VICENTE', activo: true, orden: 10 },
  { sedeId: 'USU-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Usulután', departamentoGeo: 'USULUTAN', activo: true, orden: 11 },
  { sedeId: 'MIG-REG', tipo: 'REGIONAL', nombre: 'Oficina Regional Oriente — San Miguel', departamentoGeo: 'SAN MIGUEL', activo: true, orden: 12 },
  { sedeId: 'MOR-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental Morazán', departamentoGeo: 'MORAZAN', activo: true, orden: 13 },
  { sedeId: 'UNI-DEP', tipo: 'DEPARTAMENTAL', nombre: 'Oficina Departamental La Unión', departamentoGeo: 'LA UNION', activo: true, orden: 14 },
]

export const SEED_LISTAS_META = {
  version: 0,
  sheetId: '1fLKjO_rwXAZ9Q-G7T_LvL1z897l2cXZ1Tqp3sFnWpLg',
}
