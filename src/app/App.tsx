import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from '@/core'
import { StaffAuthGate } from '@/app/layout/StaffAuthGate'
import { HomePage } from '@/app/pages/HomePage'
import { MantenimientoPage } from '@/modules/mantenimiento'
import { KioscoPage, TvPage, VentanillaPage } from '@/modules/presencial'

export default function App() {
  return (
    <Routes>
      {/* Dispositivos: sin login de personal (gate por ?d= en preprod) */}
      <Route path="kiosco" element={<KioscoPage />} />
      <Route path="tv" element={<TvPage />} />

      {/* Personal: nada visible hasta autenticar @mtps.gob.sv */}
      <Route element={<StaffAuthGate />}>
        <Route index element={<HomePage />} />
        <Route
          path="mantenimiento"
          element={
            <RequireAuth module="MANTENIMIENTO">
              <MantenimientoPage />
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
      </Route>
    </Routes>
  )
}
