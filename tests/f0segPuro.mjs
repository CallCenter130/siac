import { createHash } from 'node:crypto'

export const SIAC_ROLES_POR_ACCION = {
  marcarPrimerAcceso: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','VENTANILLA','AUDITOR','ADMIN_COMUNICACION','AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC','NORMATIVA','CALCULO','EDITOR_DG','REVISOR_DG','COLABORADOR','ETICA'],
  marcarCierreSesion: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','VENTANILLA','AUDITOR','ADMIN_COMUNICACION','AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC','NORMATIVA','CALCULO','EDITOR_DG','REVISOR_DG','COLABORADOR','ETICA'],
  lookupPhone: ['ROOT','ADMIN','AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC'],
  notifyGestion: ['ROOT','ADMIN','AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC'],
  notifyAcceso: ['ROOT','ADMIN','ADMIN_SEDE'],
  historialAtus: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','VENTANILLA','AUDITOR','AGENTE_CC','SUPERVISOR_CC','JEFE_CC'],
  productividadHist: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','JEFE_CC','SUPERVISOR_CC'],
  eficienciaCcMes: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','JEFE_CC','SUPERVISOR_CC'],
  plantaSemanalCc: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','JEFE_CC','SUPERVISOR_CC'],
  syncSolicitudInspeccion: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','JEFE_CC','SUPERVISOR_CC'],
  readSolicitudInspeccion: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','JEFE_CC','SUPERVISOR_CC'],
  appendSolicitudInspeccionDia: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','JEFE_CC','SUPERVISOR_CC'],
  enviarCapturaPantalla: ['AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC'],
  enviarCapturaPantallaAutomatica: ['AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC'],
  pingBuzones: ['ROOT','ADMIN','CORREO_CC','SUPERVISOR_CC','JEFE_CC'],
  listCorreos: ['ROOT','ADMIN','CORREO_CC','SUPERVISOR_CC','JEFE_CC'],
  syncCorreos: ['ROOT','ADMIN','CORREO_CC','SUPERVISOR_CC','JEFE_CC'],
  detalleCorreo: ['ROOT','ADMIN','CORREO_CC','SUPERVISOR_CC','JEFE_CC'],
  cerrarCorreo: ['ROOT','ADMIN','CORREO_CC','SUPERVISOR_CC','JEFE_CC'],
  gestionarAccesoUsuario: ['ROOT','ADMIN','ADMIN_SEDE'],
  registrarCalculoLiquidacion: ['ROOT','ADMIN','CALCULO'],
  listarCalculosLiquidacion: ['ROOT'],
  reporteCalculosLiquidacion: ['ROOT'],
  secretosSiac: ['ROOT'],
  ping: ['ROOT','ADMIN','ADMIN_SEDE','SUPERVISOR','VENTANILLA','AUDITOR','ADMIN_COMUNICACION','AGENTE_CC','SUPERVISOR_CC','JEFE_CC','CORREO_CC','NORMATIVA','CALCULO','EDITOR_DG','REVISOR_DG','COLABORADOR','ETICA'],
}

export function backoffMinutos(intentos, aleatorio) {
  const base = Math.min(2 ** intentos, 60)
  let factor = 1 + (aleatorio - 0.5) * 0.4
  if (factor < 0.8) factor = 0.8
  if (factor > 1.2) factor = 1.2
  return base * factor
}

export function coalescerPorVersion(eventos) {
  const mejor = new Map()
  for (const ev of eventos) {
    const previo = mejor.get(ev.email)
    if (!previo || ev.version >= previo.version) mejor.set(ev.email, ev)
  }
  const enviar = []
  const superados = []
  for (const ev of eventos) {
    if (mejor.get(ev.email)?.eventId === ev.eventId) enviar.push(ev)
    else superados.push(ev)
  }
  return { enviar, superados }
}

export function listaCanonicaRoles(usuarios) {
  return usuarios
    .slice()
    .sort((a, b) => a.email.localeCompare(b.email))
    .map((u) =>
      [u.email, u.roles.slice().sort().join(','), u.sedeIds.slice().sort().join(','), u.activo ? 'true' : 'false', String(u.version)].join('|')
    )
    .join('\n')
}

export function hashLista(lista) {
  return createHash('sha256').update(lista).digest('hex')
}

export function consultaRolesSicap(input) {
  const email = String(input.email || '').trim().toLowerCase()
  if (!email || !email.includes('@')) return { ok: false, codigo: 'NO_AUTORIZADO' }
  const permitidos = ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC', 'AUDITOR']
  const roles = (input.roles || []).filter((r) => permitidos.includes(r))
  const limite = input.limite ?? 30
  const usados = input.usados ?? 0
  if (usados >= limite) return { ok: false, codigo: 'LIMITE' }
  return { ok: true, roles, consumido: usados + 1 }
}

export function decidirCacheToken(guardado, ahora, expira) {
  if (guardado && expira > ahora + 60) {
    return { usar: guardado, renovar: false, ttlSeg: 3000, clave: 'siacFsTok' }
  }
  return { usar: null, renovar: true, ttlSeg: 3000, clave: 'siacFsTok' }
}

export function respuestaAcceso(ok, rev, rolesVersion, codigo) {
  if (!ok) return { ok: false, codigo: codigo || 'NO_AUTORIZADO' }
  return { ok: true, rev, rolesVersion }
}

export function planAuditoria(input) {
  if (input.accion === 'crear' && input.existe) throw new Error('El documento ya existe.')
  if (input.accion !== 'crear' && !input.existe) throw new Error('El documento no existe.')
  const rev = input.existe ? input.revActual + 1 : 1
  return { rev, auditId: `${input.coleccion}__${input.docId}__${rev}` }
}
