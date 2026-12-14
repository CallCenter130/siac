import { Link, Navigate } from 'react-router-dom'
import { hasAnyRole, roleLabel, useAuth, useIdentity, useUiCopy } from '@/core'
import { resolverNombreColaborador } from '@/core/colaboradores/nombreColaboradorRegistrado'
import { STAFF_NAV_ITEMS, filterStaffNavItems } from '@/app/nav/staffNavItems'
import { DashboardWidgets } from '@/app/components/DashboardWidgets'

export function HomePage() {
  const auth = useAuth()
  const { t } = useUiCopy()
  const { identity } = useIdentity()
  // Saludo con el nombre según registro («NOMBRES APELLIDOS»); respaldo: usuario del correo.
  const correoPropio = auth.profile?.email || auth.user?.email || ''
  const name = correoPropio
    ? resolverNombreColaborador({
        email: correoPropio,
        nombreGuardado: [auth.profile?.nombres, auth.profile?.apellidos].filter(Boolean).join(' '),
      })
    : 'colaborador'

  // Agentes 130: SIAC abre directo en Call Center (no pasan por Inicio).
  const roles = auth.profile?.roles
  const esOperativoCc =
    auth.canAccess('CALLCENTER') &&
    hasAnyRole(roles, ['AGENTE_CC', 'SUPERVISOR_CC', 'JEFE_CC', 'CORREO_CC']) &&
    !hasAnyRole(roles, ['ROOT', 'ADMIN'])
  if (esOperativoCc) {
    return <Navigate to="/callcenter" replace />
  }

  // Solo módulos permitidos (sin Inicio en la grilla de accesos).
  const accesos = filterStaffNavItems(STAFF_NAV_ITEMS, (m) => auth.canAccess(m)).filter(
    (a) => a.to !== '/',
  )

  return (
    <div className="space-y-8">
      <section className="border border-mtps-line bg-mtps-paper px-6 py-8 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-mtps-navy/70">
          {t('home.gobierno')}
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold uppercase tracking-wide text-mtps-navy sm:text-4xl">
          {identity.nombreOficial}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-mtps-ink/80">{t('home.descripcion')}</p>
        <p className="mt-4 text-sm text-mtps-ink">
          Hola, <span className="font-semibold">{name}</span>
          {auth.profile?.roles?.length ? (
            <span className="text-mtps-ink/60"> · {auth.profile.roles.map(roleLabel).join(', ')}</span>
          ) : null}
        </p>
      </section>

      <DashboardWidgets />

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Accesos
        </h2>
        {accesos.length === 0 ? (
          <p className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            {t('home.sinModulos')}
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {accesos.map((a) => (
              <li key={a.to}>
                {a.openInNewTab ? (
                  <a
                    href={a.to}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block border border-mtps-line bg-white p-5 transition hover:border-mtps-navy/40 hover:bg-white"
                  >
                    <p className="font-semibold text-mtps-navy">{a.label}</p>
                    <p className="mt-1 text-sm text-slate-600">{a.desc}</p>
                    <p className="mt-2 text-[11px] font-medium text-mtps-navy/70">
                      Abre en pestaña nueva
                    </p>
                  </a>
                ) : (
                  <Link
                    to={a.to}
                    className="block border border-mtps-line bg-white p-5 transition hover:border-mtps-navy/40 hover:bg-white"
                  >
                    <p className="font-semibold text-mtps-navy">{a.label}</p>
                    <p className="mt-1 text-sm text-slate-600">{a.desc}</p>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="border border-dashed border-mtps-line bg-white/60 px-5 py-4 text-xs text-slate-500">
        {t('home.notaDispositivos')}
      </section>
    </div>
  )
}
