import { useEffect, useMemo, useState } from 'react'
import {
  SIAC_MODULE_IDS,
  SIAC_MODULE_LABELS,
  SIAC_ROLES,
  SIAC_ROLE_CATALOG,
  isReservedRole,
  modulesForRole,
  rolesVisiblesParaActor,
  type SiacModuleId,
  type SiacRole,
} from '@/core'
import type { SiacDirectoryUser } from '@/types/siac'
import {
  borrarRoleProposal,
  crearRoleProposal,
  descartarRoleProposal,
  fetchRoleProposals,
  type RoleProposal,
} from '../api/roleProposals'
import { manualsHref } from '../lib/manualesCatalog'

type Props = {
  users: SiacDirectoryUser[]
  canWrite: boolean
  canDelete: boolean
  actorIsRoot?: boolean
  currentEmail?: string
}

const MODULES_UI = SIAC_MODULE_IDS.filter((m) => m !== 'STT_PUBLIC')

export function RolesPanel({
  users,
  canWrite,
  canDelete,
  actorIsRoot = false,
  currentEmail,
}: Props) {
  const [sel, setSel] = useState<SiacRole>('VENTANILLA')
  const [propuestas, setPropuestas] = useState<RoleProposal[]>([])
  const [propErr, setPropErr] = useState<string | null>(null)
  const [crearAbierto, setCrearAbierto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const [codigo, setCodigo] = useState('')
  const [etiqueta, setEtiqueta] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [alcance, setAlcance] = useState<'NACIONAL' | 'SEDE' | 'DIRECCION'>('NACIONAL')
  const [modulos, setModulos] = useState<SiacModuleId[]>([])
  const [justificacion, setJustificacion] = useState('')

  const rolesCatalogo = rolesVisiblesParaActor(actorIsRoot)
  const entry = SIAC_ROLE_CATALOG[sel]
  const mods = modulesForRole(sel)

  const conteoPorRol = useMemo(() => {
    const map = new Map<string, number>()
    for (const u of users) {
      for (const r of u.roles || []) {
        map.set(r, (map.get(r) || 0) + 1)
      }
    }
    return map
  }, [users])

  async function recargarPropuestas() {
    try {
      setPropErr(null)
      setPropuestas(await fetchRoleProposals())
    } catch (e) {
      setPropErr(
        e instanceof Error && /permission|insufficient/i.test(e.message)
          ? 'No se pudieron leer propuestas (rules de roleProposals no desplegadas o sin permiso).'
          : e instanceof Error
            ? e.message
            : 'Error al leer propuestas'
      )
    }
  }

  useEffect(() => {
    void recargarPropuestas()
  }, [])

  useEffect(() => {
    if (!actorIsRoot && sel === 'ROOT') setSel('VENTANILLA')
  }, [actorIsRoot, sel])

  function toggleModulo(id: SiacModuleId) {
    setModulos((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]))
  }

  async function enviarPropuesta() {
    const cod = codigo.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')
    if (!cod || cod.length < 3) {
      setMsg('El código debe tener al menos 3 caracteres (A-Z, 0-9, _).')
      return
    }
    if (!actorIsRoot && (cod === 'ROOT' || cod === 'OWNER')) {
      setMsg('Ese código está reservado.')
      return
    }
    if ((SIAC_ROLES as readonly string[]).includes(cod)) {
      setMsg(`El código ${cod} ya existe en el catálogo vigente.`)
      return
    }
    if (!etiqueta.trim()) {
      setMsg('Indique la etiqueta que verá el usuario.')
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      await crearRoleProposal(
        {
          codigo: cod,
          etiqueta: etiqueta.trim(),
          descripcion: descripcion.trim(),
          alcance,
          modulos,
          justificacion: justificacion.trim(),
          creadoPor: currentEmail,
        },
        currentEmail
      )
      setCrearAbierto(false)
      setCodigo('')
      setEtiqueta('')
      setDescripcion('')
      setModulos([])
      setJustificacion('')
      setMsg(`Propuesta ${cod} registrada. No otorga acceso hasta alinear roles.ts y firestore.rules.`)
      await recargarPropuestas()
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e)
      setMsg(
        /permission|insufficient/i.test(raw)
          ? 'Firestore rechazó la propuesta. Desplegá las rules (colección roleProposals).'
          : raw
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Los roles vigentes son un contrato de la aplicación. Esta ventana documenta alcances y
        módulos. Un rol nuevo se registra como <em>propuesta</em>: no aparece en el alta de
        usuarios ni abre pantallas hasta que TI lo implemente.{' '}
        <a
          className="font-semibold text-mtps-navy underline"
          href={manualsHref('manuales/usuarios/17-ROLES-Y-USUARIOS.md')}
        >
          Leer el manual de usuario
        </a>
        .
      </p>

      {msg ? (
        <p className="rounded border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950">{msg}</p>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-mtps-line bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Etiqueta</th>
              <th className="px-3 py-2">Alcance</th>
              <th className="px-3 py-2">Módulos</th>
              <th className="px-3 py-2">Usuarios</th>
              <th className="px-3 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rolesCatalogo.map((r) => {
              const c = SIAC_ROLE_CATALOG[r]
              const nMods = modulesForRole(r).filter((m) => m !== 'STT_PUBLIC').length
              return (
                <tr
                  key={r}
                  className={`cursor-pointer border-t border-slate-100 ${
                    sel === r ? 'bg-mtps-mist/60' : 'hover:bg-slate-50'
                  }`}
                  onClick={() => setSel(r)}
                >
                  <td className="px-3 py-2 font-mono text-xs font-semibold text-mtps-navy">{r}</td>
                  <td className="px-3 py-2">{c.etiqueta}</td>
                  <td className="px-3 py-2 text-xs">{c.alcance}</td>
                  <td className="px-3 py-2 text-xs">{nMods}</td>
                  <td className="px-3 py-2 tabular-nums">{conteoPorRol.get(r) || 0}</td>
                  <td className="px-3 py-2">
                    {c.reservado ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Reservado
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                        Vigente
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <section className="rounded-xl border border-mtps-line bg-white p-4">
        <h3 className="font-display text-base font-bold text-mtps-navy">
          {entry.etiqueta}{' '}
          <span className="font-mono text-xs font-normal text-slate-500">{entry.codigo}</span>
        </h3>
        <p className="mt-1 text-sm text-slate-700">{entry.descripcion}</p>
        <ul className="mt-3 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
          <li>
            <strong>Alcance territorial:</strong> {entry.alcance} — {entry.alcanceDetalle}
          </li>
          <li>
            <strong>Opera turnos:</strong> {entry.operaTurnos ? 'Sí' : 'No'}
          </li>
          <li>
            <strong>Escribe catálogo:</strong> {entry.escribeCatalogo ? 'Sí' : 'No'}
          </li>
          <li>
            <strong>Exige sede:</strong> {entry.requiereSede ? 'Sí (sedeIds)' : 'No'}
          </li>
          <li>
            <strong>Exige Dirección DG:</strong> {entry.requiereDireccionDg ? 'Sí (unidadIds)' : 'No'}
          </li>
          <li>
            <strong>Asignable hoy:</strong> {isReservedRole(sel) ? 'No (reservado)' : 'Sí, en Usuarios'}
          </li>
        </ul>

        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Acceso a módulos
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {MODULES_UI.map((m) => {
            const on = mods.includes(m)
            return (
              <span
                key={m}
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  on ? 'bg-mtps-navy text-white' : 'bg-slate-100 text-slate-400 line-through'
                }`}
              >
                {SIAC_MODULE_LABELS[m]}
              </span>
            )
          })}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
            Público kiosco/TV (sin sesión)
          </span>
        </div>
      </section>

      <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-sky-950">Propuestas de rol nuevo</h3>
          {canWrite ? (
            <button
              type="button"
              className="rounded bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white"
              onClick={() => setCrearAbierto((v) => !v)}
            >
              {crearAbierto ? 'Cerrar formulario' : 'Proponer rol'}
            </button>
          ) : (
            <span className="text-xs text-sky-800">Solo un administrador registra propuestas.</span>
          )}
        </div>

        {crearAbierto && canWrite ? (
          <div className="mt-3 space-y-2 rounded-lg border border-sky-100 bg-white p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs">
                <span className="mb-0.5 block font-medium">Código *</span>
                <input id="rolespanel-codigo" name="rolespanel-codigo"
                  className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono uppercase"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  placeholder="EJ. GESTOR_GRUPO"
                  disabled={busy}
                />
              </label>
              <label className="text-xs">
                <span className="mb-0.5 block font-medium">Etiqueta *</span>
                <input id="rolespanel-etiqueta" name="rolespanel-etiqueta"
                  className="w-full rounded border border-slate-300 px-2 py-1.5"
                  value={etiqueta}
                  onChange={(e) => setEtiqueta(e.target.value)}
                  placeholder="Gestor de grupo"
                  disabled={busy}
                />
              </label>
            </div>
            <label className="block text-xs">
              <span className="mb-0.5 block font-medium">Descripción</span>
              <textarea id="rolespanel-descripcion" name="rolespanel-descripcion"
                className="h-16 w-full rounded border border-slate-300 px-2 py-1.5"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                disabled={busy}
              />
            </label>
            <label className="block text-xs">
              <span className="mb-0.5 block font-medium">Alcance territorial</span>
              <select id="rolespanel-alcance" name="rolespanel-alcance"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                value={alcance}
                onChange={(e) => setAlcance(e.target.value as typeof alcance)}
                disabled={busy}
              >
                <option value="NACIONAL">Nacional</option>
                <option value="SEDE">Por sede (sedeIds)</option>
                <option value="DIRECCION">Por Dirección (unidadIds)</option>
              </select>
            </label>
            <div className="text-xs">
              <span className="mb-1 block font-medium">Módulos deseados</span>
              <div className="flex flex-wrap gap-2">
                {MODULES_UI.map((m) => (
                  <label key={m} className="flex items-center gap-1">
                    <input id={`rolespanel-m-${m}`} name={`rolespanel-m-${m}`}
                      type="checkbox"
                      checked={modulos.includes(m)}
                      onChange={() => toggleModulo(m)}
                      disabled={busy}
                    />
                    {SIAC_MODULE_LABELS[m]}
                  </label>
                ))}
              </div>
            </div>
            <label className="block text-xs">
              <span className="mb-0.5 block font-medium">Justificación</span>
              <input id="rolespanel-justificacion" name="rolespanel-justificacion"
                className="w-full rounded border border-slate-300 px-2 py-1.5"
                value={justificacion}
                onChange={(e) => setJustificacion(e.target.value)}
                placeholder="Para qué función / qué no cubre un rol vigente"
                disabled={busy}
              />
            </label>
            <button
              type="button"
              className="rounded bg-mtps-navy px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
              disabled={busy}
              onClick={() => void enviarPropuesta()}
            >
              Registrar propuesta
            </button>
          </div>
        ) : null}

        {propErr ? <p className="mt-2 text-xs text-amber-800">{propErr}</p> : null}

        {propuestas.length === 0 && !propErr ? (
          <p className="mt-2 text-xs text-sky-800">No hay propuestas registradas.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {propuestas.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-sky-100 bg-white px-2 py-1.5 text-xs"
              >
                <span>
                  <span className="font-mono font-semibold">{p.codigo}</span> · {p.etiqueta} ·{' '}
                  {p.alcance} · {p.estado}
                  {p.modulos.length ? ` · ${p.modulos.join(', ')}` : ''}
                </span>
                <span className="flex gap-2">
                  {canWrite && p.estado === 'PROPUESTA' ? (
                    <button
                      type="button"
                      className="text-amber-800 underline"
                      onClick={() => void descartarRoleProposal(p.id, currentEmail).then(recargarPropuestas)}
                    >
                      Descartar
                    </button>
                  ) : null}
                  {canDelete ? (
                    <button
                      type="button"
                      className="text-rose-700 underline"
                      onClick={() => void borrarRoleProposal(p.id, currentEmail).then(recargarPropuestas)}
                    >
                      Borrar
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
