import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '@/core'
import { completeFichaPersonal } from '@/core/auth/completeFichaPersonal'
import { NIVELES_PUESTO, validateFichaPersonal } from '@/core/auth/fichaPersonal'
import { accesoGasActivo } from '@/core/accesoGas'
import {
  crearJefaturaFicha,
  fetchOrgUnidades,
  fetchSedes,
} from '@/modules/mantenimiento/api/catalog'
import { TicketMotivoCampos } from '@/modules/shared-ui/TicketMotivoCampos'
import { nextUnidadId } from '@/modules/mantenimiento/lib/ids'
import { aliasDirecciones, direccionesUnicas, idsEquivalentesDireccion } from '@/modules/conocimiento/lib/orgKb'
import { invalidateCatalogCache } from '@/core/catalogCache'
import type { OrgUnidad, Sede } from '@/types/siac'
import { MtpsLogo } from '@/modules/shared-ui'

type Props = {
  onCompleted: () => void | Promise<void>
}

const NUEVA_JEF = '__nueva__'

/**
 * Modal bloqueante de primer ingreso (roles distintos de solo NORMATIVA).
 * Guarda en Firestore `users/{uid}` (no Google Sheet).
 */
export function FichaPersonalModal({ onCompleted }: Props) {
  const instanceId = useId()
  const auth = useAuth()
  const [sedes, setSedes] = useState<Sede[]>([])
  const [orgAll, setOrgAll] = useState<OrgUnidad[]>([])
  const [nombres, setNombres] = useState(auth.profile?.nombres || '')
  const [apellidos, setApellidos] = useState(auth.profile?.apellidos || '')
  const [nr, setNr] = useState(auth.profile?.nr || '')
  const [dui, setDui] = useState(auth.profile?.dui || '')
  const [sedeFichaId, setSedeFichaId] = useState(
    auth.profile?.sedeFichaId || auth.profile?.sedeIds?.[0] || ''
  )
  const [direccionId, setDireccionId] = useState(auth.profile?.direccionId || '')
  const [jefaturaId, setJefaturaId] = useState(auth.profile?.jefaturaId || '')
  const [nuevaJefaturaNombre, setNuevaJefaturaNombre] = useState('')
  const [nivelPuesto, setNivelPuesto] = useState(auth.profile?.nivelPuesto || '')
  const [extensionAsignada, setExt] = useState(auth.profile?.extensionAsignada || '')
  const [celularAsignado, setCel] = useState(auth.profile?.celularAsignado || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadOrg() {
    const [s, org] = await Promise.all([fetchSedes(), fetchOrgUnidades()])
    setSedes(s.filter((x) => x.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre)))
    setOrgAll(org.filter((u) => u.activo !== false))
  }

  useEffect(() => {
    let cancel = false
    void loadOrg()
      .then(() => {
        if (cancel) return
      })
      .catch(() => {
        if (!cancel) setError('No se pudo cargar sedes / organigrama.')
      })
    return () => {
      cancel = true
    }
  }, [])

  const aliasDir = useMemo(() => aliasDirecciones(orgAll), [orgAll])
  const direcciones = useMemo(() => direccionesUnicas(orgAll), [orgAll])

  const jefaturas = useMemo(() => {
    if (!direccionId) return []
    const grupo = new Set(idsEquivalentesDireccion(aliasDir, direccionId))
    const deptoIds = new Set(
      orgAll
        .filter((u) => u.tipo === 'DEPARTAMENTO' && u.parentId && grupo.has(u.parentId))
        .map((u) => u.unidadId)
    )
    return orgAll
      .filter(
        (u) =>
          (u.tipo === 'JEFATURA' || u.tipo === 'OFICINA') &&
          u.parentId &&
          (grupo.has(u.parentId) || deptoIds.has(u.parentId))
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [orgAll, direccionId, aliasDir])

  useEffect(() => {
    if (jefaturaId && jefaturaId !== NUEVA_JEF && !jefaturas.some((j) => j.unidadId === jefaturaId)) {
      setJefaturaId('')
    }
  }, [jefaturas, jefaturaId])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const uid = auth.profile?.uid || auth.user?.uid
    if (!uid) {
      setError('Sesión inválida.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      let jefId = jefaturaId
      if (jefaturaId === NUEVA_JEF) {
        const nombre = nuevaJefaturaNombre.trim()
        if (!nombre) throw new Error('Indique el nombre de la nueva jefatura.')
        if (!direccionId) throw new Error('Seleccione dirección antes de crear jefatura.')
        invalidateCatalogCache('orgUnidades')
        const existing = await fetchOrgUnidades()
        const unidadId = nextUnidadId(
          'JEFATURA',
          nombre,
          existing.map((u) => u.unidadId)
        )
        await crearJefaturaFicha({
          unidadId,
          parentId: direccionId,
          nombre,
        })
        invalidateCatalogCache('orgUnidades')
        jefId = unidadId
        await loadOrg()
      }

      const payload = {
        nombres,
        apellidos,
        nr,
        dui,
        sedeFichaId,
        direccionId,
        jefaturaId: jefId,
        nivelPuesto,
        extensionAsignada,
        celularAsignado,
      }
      const v = validateFichaPersonal(payload)
      if (v) throw new Error(v)

      await completeFichaPersonal(uid, payload)
      await onCompleted()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la ficha.')
    } finally {
      setBusy(false)
    }
  }

  const field =
    'mt-1 w-full border border-mtps-line bg-white px-3 py-2 text-sm text-mtps-ink outline-none focus:border-mtps-navy'

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-mtps-navy/70 p-4 sm:items-center">
      <div
        className="w-full max-w-lg border border-mtps-line bg-mtps-paper shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ficha-titulo"
      >
        <div className="border-b border-mtps-line bg-mtps-navy px-4 py-3 text-white">
          <MtpsLogo className="mb-2 h-10" variant="dark" />
          <h1 id="ficha-titulo" className="font-display text-lg font-bold uppercase tracking-wide">
            Ficha personal
          </h1>
          <p className="mt-0.5 text-xs text-white/80">
            Primer ingreso — complete sus datos. Se guardan en SIAC (Firestore). Correo:{' '}
            <span className="font-medium text-white">{auth.user?.email}</span>
          </p>
        </div>

        <form className="space-y-3 px-4 py-4" onSubmit={(e) => void onSubmit(e)}>
          {accesoGasActivo() ? <TicketMotivoCampos motivoFijo="completar ficha" /> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              Nombres *
              <input id={`${instanceId}-nombres`} name={`${instanceId}-nombres`} className={field} value={nombres} onChange={(e) => setNombres(e.target.value)} required />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              Apellidos *
              <input id={`${instanceId}-apellidos`} name={`${instanceId}-apellidos`}
                className={field}
                value={apellidos}
                onChange={(e) => setApellidos(e.target.value)}
                required
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              NR *
              <input id={`${instanceId}-nr`} name={`${instanceId}-nr`} className={field} value={nr} onChange={(e) => setNr(e.target.value)} required />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              DUI *
              <input id={`${instanceId}-dui`} name={`${instanceId}-dui`} className={field} value={dui} onChange={(e) => setDui(e.target.value)} required />
            </label>
          </div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            Sede *
            <select id={`${instanceId}-sedefichaid`} name={`${instanceId}-sedefichaid`}
              className={field}
              value={sedeFichaId}
              onChange={(e) => setSedeFichaId(e.target.value)}
              required
            >
              <option value="">Seleccione sede…</option>
              {sedes.map((s) => (
                <option key={s.sedeId} value={s.sedeId}>
                  {s.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            Dirección *
            <select id={`${instanceId}-direccionid`} name={`${instanceId}-direccionid`}
              className={field}
              value={direccionId}
              onChange={(e) => {
                setDireccionId(e.target.value)
                setJefaturaId('')
                setNuevaJefaturaNombre('')
              }}
              required
            >
              <option value="">Seleccione dirección…</option>
              {direcciones.map((d) => (
                <option key={d.unidadId} value={d.unidadId}>
                  {d.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            Jefatura / oficina *
            <select id={`${instanceId}-jefaturaid`} name={`${instanceId}-jefaturaid`}
              className={field}
              value={jefaturaId}
              onChange={(e) => setJefaturaId(e.target.value)}
              required
              disabled={!direccionId}
            >
              <option value="">Seleccione jefatura u oficina…</option>
              {jefaturas.map((j) => (
                <option key={j.unidadId} value={j.unidadId}>
                  {j.tipo === 'OFICINA' ? 'Oficina' : 'Jefatura'} · {j.nombre}
                </option>
              ))}
              <option value={NUEVA_JEF}>+ Agregar jefatura…</option>
            </select>
          </label>
          {jefaturaId === NUEVA_JEF ? (
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              Nombre de la nueva jefatura *
              <input id={`${instanceId}-nuevajefaturanombre`} name={`${instanceId}-nuevajefaturanombre`}
                className={field}
                value={nuevaJefaturaNombre}
                onChange={(e) => setNuevaJefaturaNombre(e.target.value)}
                placeholder="Ej. Jefatura de Atención"
                required
              />
            </label>
          ) : null}
          <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
            Nivel / puesto *
            <select id={`${instanceId}-nivelpuesto`} name={`${instanceId}-nivelpuesto`}
              className={field}
              value={nivelPuesto}
              onChange={(e) => setNivelPuesto(e.target.value)}
              required
            >
              <option value="">Seleccione…</option>
              {NIVELES_PUESTO.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              Extensión asignada *
              <input id={`${instanceId}-extensionasignada`} name={`${instanceId}-extensionasignada`}
                className={field}
                value={extensionAsignada}
                onChange={(e) => setExt(e.target.value)}
                placeholder="Ej. 2450"
                required
              />
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
              Celular asignado
              <input id={`${instanceId}-celularasignado`} name={`${instanceId}-celularasignado`}
                className={field}
                value={celularAsignado}
                onChange={(e) => setCel(e.target.value)}
                placeholder="Opcional"
              />
            </label>
          </div>

          {error ? (
            <p className="border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-950">{error}</p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-mtps-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-mtps-navy-mid disabled:opacity-50"
          >
            {busy ? 'Guardando…' : 'Guardar y continuar'}
          </button>
        </form>
      </div>
    </div>
  )
}
