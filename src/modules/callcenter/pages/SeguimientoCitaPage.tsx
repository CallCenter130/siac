import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { useSearchParams } from 'react-router-dom'
import { getSiacFirestore, useIdentity } from '@/core'
import { MtpsLogo } from '@/modules/shared-ui'
import type { CitaEstadoCc } from '../lib/citaPresencialCc'

type CitaPublica = {
  gestionId: string
  citaProgramadaAt: string
  sedeId: string
  sedeNombre: string
  tipoServicio: string
  estadoCita: CitaEstadoCc | string
  actualizadoEn?: string
}

function fmtSv(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-SV', {
      timeZone: 'America/El_Salvador',
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function labelEstado(e: string): string {
  switch (String(e || '').toUpperCase()) {
    case 'PROGRAMADA':
      return 'Programada'
    case 'PRESENTADO':
      return 'Presentado'
    case 'NO_PRESENTADO':
      return 'No se presentó (cerrada)'
    default:
      return e || '—'
  }
}

/**
 * Seguimiento público de cita CC: `/seguimiento?g={gestionId}&k={token}`.
 * Lee solo `citaSeguimiento/{token}` (sin PII).
 */
export function SeguimientoCitaPage() {
  const { identity } = useIdentity()
  const [params] = useSearchParams()
  const gestionId = (params.get('g') || '').trim()
  const token = (params.get('k') || '').trim()

  const [cita, setCita] = useState<CitaPublica | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setCargando(false)
      setError('Enlace incompleto. Use el enlace enviado a su correo.')
      return
    }
    let cancelled = false
    setCargando(true)
    setError(null)
    void getDoc(doc(getSiacFirestore(), 'citaSeguimiento', token))
      .then((snap) => {
        if (cancelled) return
        if (!snap.exists()) {
          setCita(null)
          setError('No encontramos esta cita. Verifique el enlace.')
          return
        }
        const d = snap.data() as Record<string, unknown>
        const gId = String(d.gestionId || '')
        if (gestionId && gId && gId !== gestionId) {
          setCita(null)
          setError('El enlace no coincide con la cita.')
          return
        }
        setCita({
          gestionId: gId,
          citaProgramadaAt: String(d.citaProgramadaAt || ''),
          sedeId: String(d.sedeId || ''),
          sedeNombre: String(d.sedeNombre || ''),
          tipoServicio: String(d.tipoServicio || ''),
          estadoCita: String(d.estadoCita || ''),
          actualizadoEn: d.actualizadoEn ? String(d.actualizadoEn) : undefined,
        })
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setCargando(false)
      })
    return () => {
      cancelled = true
    }
  }, [token, gestionId])

  return (
    <div className="flex min-h-screen flex-col bg-mtps-mist">
      <header className="bg-mtps-navy px-4 py-3">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <MtpsLogo className="h-9" variant="dark" />
          <p className="min-w-0 truncate font-display text-sm font-bold leading-tight text-white">
            {identity.nombreOficial || 'Sistema Integral de Atención al Ciudadano'}
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 py-8">
        <h1 className="font-display text-xl font-bold text-mtps-navy">
          Seguimiento de cita
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Consulte la fecha, sede y estado de su cita presencial.
        </p>

        {cargando ? (
          <p className="mt-6 text-sm text-slate-600">Cargando…</p>
        ) : error ? (
          <p className="mt-6 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {error}
          </p>
        ) : cita ? (
          <dl className="mt-6 space-y-3 border border-mtps-line bg-white p-4 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Estado
              </dt>
              <dd className="mt-0.5 text-base font-semibold text-mtps-navy">
                {labelEstado(cita.estadoCita)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Fecha y hora
              </dt>
              <dd className="mt-0.5">
                {cita.citaProgramadaAt ? fmtSv(cita.citaProgramadaAt) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Sede
              </dt>
              <dd className="mt-0.5">{cita.sedeNombre || cita.sedeId || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Servicio
              </dt>
              <dd className="mt-0.5">{cita.tipoServicio || '—'}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-6 text-sm text-slate-600">Sin datos.</p>
        )}

        <p className="mt-8 text-xs text-slate-500">
          El día de la cita, acérquese a la sede e identifíquese en kiosco o ventanilla
          para tomar su turno.
        </p>
      </main>
    </div>
  )
}
