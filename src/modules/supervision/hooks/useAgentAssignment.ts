import { useEffect, useState } from 'react'
import type { AgentAssignment } from '@/types/turnos'
import { assignmentActiva, subscribeAssignment } from '../api/presence'

export function useAgentAssignment(uid?: string) {
  const [assignment, setAssignment] = useState<AgentAssignment | null>(null)
  const [loading, setLoading] = useState(Boolean(uid))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!uid) {
      setAssignment(null)
      setLoading(false)
      return
    }
    setLoading(true)
    return subscribeAssignment(
      uid,
      (next) => {
        setAssignment(assignmentActiva(next) ? next : null)
        setLoading(false)
        setError(null)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )
  }, [uid])

  return { assignment, loading, error, remota: Boolean(assignment) }
}
