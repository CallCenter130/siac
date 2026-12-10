/**
 * Usuarios del equipo CC (colaboradores y supervisores) con caché en memoria de 1 h, para que
 * «Pendientes», «Eficiencia supervisores» y las alertas de jefatura no repitan la lectura de `users`.
 */
import {
  formatearNombreRegistroCc,
  nombreDesdeUsuarioColaborador,
} from '@/core/colaboradores/nombreColaboradorRegistrado'
import { hasAnyRole } from '@/core'
import { fetchUsers } from '@/modules/mantenimiento/api/usersDevices'
import type { PersonaSup } from '../lib/gestionSupervisionCc'

const VIDA_MS = 60 * 60_000
let cache: { en: number; agentes: PersonaSup[]; supervisores: PersonaSup[] } | null = null

export async function cargarEquipoUsuariosSup(): Promise<{ agentes: PersonaSup[]; supervisores: PersonaSup[] }> {
  if (cache && Date.now() - cache.en < VIDA_MS) return { agentes: cache.agentes, supervisores: cache.supervisores }
  const users = await fetchUsers()
  const activos = users.filter((u) => u.activo !== false && u.email)
  const persona = (u: (typeof activos)[number]): PersonaSup => ({
    email: u.email.trim().toLowerCase(),
    nombre:
      formatearNombreRegistroCc(u.nombres, u.apellidos) || nombreDesdeUsuarioColaborador(u.email),
  })
  const agentes = activos
    .filter(
      (u) =>
        hasAnyRole(u.roles, ['AGENTE_CC', 'CORREO_CC']) &&
        !hasAnyRole(u.roles, ['SUPERVISOR_CC', 'JEFE_CC', 'ADMIN', 'ROOT'])
    )
    .map(persona)
  const supervisores = activos.filter((u) => hasAnyRole(u.roles, ['SUPERVISOR_CC'])).map(persona)
  cache = { en: Date.now(), agentes, supervisores }
  return { agentes, supervisores }
}
