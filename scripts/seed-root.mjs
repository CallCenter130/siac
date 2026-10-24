/**
 * Seed F0.5c — primer usuario ROOT en users/{uid}
 *
 * Chicken-egg: rules solo permiten create de users si ya eres ROOT.
 * Este script usa Admin SDK (bypass rules).
 *
 * Recomendado (sin depender de Auth Admin API):
 *   1) Entra a Mantenimiento con Google MTPS (copia el uid bajo el email)
 *   2) PowerShell:
 *        $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\ruta\sa.json"
 *        $env:ROOT_UID = "elUidDeLaUi"
 *        $env:ROOT_EMAIL = "<usuario>@mtps.gob.sv"
 *        npm run seed:root
 *
 * Si Identity Toolkit / Auth Admin está habilitado, basta ROOT_EMAIL.
 */

import { readFileSync, existsSync } from 'node:fs'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { escribirAuditado } from './lib/auditado.mjs'

const DB_ID = 'siac'
const PROJECT = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'mtpssv'

function initAdmin() {
  if (getApps().length) return
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!credPath) {
    console.error('Falta variable GOOGLE_APPLICATION_CREDENTIALS.')
    console.error(
      'PowerShell:\n  $env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\carpeta\\sa.json"\n  $env:ROOT_UID = "..."\n  $env:ROOT_EMAIL = "<usuario>@mtps.gob.sv"\n  npm run seed:root'
    )
    process.exit(1)
  }
  if (!existsSync(credPath)) {
    console.error('No existe el archivo de credenciales:')
    console.error('  ' + credPath)
    process.exit(1)
  }
  const sa = JSON.parse(readFileSync(credPath, 'utf8'))
  initializeApp({
    credential: cert(sa),
    projectId: sa.project_id || PROJECT,
  })
}

function printAuthHint(detail) {
  console.error(detail)
  console.error('')
  console.error('Auth Admin no resolvió el usuario (típico: auth/configuration-not-found).')
  console.error('Usa el uid que muestra Mantenimiento bajo tu email:')
  console.error('')
  console.error('  $env:ROOT_UID = "pegaElUidAqui"')
  console.error('  $env:ROOT_EMAIL = "callcenter@mtps.gob.sv"')
  console.error('  npm run seed:root')
  console.error('')
  console.error('Eso escribe users/{uid} en Firestore sin llamar a Auth Admin.')
}

async function resolveUser() {
  const uidEnv = (process.env.ROOT_UID || '').trim()
  const emailEnv = (process.env.ROOT_EMAIL || '').trim().toLowerCase()

  // Camino fiable: uid + email → solo Firestore (no Auth Admin)
  if (uidEnv && emailEnv) {
    if (!emailEnv.endsWith('@mtps.gob.sv')) {
      console.error('ROOT_EMAIL debe ser @mtps.gob.sv')
      process.exit(1)
    }
    return { uid: uidEnv, email: emailEnv, via: 'env' }
  }

  if (uidEnv && !emailEnv) {
    try {
      const user = await getAuth().getUser(uidEnv)
      const email = (user.email || '').toLowerCase()
      if (!email) {
        console.error('El uid no tiene email en Auth. Pasa también ROOT_EMAIL.')
        process.exit(1)
      }
      return { uid: user.uid, email, via: 'auth-uid' }
    } catch (err) {
      printAuthHint(err instanceof Error ? err.message : String(err))
      console.error('Con solo ROOT_UID hace falta Auth Admin, o añade ROOT_EMAIL.')
      process.exit(1)
    }
  }

  if (emailEnv) {
    if (!emailEnv.endsWith('@mtps.gob.sv')) {
      console.error('ROOT_EMAIL debe ser @mtps.gob.sv')
      process.exit(1)
    }
    try {
      const user = await getAuth().getUserByEmail(emailEnv)
      return { uid: user.uid, email: emailEnv, via: 'auth-email' }
    } catch (err) {
      printAuthHint(err instanceof Error ? err.message : String(err))
      process.exit(1)
    }
  }

  console.error('Indica ROOT_UID + ROOT_EMAIL (recomendado) o solo ROOT_EMAIL si Auth Admin funciona.')
  console.error(
    '1) Entra a Mantenimiento con Google MTPS.\n' +
      '2) Copia el uid bajo el email y ejecuta:\n' +
      '   $env:ROOT_UID = "..."\n' +
      '   $env:ROOT_EMAIL = "<usuario>@mtps.gob.sv"\n' +
      '   npm run seed:root'
  )
  process.exit(1)
}

async function main() {
  initAdmin()
  const { uid, email, via } = await resolveUser()

  const db = getFirestore(undefined, DB_ID)
  const now = new Date().toISOString()
  await escribirAuditado(db, 'users', uid, {
      uid,
      email,
      roles: ['ROOT'],
      sedeIds: [],
      unidadIds: [],
      colaIds: [],
      seededAt: now,
      seedVersion: 'F0.5c',
      updatedAt: now,
    }, { motivo: 'semilla ROOT', ticket: 'SIAC-2026-10-0001' })

  console.log(`OK — users/${uid} ROOT (${email}) en DB "${DB_ID}" [vía ${via}].`)
  console.log('Recarga Mantenimiento e inicia sesión; deberías ver escritura habilitada.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
