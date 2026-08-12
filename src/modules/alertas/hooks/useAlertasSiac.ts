import { useContext } from 'react'
import { AlertasContext, type AlertasContextValue } from './alertasContext'

export function useAlertasSiac(): AlertasContextValue {
  return useContext(AlertasContext)
}
