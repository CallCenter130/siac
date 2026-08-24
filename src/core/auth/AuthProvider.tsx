/**
 * Auth SIAC — personal @mtps.gob.sv (Google o email/contraseña)
 *
 * Hosting (`siac-mtps.web.app`) usa el mismo popup que localhost.
 * Motivo: `authDomain` = `mtpssv.firebaseapp.com` ≠ origen del sitio custom;
 * `signInWithRedirect` + `getRedirectResult` fallan o vuelven sin sesión
 * (último acceso Auth no se actualiza). COOP en firebase.json ya permite popups.
 *
 * @see docs/06-rbac-acceso-modulos.md
 */

import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { SiacUserProfile } from '@/types/siac'
import { getFirebaseAuth } from '../firebase'
import { resolveStaffProfile } from './claimUserInvite'
import {
  canAccessModule,
  hasAnyRole,
  isWriteAdmin,
  type SiacModuleId,
} from './roles'
import { canGestionarAlertas } from './fichaPersonal'

export { loadUserProfile } from './userProfile'

export const MTPS_DOMAIN = '@mtps.gob.sv'

function assertMtpsEmail(email: string): void {
  if (!email.toLowerCase().endsWith(MTPS_DOMAIN)) {
    throw new Error('Solo cuentas @mtps.gob.sv')
  }
}

/**
 * Popup en todos los orígenes (local + Hosting).
 * Redirect solo si se fuerza con VITE_AUTH_GOOGLE_REDIRECT=S (y authDomain alineado al host).
 */
function preferGoogleRedirect(): boolean {
  if (typeof window === 'undefined') return false
  return String(import.meta.env.VITE_AUTH_GOOGLE_REDIRECT || 'N').toUpperCase() === 'S'
}

type AuthContextValue = {
  user: User | null
  profile: SiacUserProfile | null
  ready: boolean
  profileReady: boolean
  isAuthenticated: boolean
  /** Auth OK + users/{uid} activo con al menos un rol de módulo operativo. */
  isStaffRegistered: boolean
  canWrite: boolean
  error: string | null
  loginWithGoogle: () => Promise<void>
  loginWithPassword: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  reloadProfile: () => Promise<void>
  hasRole: (...roles: string[]) => boolean
  canAccess: (moduleId: SiacModuleId) => boolean
  login: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<SiacUserProfile | null>(null)
  const [ready, setReady] = useState(false)
  const [profileReady, setProfileReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const auth = getFirebaseAuth()
    let cancelled = false

    // Compat: si algún build viejo dejó un redirect a medias
    getRedirectResult(auth)
      .then(async (result) => {
        if (cancelled || !result?.user) return
        try {
          assertMtpsEmail(result.user.email || '')
        } catch (err: unknown) {
          await signOut(auth).catch(() => undefined)
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Solo cuentas @mtps.gob.sv')
          }
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Error al volver de Google'
          if (!/missing.*initial.*state|no.*redirect/i.test(msg)) {
            setError(msg)
          }
        }
      })

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u?.email && !u.email.toLowerCase().endsWith(MTPS_DOMAIN)) {
        await signOut(auth)
        if (!cancelled) {
          setUser(null)
          setError('Solo cuentas @mtps.gob.sv')
          setReady(true)
        }
        return
      }
      if (!cancelled) {
        setUser(u)
        setReady(true)
      }
    })

    return () => {
      cancelled = true
      unsub()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!user) {
      setProfile(null)
      setProfileReady(true)
      return
    }
    setProfileReady(false)
    resolveStaffProfile(user)
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setProfile(null)
          setError(err instanceof Error ? err.message : 'No se pudo resolver perfil SIAC')
        }
      })
      .finally(() => {
        if (!cancelled) setProfileReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const loginWithGoogle = useCallback(async () => {
    setError(null)
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ hd: 'mtps.gob.sv', prompt: 'select_account' })
    const auth = getFirebaseAuth()
    try {
      if (preferGoogleRedirect()) {
        await signInWithRedirect(auth, provider)
        return
      }
      const result = await signInWithPopup(auth, provider)
      assertMtpsEmail(result.user.email || '')
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes('@mtps.gob.sv')) {
        await signOut(auth).catch(() => undefined)
      }
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión')
    }
  }, [])

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    setError(null)
    try {
      const normalized = email.trim().toLowerCase()
      assertMtpsEmail(normalized)
      await signInWithEmailAndPassword(getFirebaseAuth(), normalized, password)
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : ''
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError(
          'Credencial inválida. Esta cuenta puede ser solo Google (sin contraseña en Firebase). Usá «Continuar con Google» o vinculá Email/Password en Authentication → Users.'
        )
        return
      }
      setError(err instanceof Error ? err.message : 'Usuario o contraseña incorrectos')
    }
  }, [])

  const logout = useCallback(async () => {
    setError(null)
    await signOut(getFirebaseAuth())
  }, [])

  const reloadProfile = useCallback(async () => {
    if (!user) {
      setProfile(null)
      return
    }
    setProfileReady(false)
    try {
      setProfile(await resolveStaffProfile(user))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo resolver perfil SIAC')
    } finally {
      setProfileReady(true)
    }
  }, [user])

  // Estabiliza la referencia: sin esto el value del contexto se recrea en cada render
  // y arrastra a todos los consumidores (Ventanilla, TV, Supervisión).
  const roles = useMemo(
    () => (profile?.activo === false ? [] : profile?.roles),
    [profile?.activo, profile?.roles]
  )
  const isAuthenticated = Boolean(user?.email?.toLowerCase().endsWith(MTPS_DOMAIN))
  const isStaffRegistered = Boolean(
    isAuthenticated &&
      profile &&
      profile.activo !== false &&
      (canAccessModule(roles, 'MANTENIMIENTO') ||
        canAccessModule(roles, 'VENTANILLA') ||
        canAccessModule(roles, 'ATUS') ||
        canAccessModule(roles, 'SUPERVISION') ||
        canAccessModule(roles, 'CALLCENTER') ||
        canAccessModule(roles, 'NORMATIVA') ||
        canAccessModule(roles, 'CONOCIMIENTO'))
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      ready,
      profileReady,
      isAuthenticated,
      isStaffRegistered,
      canWrite: isWriteAdmin(roles),
      error,
      loginWithGoogle,
      loginWithPassword,
      login: loginWithGoogle,
      logout,
      reloadProfile,
      hasRole: (...r) => hasAnyRole(roles, r),
      canAccess: (moduleId) => {
        if (moduleId === 'ALERTAS') return canGestionarAlertas(profile)
        return canAccessModule(roles, moduleId)
      },
    }),
    [
      user,
      profile,
      ready,
      profileReady,
      isAuthenticated,
      isStaffRegistered,
      roles,
      error,
      loginWithGoogle,
      loginWithPassword,
      logout,
      reloadProfile,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider')
  }
  return ctx
}
