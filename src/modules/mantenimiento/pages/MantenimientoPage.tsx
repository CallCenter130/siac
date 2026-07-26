import { useState } from 'react'
import { useAuth } from '@/core'
import { ConfigPanel } from '../components/ConfigPanel'
import { DispositivosPanel } from '../components/DispositivosPanel'
import { ListasPanel } from '../components/ListasPanel'
import { OrgColasPanel } from '../components/OrgColasPanel'
import { SedesPanel } from '../components/SedesPanel'
import { UsuariosPanel } from '../components/UsuariosPanel'
import { useListasMaestras, useListasMeta, useSedes } from '../hooks/useCatalog'
import { useDevices, useUsers } from '../hooks/useUsersDevices'

type TabId = 'sedes' | 'listas' | 'org' | 'usuarios' | 'dispositivos' | 'config'

const TABS: { id: TabId; label: string }[] = [
  { id: 'sedes', label: 'Sedes' },
  { id: 'listas', label: 'Listas' },
  { id: 'org', label: 'Org / colas' },
  { id: 'usuarios', label: 'Usuarios' },
  { id: 'dispositivos', label: 'Dispositivos' },
  { id: 'config', label: 'CONFIG' },
]

export function MantenimientoPage() {
  const [tab, setTab] = useState<TabId>('sedes')
  const auth = useAuth()
  const sedes = useSedes()
  const meta = useListasMeta()
  const listas = useListasMaestras()
  const users = useUsers()
  const devices = useDevices()

  const showNoProfile = auth.ready && auth.profileReady && auth.user && !auth.profile
  const showNoWrite =
    auth.ready && auth.profileReady && auth.user && auth.profile && !auth.canWrite

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mantenimiento</h1>
          <p className="mt-1 text-sm text-slate-600">
            Catálogo nacional SIAC · Firestore DB <code>siac</code>
            {auth.canWrite ? ' · escritura habilitada' : ' · lectura (+ escritura ROOT/ADMIN)'}
          </p>
        </div>
        <div className="text-right text-sm text-slate-600">
          {auth.profileReady && auth.profile ? (
            <>
              <p className="text-xs">Roles: {auth.profile.roles.join(', ') || '—'}</p>
              <p className="font-mono text-[10px] text-slate-400">{auth.user?.uid}</p>
            </>
          ) : null}
        </div>
      </header>

      {showNoProfile ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">
            Falta perfil <code>users/{'{uid}'}</code>
          </p>
          <pre className="mt-2 overflow-x-auto rounded bg-white/80 p-2 text-xs">
{`$env:GOOGLE_APPLICATION_CREDENTIALS = "D:\\ruta\\sa.json"
$env:ROOT_UID = "${auth.user?.uid || 'pegaElUid'}"
$env:ROOT_EMAIL = "${auth.user?.email || 'tu@mtps.gob.sv'}"
npm run seed:root`}
          </pre>
          <button
            type="button"
            className="mt-2 text-emerald-800 underline"
            onClick={() => void auth.reloadProfile()}
          >
            Reintentar leer perfil
          </button>
        </div>
      ) : null}

      {showNoWrite ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          Perfil sin rol ROOT/ADMIN. Roles: {(auth.profile?.roles || []).join(', ') || '(vacío)'}.
        </div>
      ) : null}

      <nav className="flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-sm ${
              tab === t.id
                ? 'border-b-2 border-emerald-700 font-medium text-emerald-800'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <section>
        {tab === 'sedes' ? (
          <SedesPanel
            sedes={sedes.data}
            loading={sedes.loading}
            error={sedes.error}
            canWrite={auth.canWrite}
            onReload={sedes.reload}
          />
        ) : null}
        {tab === 'listas' ? (
          <ListasPanel
            meta={meta.data}
            listas={listas.data}
            loading={meta.loading || listas.loading}
            error={meta.error || listas.error}
            onReload={() => {
              meta.reload()
              listas.reload()
            }}
          />
        ) : null}
        {tab === 'org' ? <OrgColasPanel sedes={sedes.data} canWrite={auth.canWrite} /> : null}
        {tab === 'usuarios' ? (
          <UsuariosPanel
            sedes={sedes.data}
            users={users.data}
            loading={users.loading}
            error={users.error}
            canWrite={auth.canWrite && auth.hasRole('ROOT')}
            onReload={users.reload}
          />
        ) : null}
        {tab === 'dispositivos' ? (
          <DispositivosPanel
            sedes={sedes.data}
            devices={devices.data}
            loading={devices.loading}
            error={devices.error}
            canWrite={auth.canWrite}
            onReload={devices.reload}
          />
        ) : null}
        {tab === 'config' ? <ConfigPanel /> : null}
      </section>
    </div>
  )
}
