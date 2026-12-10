import { useCallback, useRef, useState } from 'react'
import { CircleCheck, CircleAlert, Info, X } from 'lucide-react'

import { ToastContext } from '../lib/toast.js'

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info }

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    (message, type = 'success', options = {}) => {
      const id = ++idRef.current
      const action = options.action || null
      setToasts((current) => [...current.slice(-3), { id, message, type, action }])
      // Toasts with a button stay a little longer, so there is time to use it.
      window.setTimeout(() => dismiss(id), type === 'error' || action ? 6500 : 3500)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toasts.map((toast) => {
          const Icon = ICONS[toast.type] || Info
          return (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
              <Icon size={18} />
              <span>{toast.message}</span>
              {toast.action && (
                <button
                  type="button"
                  className="toast-action"
                  onClick={() => {
                    dismiss(toast.id)
                    toast.action.onClick()
                  }}
                >
                  {toast.action.label}
                </button>
              )}
              <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification">
                <X size={15} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
