import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/** Permite a RequireAuth avisar al shell (AppLayout) que la sección actual está denegada. */
type Ctx = { denied: boolean; setDenied: (v: boolean) => void }
const AccessDeniedContext = createContext<Ctx>({ denied: false, setDenied: () => {} })

export function AccessDeniedProvider({ children }: { children: ReactNode }) {
  const [denied, setDenied] = useState(false)
  return (
    <AccessDeniedContext.Provider value={{ denied, setDenied }}>{children}</AccessDeniedContext.Provider>
  )
}

export function useAccessDenied(): boolean {
  return useContext(AccessDeniedContext).denied
}

/** Marca la sección como denegada mientras el componente esté montado con active=true. */
export function useReportAccessDenied(active: boolean) {
  const { setDenied } = useContext(AccessDeniedContext)
  useEffect(() => {
    setDenied(active)
    return () => setDenied(false)
  }, [active, setDenied])
}
