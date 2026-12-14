import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs } from 'firebase/firestore'
import { getSiacFirestore } from '@/core'
import { cargarDirectorioNombresColaboradores } from '@/core/colaboradores/directorioColaboradores'
import { resolverNombreColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'

const ROLES_HISTORIAL = ['SUPERVISOR', 'SUPERVISOR_CC', 'JEFE_CC', 'AUDITOR', 'ADMIN', 'ROOT']

type Fila = { id: string; texto: string }
type FilaActor = { id: string; actor: string; detalle: string }

/** Sección de solo lectura.  */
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
          ([id, entrada]): FilaActor => ({
            id,
            actor: entrada.actorEmail || '',
            detalle: (entrada.campos || []).join(', '),
          })
        )
      }
      const snap = await getDocs(collection(db, coleccion, docId, 'historial'))
      return snap.docs.map(
        (d): FilaActor => ({
          id: d.id,
          actor: String(d.data().actorEmail || ''),
          detalle: `rev ${String(d.data().rev || d.id)}`,
        })
      )
    }
    // Quien hizo el cambio se muestra con su nombre según registro (respaldo: usuario del correo).
    const nombreActor = async (email: string) => {
      if (!email) return ''
      const dir = await cargarDirectorioNombresColaboradores()
      return resolverNombreColaborador({ email }, dir)
    }
    void cargar()
      .then(async (rows) => {
        const conNombre = await Promise.all(
          rows.map(async (f) => ({ ...f, texto: `${await nombreActor(f.actor)} · ${f.detalle}` }))
        )
        if (!cancel) setFilas(conNombre)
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
