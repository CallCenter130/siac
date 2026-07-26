import { Route, Routes } from 'react-router-dom'
import { RequireAuth } from '@/core'
import { AppLayout } from '@/app/layout/AppLayout'
import { HomePage } from '@/app/pages/HomePage'
import { MantenimientoPage } from '@/modules/mantenimiento'
import { KioscoPage, TvPage, VentanillaPage } from '@/modules/presencial'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route
          path="mantenimiento"
          element={
            <RequireAuth module="MANTENIMIENTO">
              <MantenimientoPage />
            </RequireAuth>
          }
        />
        <Route path="kiosco" element={<KioscoPage />} />
        <Route path="tv" element={<TvPage />} />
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
