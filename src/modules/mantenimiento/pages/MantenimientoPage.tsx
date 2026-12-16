import { useState } from 'react'
import { canGestionarAlertas, canProponerMensajeCc, canPublicarAlertas, esAdminSedePuro, useAuth } from '@/core'
import { MOTIVOS_ALERTA } from '@/modules/alertas/lib/motivosAlerta'
import { MOTIVOS_ACCESO } from '@/core/ticketMotivo'
import { TicketMotivoCampos } from '@/modules/shared-ui/TicketMotivoCampos'
import { AuditLogPanel } from '../components/AuditLogPanel'
import { PanelAdminPausas } from '@/modules/pausas/components/PanelAdminPausas'
import { ConfigPanel } from '../components/ConfigPanel'
import { CopyPanel } from '../components/CopyPanel'
import { DispositivosPanel } from '../components/DispositivosPanel'
import { DocumentosPanel } from '../components/DocumentosPanel'
import { IdentidadPanel } from '../components/IdentidadPanel'
import { ListasPanel } from '../components/ListasPanel'
import { OrgColasPanel } from '../components/OrgColasPanel'
import { ManualesPanel } from '../components/ManualesPanel'
import { RoadmapPanel } from '../components/RoadmapPanel'
import { SecretosSiacPanel } from '../components/SecretosSiacPanel'
import { SedesPanel } from '../components/SedesPanel'
import { TicketPanel } from '../components/TicketPanel'
import { UsuariosPanel } from '../components/UsuariosPanel'
import { AlertasPanel } from '../components/AlertasPanel'
import { useListasMaestras, useListasMeta, useSedes } from '../hooks/useCatalog'
import {
  useDocumentoCmsAdmin,
  useIdentityAdmin,
  useIdentityVersions,
  useTicketTemplateAdmin,
  useUiCopyAdmin,
} from '../hooks/useCms'
import { useAuditLog } from '../hooks/useOps'
import { useDevices, useUsers } from '../hooks/useUsersDevices'

type TabId =
  | 'sedes'
  | 'listas'
  | 'org'
  | 'usuarios'
  | 'dispositivos'
  | 'ticket'
  | 'identidad'
  | 'auditoria'
  | 'config'
  | 'alertas'
  | 'roadmap'
  | 'manuales'
  | 'pausas'
  | 'secretos'
type IdentidadSubTabId = 'marca' | 'textos' | 'medios' | 'documento'

const TABS: { id: TabId; label: string }[] = [
  { id: 'sedes', label: 'Sedes' },
  { id: 'listas', label: 'Listas' },
  { id: 'org', label: 'Organización' },
  { id: 'dispositivos', label: 'Dispositivos' },
  { id: 'ticket', label: 'Ticket' },
  { id: 'identidad', label: 'Identidad' },
  { id: 'usuarios', label: 'Usuarios' },
  { id: 'alertas', label: 'Alertas' },
  { id: 'pausas', label: 'Pausas' },
  { id: 'auditoria', label: 'Auditoría' },
  { id: 'config', label: 'CONFIG' },
  { id: 'secretos', label: 'Secretos del sistema' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'manuales', label: 'Manuales' },
]

const IDENTIDAD_SUBTABS: { id: IdentidadSubTabId; label: string }[] = [
  { id: 'marca', label: 'Marca' },
  { id: 'textos', label: 'Textos' },
  { id: 'medios', label: 'Medios' },
  { id: 'documento', label: 'Documento' },
]

export function MantenimientoPage() {
  const [tab, setTab] = useState<TabId>('sedes')
  const [identidadSubTab, setIdentidadSubTab] = useState<IdentidadSubTabId>('marca')
  const auth = useAuth()
  const adminSedePuro = esAdminSedePuro(auth.profile?.roles)
  const sedeClave = adminSedePuro ? (auth.profile?.sedeIds || []).slice(0, 30).join(',') : ''
  const tabsVisibles = TABS.filter((t) => {
    if (t.id === 'auditoria') return auth.hasRole('ROOT') || auth.hasRole('AUDITOR')
    // Pausas: tiempos, cantidades y excesos. Edita ROOT/ADMIN (JEFE_CC lo hace desde Supervisión → Admin. de pausas).
    if (t.id === 'pausas') return auth.hasRole('ROOT') || auth.hasRole('ADMIN')
    // Secretos del sistema: solo ROOT (GAS vuelve a verificar el rol en cada llamada).
    if (t.id === 'secretos') return auth.hasRole('ROOT')
    if (!adminSedePuro) return true
    return t.id === 'sedes' || t.id === 'dispositivos' || t.id === 'usuarios' || t.id === 'alertas' || t.id === 'roadmap' || t.id === 'manuales'
  })
  const tabActiva = tabsVisibles.some((t) => t.id === tab) ? tab : 'sedes'

  const sedes = useSedes(true)
  const meta = useListasMeta(tabActiva === 'listas')
  const listas = useListasMaestras(tabActiva === 'listas')
  const users = useUsers(tabActiva === 'usuarios', sedeClave)
  const devices = useDevices(tabActiva === 'org' || tabActiva === 'dispositivos', sedeClave)
  const identity = useIdentityAdmin(tabActiva === 'identidad')
  const identityVersions = useIdentityVersions(tabActiva === 'identidad' && identidadSubTab === 'marca')
  const uiCopy = useUiCopyAdmin(tabActiva === 'identidad' && identidadSubTab === 'textos')
  const documento = useDocumentoCmsAdmin(tabActiva === 'identidad' && identidadSubTab === 'documento')
  const ticket = useTicketTemplateAdmin(tabActiva === 'ticket')
  const auditLog = useAuditLog(tabActiva === 'auditoria')
  const currentEmail = auth.user?.email || undefined
  const canEditDocumento = auth.hasRole('ROOT') || auth.hasRole('ADMIN_COMUNICACION')

  const showNoProfile = auth.ready && auth.profileReady && auth.user && !auth.profile
  const showNoWrite =
    auth.ready && auth.profileReady && auth.user && auth.profile && !auth.canWrite

  return (
    <div className="space-y-6">
      <header className="border-b border-mtps-line pb-3">
        <div>
          <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-mtps-navy">Mantenimiento</h1>
          <p className="mt-1 text-sm text-slate-600">
            Catálogo nacional SIAC
            {auth.canWrite ? ' · escritura habilitada' : ' · solo lectura'}
          </p>
        </div>
      </header>

      {auth.canWrite ||
      canGestionarAlertas(auth.profile) ||
      canPublicarAlertas(auth.profile) ||
      canProponerMensajeCc(auth.profile) ? (
        <TicketMotivoCampos
          motivos={tabActiva === 'alertas' ? MOTIVOS_ALERTA : MOTIVOS_ACCESO}
        />
      ) : null}

      {showNoProfile ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">Falta perfil de usuario en SIAC.</p>
          <p className="mt-1">Solicite el alta a un administrador del sistema e inicie sesión de nuevo.</p>
          <button
            type="button"
            className="mt-2 text-mtps-navy underline"
            onClick={() => void auth.reloadProfile()}
          >
            Reintentar leer perfil
          </button>
        </div>
      ) : null}

      {showNoWrite ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          Perfil sin permiso de escritura en Mantenimiento.
        </div>
      ) : null}

      <nav className="siac-sticky-subnav flex flex-wrap gap-1">
        {tabsVisibles.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-sm ${
              tabActiva === t.id
                ? 'border-b-2 border-mtps-navy font-bold text-mtps-navy'
                : 'text-slate-600 hover:text-mtps-navy'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <section>
        {tabActiva === 'sedes' ? (
          <SedesPanel
            sedes={sedes.data}
            loading={sedes.loading}
            error={sedes.error}
            canWrite={auth.canWrite}
            currentEmail={currentEmail}
            onReload={sedes.reload}
          />
        ) : null}
        {tabActiva === 'listas' ? (
          <ListasPanel
            meta={meta.data}
            listas={listas.data}
            sedes={sedes.data}
            loading={meta.loading || listas.loading}
            error={meta.error || listas.error}
            canWrite={auth.canWrite}
            currentEmail={currentEmail}
            onReload={() => {
              // Soft reload vía useAsyncCatalog: no desmonta el panel ni re-carga KB.
              meta.reload()
              listas.reload()
            }}
          />
        ) : null}
        {tabActiva === 'org' ? (
          <OrgColasPanel
            sedes={sedes.data}
            devices={devices.data}
            canWrite={auth.canWrite}
            currentEmail={currentEmail}
          />
        ) : null}
        {tabActiva === 'usuarios' ? (
          <UsuariosPanel
            sedes={sedes.data}
            users={users.data}
            loading={users.loading}
            error={users.error}
            canWrite={(auth.hasRole('ROOT') || auth.hasRole('ADMIN') || auth.hasRole('ADMIN_SEDE')) && auth.canWrite}
            canDelete={auth.hasRole('ROOT')}
            canWriteRoles={auth.canWrite && !adminSedePuro}
            actorIsRoot={auth.hasRole('ROOT')}
            actorRoles={auth.profile?.roles || []}
            actorSedeIds={auth.profile?.sedeIds || []}
            currentUid={auth.user?.uid}
            currentEmail={currentEmail}
            onReload={users.reload}
          />
        ) : null}
        {tabActiva === 'dispositivos' ? (
          <DispositivosPanel
            sedes={sedes.data}
            devices={devices.data}
            loading={devices.loading}
            error={devices.error}
            canWrite={auth.canWrite}
            currentEmail={currentEmail}
            onReload={devices.reload}
          />
        ) : null}
        {tabActiva === 'ticket' ? (
          <TicketPanel
            ticket={ticket.data}
            loading={ticket.loading}
            error={ticket.error}
            canWrite={auth.canWrite}
            currentEmail={currentEmail}
            onReload={ticket.reload}
          />
        ) : null}
        {tabActiva === 'identidad' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1 border-b border-mtps-line">
              {IDENTIDAD_SUBTABS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIdentidadSubTab(s.id)}
                  className={`px-3 py-1.5 text-sm ${
                    identidadSubTab === s.id
                      ? 'border-b-2 border-mtps-navy font-bold text-mtps-navy'
                      : 'text-slate-600 hover:text-mtps-navy'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {identidadSubTab === 'textos' ? (
              <CopyPanel
                copy={uiCopy.data}
                identity={identity.data}
                loading={uiCopy.loading}
                error={uiCopy.error}
                canWrite={auth.canWrite}
                currentEmail={currentEmail}
                onReload={uiCopy.reload}
              />
            ) : identidadSubTab === 'documento' ? (
              <DocumentosPanel
                documento={documento.data}
                loading={documento.loading}
                error={documento.error}
                canWrite={canEditDocumento}
                currentEmail={currentEmail}
                onReload={documento.reload}
              />
            ) : (
              <IdentidadPanel
                identity={identity.data}
                section={identidadSubTab}
                loading={identity.loading}
                error={identity.error}
                versions={identityVersions.data}
                versionsLoading={identityVersions.loading}
                canEdit={auth.hasRole('ROOT') || auth.hasRole('ADMIN_COMUNICACION')}
                currentEmail={currentEmail}
                onReload={identity.reload}
                onReloadVersions={identityVersions.reload}
              />
            )}
          </div>
        ) : null}
        {tabActiva === 'auditoria' ? (
          <AuditLogPanel
            canView={auth.hasRole('ROOT') || auth.hasRole('AUDITOR')}
            entries={auditLog.data}
            loading={auditLog.loading}
            error={auditLog.error}
            onReload={auditLog.reload}
          />
        ) : null}
        {tabActiva === 'alertas' ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Publicación manual con alcance por sede, dirección y jefatura, más mensajes Call
              Center con acuse de lectura. Historial en Firestore.
            </p>
            <AlertasPanel
              canWrite={canGestionarAlertas(auth.profile)}
              canPublicar={canPublicarAlertas(auth.profile)}
              soloProponerCc={
                canProponerMensajeCc(auth.profile) && !canPublicarAlertas(auth.profile)
              }
              currentEmail={currentEmail}
              currentUid={auth.profile?.uid || auth.user?.uid || undefined}
            />
          </div>
        ) : null}
        {tabActiva === 'config' ? (
          <ConfigPanel
            canRoot={auth.hasRole('ROOT')}
            currentUid={auth.user?.uid || undefined}
            canWrite={auth.canWrite}
            currentEmail={currentEmail}
          />
        ) : null}
        {tabActiva === 'secretos' && auth.hasRole('ROOT') ? <SecretosSiacPanel /> : null}
        {tabActiva === 'pausas' ? (
          <PanelAdminPausas
            areas={['CC', 'VENTANILLA', 'TOMA_TURNO']}
            vistas={['catalogo', 'autoriza', 'auditoria']}
          />
        ) : null}
        {tabActiva === 'roadmap' ? <RoadmapPanel /> : null}
        {tabActiva === 'manuales' ? <ManualesPanel /> : null}
      </section>
    </div>
  )
}
