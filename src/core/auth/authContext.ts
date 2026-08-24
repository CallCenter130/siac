import { createContext } from 'react'
import type { User } from 'firebase/auth'
import type { SiacUserProfile } from '@/types/siac'
import type { SiacModuleId } from './roles'

export type AuthContextValue = {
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

export const AuthContext = createContext<AuthContextValue | null>(null)
