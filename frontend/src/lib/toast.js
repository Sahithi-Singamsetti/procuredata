import { createContext, useContext } from 'react'

export const ToastContext = createContext(() => {})

// Returns notify(message, type, options), where type is 'success' (default), 'error' or 'info'.
// options.action = { label, onClick } adds a button to the toast, for example "Undo".
export function useToast() {
  return useContext(ToastContext)
}
