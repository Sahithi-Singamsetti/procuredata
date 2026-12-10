import { createContext, useContext } from 'react'

export const ToastContext = createContext(() => {})

// Returns notify(message, type), where type is 'success' (default), 'error' or 'info'.
export function useToast() {
  return useContext(ToastContext)
}
