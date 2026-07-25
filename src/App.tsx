import { Routes, Route } from 'react-router-dom'
import { AppLayout } from '@/components/AppLayout'
import { HomePage } from '@/pages/HomePage'
import { MantenimientoPage } from '@/pages/MantenimientoPage'
import { KioscoPage } from '@/pages/KioscoPage'
import { TvPage } from '@/pages/TvPage'
import { VentanillaPage } from '@/pages/VentanillaPage'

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
