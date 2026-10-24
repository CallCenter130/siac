/**
 * E0 — quita ADMIN_SEDE cuando el perfil no tiene sede.
 * No asigna sede. dryRun no escribe. aplicar deja auditLog origen workflow-e0.
 *
 *   SIAC_E0_ENTORNO=dev|prod
 *   SIAC_E0_TICKET=SIAC-AAAA-MM-NNNN
 *   SIAC_E0_MODO=dryRun|aplicar
 *   SIAC_E0_CORRECCION=quitar-admin-sede
 *   SIAC_E0_ACTOR=<usuario de GitHub>
 *   GCLOUD_PROJECT=<proyecto>
 *   SIAC_E0_HASH_KEY=<secreto HMAC; solo el nombre se documenta>
 *
 * El log imprime el código o el tipo del error, nunca el mensaje.
 */
import { createHmac } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'

function fallo(codigo, mensaje) {
  const err = new Error(mensaje)
  err.code = codigo
  return err
}

function cargarTicketSiac() {
  const ruta = join(dirname(fileURLToPath(import.meta.url)), '../gas/siac/Tickets.js')
  const sandbox = { module: { exports: {} }, exports: {} }
  sandbox.exports = sandbox.module.exports
  runInNewContext(readFileSync(ruta, 'utf8'), sandbox, { filename: ruta })
  const fn = sandbox.module.exports.ticketSiacValido_
  if (typeof fn !== 'function') throw fallo('TICKET_CARGA', 'No se pudo cargar la validación de ticket.')
  return fn
}

const ticketSiacValido_ = cargarTicketSiac()

export const PROYECTO_PROD = 'mtpssv'
export const CORRECCION = 'quitar-admin-sede'
export const COLECCIONES = ['users', 'userInvites']
export const MOTIVO =
  'Quitar el rol ADMIN_SEDE: no tiene sede asignada. No se asigna sede.'
const DB_ID = 'siac'

function tokenPublico(valor) {
  return typeof valor === 'string' && valor.length > 0 && valor.length <= 80 && !/[@\s\\]/.test(valor)
}

/** Código o tipo. Nunca el mensaje: puede traer una ruta con correo. */
export function codigoPublico(err) {
  if (!err || typeof err !== 'object') return 'Error'
  if (tokenPublico(err.code)) return err.code
  if (typeof err.code === 'number' && Number.isFinite(err.code)) return `code=${err.code}`
  if (tokenPublico(err.name)) return err.name
  return 'Error'
}

/**
 * HMAC-SHA256 con la clave. Sin clave no hay hash.
 * El id de userInvites es el correo: esa colección no se hashea.
 */
export function hashCorto(id, clave) {
  const key = clave == null ? '' : String(clave)
  if (!key) return null
  return createHmac('sha256', key).update(String(id), 'utf8').digest('hex').slice(0, 10)
}

function claveHash(deps) {
  const raw = deps && Object.prototype.hasOwnProperty.call(deps, 'hashKey')
    ? deps.hashKey
    : process.env.SIAC_E0_HASH_KEY
  const clave = raw == null ? '' : String(raw)
  return clave ? clave : null
}

export function sedeIdsEfectivas(data) {
  const raw = data && data.sedeIds
  if (!Array.isArray(raw)) return []
  return raw.map((s) => String(s ?? '').trim()).filter(Boolean)
}

export function esCandidato(data) {
  if (!data || !Array.isArray(data.roles)) return false
  const roles = data.roles.map(String)
  if (!roles.includes('ADMIN_SEDE')) return false
  return sedeIdsEfectivas(data).length === 0
}

export function rolesSinAdminSede(roles) {
  return roles.map(String).filter((rol) => rol !== 'ADMIN_SEDE')
}

export function validarEntrada(entrada) {
  const ticket = String(entrada.ticket || '').trim()
  const modoRaw = entrada.modo == null ? '' : String(entrada.modo).trim()
  const modo = modoRaw === '' ? 'dryRun' : modoRaw
  const correccion = String(entrada.correccion || '').trim()
  const entorno = String(entrada.entorno || '').trim()
  const proyecto = String(entrada.proyecto || '').trim()
  const actor = String(entrada.actor || '').trim()
  if (!ticketSiacValido_(ticket)) {
    throw fallo('TICKET', 'Ticket inválido. Use SIAC-AAAA-MM-NNNN, con mes 01 a 12.')
  }
  if (modo !== 'dryRun' && modo !== 'aplicar') {
    throw fallo('MODO', 'Modo inválido. Use dryRun o aplicar.')
  }
  if (correccion !== CORRECCION) {
    throw fallo('CORRECCION', 'Corrección no admitida. La única es quitar-admin-sede. No se asigna sede.')
  }
  if (entorno !== 'dev' && entorno !== 'prod') {
    throw fallo('ENTORNO', 'Entorno inválido. Use dev o prod.')
  }
  if (!proyecto) throw fallo('PROYECTO', 'Falta el proyecto.')
  if (entorno === 'prod' && proyecto !== PROYECTO_PROD) {
    throw fallo('PROYECTO_PROD', 'PROD solo admite el proyecto mtpssv.')
  }
  if (entorno === 'dev' && proyecto === PROYECTO_PROD) {
    throw fallo('PROYECTO_DEV', 'DEV no puede usar el proyecto de producción.')
  }
  if (!actor || actor.length > 64 || /[@\s/\\]/.test(actor)) {
    throw fallo('ACTOR', 'Actor inválido.')
  }
  return { ticket, modo, correccion, entorno, proyecto, actor }
}

/**
 * Si la cuenta trae project_id, tiene que ser el proyecto ya validado del entorno.
 * Un project_id vacío o ausente no aborta: initializeApp usa el proyecto validado.
 */
export function afirmarProyectoCuenta(sa, proyecto) {
  const projectIdSa = sa && typeof sa.project_id === 'string' ? sa.project_id.trim() : ''
  if (projectIdSa && projectIdSa !== proyecto) {
    throw fallo('PROYECTO_SA', 'La cuenta de servicio no corresponde al proyecto del entorno.')
  }
}

export function resumenPublico(resumen) {
  const out = {
    modo: resumen.modo,
    entorno: resumen.entorno,
    correccion: resumen.correccion,
    ticket: resumen.ticket,
    candidatos: resumen.candidatos,
    candidatosUsers: resumen.candidatosUsers,
    candidatosInvites: resumen.candidatosInvites,
    adminSedeConSede: resumen.adminSedeConSede,
    modificados: resumen.modificados,
  }
  if (Array.isArray(resumen.hashes)) out.hashes = resumen.hashes
  return out
}

/**
 * store.listar(coleccion) -> [{ id, data }]
 * store.transaccion(async tx => ...)
 * tx.get(coleccion, id) -> { exists, data }
 * tx.set(coleccion, id, valor, { merge })
 * tx.create(coleccion, id, valor)
 */
export async function ejecutar(store, entrada, deps = {}) {
  const op = validarEntrada(entrada)
  const marcaTiempo = deps.serverTimestamp || (() => ({ tipo: 'serverTimestamp' }))
  const clave = claveHash(deps)
  const candidatos = []
  const hashes = []
  let adminSedeConSede = 0
  let candidatosUsers = 0
  let candidatosInvites = 0
  for (const coleccion of COLECCIONES) {
    const docs = await store.listar(coleccion)
    for (const doc of docs) {
      const roles = doc.data && Array.isArray(doc.data.roles) ? doc.data.roles.map(String) : []
      if (!roles.includes('ADMIN_SEDE')) continue
      if (!esCandidato(doc.data)) {
        adminSedeConSede += 1
        continue
      }
      if (coleccion === 'userInvites') candidatosInvites += 1
      else candidatosUsers += 1
      if (clave && coleccion === 'users') hashes.push(hashCorto(`users:${doc.id}`, clave))
      candidatos.push({ coleccion, id: doc.id })
    }
  }
  const resumen = {
    modo: op.modo,
    entorno: op.entorno,
    correccion: op.correccion,
    ticket: op.ticket,
    candidatos: candidatos.length,
    candidatosUsers,
    candidatosInvites,
    adminSedeConSede,
    modificados: 0,
  }
  if (clave) resumen.hashes = hashes
  if (op.modo === 'dryRun') return resumen

  for (const candidato of candidatos) {
    const hecho = await store.transaccion(async (tx) => {
      const actual = await tx.get(candidato.coleccion, candidato.id)
      if (!actual.exists || !esCandidato(actual.data)) return false
      const antes = actual.data
      const roles = rolesSinAdminSede(antes.roles)
      const rev = Number(antes._rev || 0) + 1
      const rolesVersion = Number(antes.rolesVersion || 0) + 1
      const auditId = `${candidato.coleccion}__${candidato.id}__${rev}`
      const marca = marcaTiempo()
      const despues = {
        ...antes,
        roles,
        rolesVersion,
        _rev: rev,
        _auditId: auditId,
        updatedBy: op.actor,
        updatedAt: marca,
      }
      tx.set(candidato.coleccion, candidato.id, {
        roles,
        rolesVersion,
        _rev: rev,
        _auditId: auditId,
        updatedBy: op.actor,
        updatedAt: marca,
      }, { merge: true })
      tx.create('auditLog', auditId, {
        ts: marca,
        actorUid: `github:${op.actor}`,
        actorEmail: op.actor,
        coleccion: candidato.coleccion,
        docId: candidato.id,
        rev,
        accion: 'actualizar',
        antes,
        despues,
        motivo: MOTIVO,
        ticket: op.ticket,
        origen: 'workflow-e0',
      })
      return true
    })
    if (hecho) resumen.modificados += 1
  }
  return resumen
}

function leerEntradaDeEntorno() {
  return {
    entorno: process.env.SIAC_E0_ENTORNO,
    ticket: process.env.SIAC_E0_TICKET,
    modo: process.env.SIAC_E0_MODO,
    correccion: process.env.SIAC_E0_CORRECCION,
    actor: process.env.SIAC_E0_ACTOR,
    proyecto: process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT,
  }
}

async function abrirFirestore(proyecto) {
  const { initializeApp, cert, applicationDefault, getApps } = await import('firebase-admin/app')
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
  if (!getApps().length) {
    const path = process.env.GOOGLE_APPLICATION_CREDENTIALS
    if (path && existsSync(path)) {
      const sa = JSON.parse(readFileSync(path, 'utf8'))
      afirmarProyectoCuenta(sa, proyecto)
      initializeApp({ credential: cert(sa), projectId: proyecto })
    } else {
      initializeApp({ credential: applicationDefault(), projectId: proyecto })
    }
  }
  const db = getFirestore(undefined, DB_ID)
  return {
    serverTimestamp: () => FieldValue.serverTimestamp(),
    store: {
      async listar(coleccion) {
        const snap = await db.collection(coleccion).get()
        const out = []
        snap.forEach((d) => out.push({ id: d.id, data: d.data() || {} }))
        return out
      },
      async transaccion(fn) {
        return db.runTransaction(async (tx) => {
          const adapt = {
            async get(coleccion, id) {
              const snap = await tx.get(db.collection(coleccion).doc(id))
              return { exists: snap.exists, data: snap.exists ? snap.data() : null }
            },
            set(coleccion, id, valor, opts) {
              tx.set(db.collection(coleccion).doc(id), valor, { merge: Boolean(opts && opts.merge) })
            },
            create(coleccion, id, valor) {
              tx.create(db.collection(coleccion).doc(id), valor)
            },
          }
          return fn(adapt)
        })
      },
    },
  }
}

function esEjecucionDirecta() {
  const arg = process.argv[1]
  if (!arg) return false
  return import.meta.url === pathToFileURL(arg).href
}

async function main() {
  const entrada = leerEntradaDeEntorno()
  const op = validarEntrada(entrada)
  if (process.argv.includes('--validar')) {
    console.log(`entradas=ok entorno=${op.entorno} modo=${op.modo} correccion=${op.correccion}`)
    return
  }
  const fb = await abrirFirestore(op.proyecto)
  const resumen = await ejecutar(fb.store, entrada, { serverTimestamp: fb.serverTimestamp })
  console.log(JSON.stringify(resumenPublico(resumen), null, 2))
}

if (esEjecucionDirecta()) {
  main().catch((err) => {
    console.error(codigoPublico(err))
    process.exit(1)
  })
}
