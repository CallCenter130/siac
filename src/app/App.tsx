import { lazy, Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import { RequireAuth, useIdentity } from '@/core'
import { StaffAuthGate } from '@/app/layout/StaffAuthGate'
import { HomePage } from '@/app/pages/HomePage'
import { NotFoundPage } from '@/app/pages/NotFoundPage'
import { AtusPage } from '@/modules/atus'
import { CallCenterPage, RankingCcPage, SeguimientoCitaPage } from '@/modules/callcenter'
import { ConocimientoPage } from '@/modules/conocimiento'
import { ManualesPage, MantenimientoPage } from '@/modules/mantenimiento'
import { AlertasGestionPage } from '@/modules/alertas/pages/AlertasGestionPage'
import { ConsultaTurnoPage, KioscoPage, TvPage, VentanillaPage } from '@/modules/presencial'
import { SupervisionPage } from '@/modules/supervision'
import { ConfirmProvider } from '@/modules/shared-ui'

const CalculadoraPage = lazy(() =>
  import('@/modules/normativa/pages/CalculadoraPage').then((m) => ({ default: m.CalculadoraPage })),
)
const BuscadorPage = lazy(() =>
  import('@/modules/normativa/pages/BuscadorPage').then((m) => ({ default: m.BuscadorPage })),
)
const NormativaLinkPage = lazy(() =>
  import('@/modules/normativa/pages/NormativaLinkPage').then((m) => ({ default: m.NormativaLinkPage })),
)

function LazyScreen({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="p-6 text-[15.5px] text-black">Cargando…</p>}>{children}</Suspense>
}

export default function App() {
  // Aplica identity/current (colores/tipografía) como variables CSS en toda la app,
  // incluye rutas públicas (Kiosco/TV/Login) — ver src/core/cms/theme.ts.
  useIdentity()

  return (
    <ConfirmProvider>
      <Routes>
        {/* Dispositivos: sin login de personal (gate por ?d= en preprod).
            `kiosko` es alias: es la grafía natural en español y ya se tecleó por error. */}
        <Route path="kiosco" element={<KioscoPage />} />
        <Route path="kiosko" element={<KioscoPage />} />
        <Route path="tv" element={<TvPage />} />

        {/* Ranking · vivo para incrustar en la pantalla de pared (iframe). NO es público:
            exige sesión SIAC y rol (agente CC, supervisión, jefatura, ADMIN, ROOT). Es la única ruta
            cuya cabecera de Hosting permite ser enmarcada por otro origen (ver firebase.json). */}
        <Route path="ranking-cc" element={<RankingCcPage />} />

        {/* Normativa / Calculadora / Buscador: link dedicado (como /tv) + correo autorizado */}
        <Route
          path="normativa"
          element={
            <LazyScreen>
              <NormativaLinkPage />
            </LazyScreen>
          }
        />
        <Route
          path="calculadora"
          element={
            <LazyScreen>
              <CalculadoraPage />
            </LazyScreen>
          }
        />
        <Route
          path="buscador"
          element={
            <LazyScreen>
              <BuscadorPage />
            </LazyScreen>
          }
        />

        {/* Fila virtual del ciudadano en su móvil: sin login, solo lee proyecciones sin PII. */}
        <Route path="consulta" element={<ConsultaTurnoPage />} />
        {/* Cita presencial Call Center: espejo público sin PII. */}
        <Route path="seguimiento" element={<SeguimientoCitaPage />} />

        {/* Personal: nada visible hasta autenticar @mtps.gob.sv */}
        <Route element={<StaffAuthGate />}>
          <Route index element={<HomePage />} />
          <Route
            path="manuales"
            element={
              <RequireAuth>
                <ManualesPage />
              </RequireAuth>
            }
          />
          <Route
            path="mantenimiento"
            element={
              <RequireAuth module="MANTENIMIENTO">
                <MantenimientoPage />
              </RequireAuth>
            }
          />
          <Route
            path="conocimiento"
            element={
              <RequireAuth module="CONOCIMIENTO">
                <ConocimientoPage />
              </RequireAuth>
            }
          />
          <Route
            path="alertas"
            element={
              <RequireAuth module="ALERTAS">
                <AlertasGestionPage />
              </RequireAuth>
            }
          />
          <Route
            path="ventanilla"
            element={
              <RequireAuth module="VENTANILLA">
                <VentanillaPage />
              </RequireAuth>
            }
          />
          <Route
            path="atus"
            element={
              <RequireAuth module="ATUS">
                <AtusPage />
              </RequireAuth>
            }
          />
          <Route
            path="supervision"
            element={
              <RequireAuth module="SUPERVISION">
                <SupervisionPage />
              </RequireAuth>
            }
          />
          <Route
            path="callcenter"
            element={
              <RequireAuth module="CALLCENTER">
                <CallCenterPage />
              </RequireAuth>
            }
          />
          {/* /call y /cc: aliases — antes caían en NotFound y filtraban el catálogo de rutas. */}
          <Route
            path="call"
            element={
              <RequireAuth module="CALLCENTER">
                <CallCenterPage />
              </RequireAuth>
            }
          />
          <Route
            path="cc"
            element={
              <RequireAuth module="CALLCENTER">
                <CallCenterPage />
              </RequireAuth>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ConfirmProvider>
  )
}
