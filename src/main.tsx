import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from '@/app/App'
import { AuthProvider, FichaPersonalConfigProvider, SystemStatusProvider } from '@/core'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SystemStatusProvider>
          <FichaPersonalConfigProvider>
            <App />
          </FichaPersonalConfigProvider>
        </SystemStatusProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)
