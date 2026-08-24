import { Route, Routes } from 'react-router-dom'
import { RequireAuth, useIdentity } from '@/core'
import { StaffAuthGate } from '@/app/layout/StaffAuthGate'
import { HomePage } from '@/app/pages/HomePage'
import { NotFoundPage } from '@/app/pages/NotFoundPage'
import { AtusPage } from '@/modules/atus'
import { CallCenterPage, SeguimientoCitaPage } from '@/modules/callcenter'
import { ConocimientoPage } from '@/modules/conocimiento'
import { ManualesPage, MantenimientoPage } from '@/modules/mantenimiento'
import { CalculadoraPage, NormativaPage } from '@/modules/normativa'
import { AlertasGestionPage } from '@/modules/alertas/pages/AlertasGestionPage'
import { ConsultaTurnoPage, KioscoPage, TvPage, VentanillaPage } from '@/modules/presencial'
import { SupervisionPage } from '@/modules/supervision'
import { ConfirmProvider } from '@/modules/shared-ui'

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

        {/* Calculadora: link dedicado (como /tv) + correo autorizado */}
        <Route path="calculadora" element={<CalculadoraPage />} />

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
          <Route
            path="normativa"
            element={
              <RequireAuth module="NORMATIVA">
                <NormativaPage />
              </RequireAuth>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ConfirmProvider>
  )
}
