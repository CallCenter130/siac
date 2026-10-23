/**
 * Escritura auditada para semillas (Admin SDK, un documento por vez).
 * origen: actions. // SIAC-2026-10-0001
 */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { ticketSiacValido_ } = require('../../gas/siac/Tickets.js')

export async function escribirAuditado(db, coleccion, docId, data, meta = {}) {
  const ref = db.collection(coleccion).doc(String(docId))
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const antes = snap.exists ? snap.data() : null
    const rev = antes ? Number(antes._rev || 0) + 1 : 1
    const auditId = `${coleccion}__${docId}__${rev}`
    const ticket = String(meta.ticket || 'SIAC-2026-10-0001')
    if (!ticketSiacValido_(ticket)) throw new Error('Ticket SIAC inválido.')
    const actor = String(meta.actorEmail || 'actions@siac').toLowerCase()
    const ahora = new Date()
    let despues = null
    if (data == null) {
      tx.delete(ref)
    } else {
      despues = {
        ...(antes || {}),
        ...data,
        _rev: rev,
        _auditId: auditId,
        updatedAt: ahora,
        updatedBy: actor,
      }
      tx.set(ref, despues, { merge: true })
    }
    tx.set(db.collection('auditLog').doc(auditId), {
      ts: ahora,
      actorUid: meta.actorUid || 'actions',
      actorEmail: actor,
      coleccion,
      docId: String(docId),
      rev,
      accion: data == null ? 'eliminar' : antes ? 'actualizar' : 'crear',
      antes,
      despues,
      motivo: meta.motivo || 'semilla',
      ticket,
      origen: 'actions',
    })
  })
}
