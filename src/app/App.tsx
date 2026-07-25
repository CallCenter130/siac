import { Routes, Route } from 'react-router-dom'
import { AppLayout } from '@/app/layout/AppLayout'
import { HomePage } from '@/app/pages/HomePage'
import { MantenimientoPage } from '@/modules/mantenimiento'
import { KioscoPage, TvPage, VentanillaPage } from '@/modules/presencial'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="mantenimiento" element={<MantenimientoPage />} />
        <Route path="kiosco" element={<KioscoPage />} />
        <Route path="tv" element={<TvPage />} />
        <Route path="ventanilla" element={<VentanillaPage />} />
      </Route>
    </Routes>
  )
}
