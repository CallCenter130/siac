import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'

const ROLES_HISTORIAL = ['SUPERVISOR', 'SUPERVISOR_CC', 'JEFE_CC', 'AUDITOR', 'ADMIN', 'ROOT']

type Fila = { id: string; texto: string }

/** Sección de solo lectura. // SIAC-2026-10-0001 */
export function HistorialLectura({
  coleccion,
  docId,
  roles,
}: {
  coleccion: 'gestiones' | 'casos' | 'turnos'
  docId: string
  roles: string[]
}) {
  const [filas, setFilas] = useState<Fila[]>([])
  const visible = roles.some((r) => ROLES_HISTORIAL.includes(r))
  useEffect(() => {
    if (!visible || !docId) return
    let cancel = false
    const db = getSiacFirestore()
    const cargar = async () => {
      if (coleccion === 'turnos') {
        const snap = await getDoc(doc(db, 'turnos', docId))
        const historial = snap.data()?.historial
        if (!historial || typeof historial !== 'object') return []
        return Object.entries(historial as Record<string, { campos?: string[]; actorEmail?: string }>).map(
          ([id, entrada]) => ({
            id,
            texto: `${entrada.actorEmail || ''} · ${(entrada.campos || []).join(', ')}`,
          })
        )
      }
      const snap = await getDocs(collection(db, coleccion, docId, 'historial'))
      return snap.docs.map((d) => ({
        id: d.id,
        texto: `${String(d.data().actorEmail || '')} · rev ${String(d.data().rev || d.id)}`,
      }))
    }
    void cargar()
      .then((rows) => {
        if (!cancel) setFilas(rows)
      })
      .catch(() => {
        if (!cancel) setFilas([])
      })
    return () => {
      cancel = true
    }
  }, [coleccion, docId, visible])
  if (!visible || !docId) return null
  return (
    <section className="mt-2 rounded border border-slate-200 p-2 text-xs text-slate-700">
      <h3 className="font-semibold text-slate-800">Historial</h3>
      {filas.length ? (
        <ul className="mt-1 space-y-1">
          {filas.map((f) => (
            <li key={f.id}>{f.texto}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1">Sin movimientos registrados.</p>
      )}
    </section>
  )
}
