import { useCallback, useEffect, useState } from 'react'

import { ThemeContext } from '../lib/theme.js'

function getInitialTheme() {
  try {
    const stored = localStorage.getItem('pd-theme')
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Storage may be unavailable (private mode).
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('pd-theme', theme)
    } catch {
      // Ignore storage failures.
    }
  }, [theme])

  const toggleTheme = useCallback(
    () => setTheme((current) => (current === 'dark' ? 'light' : 'dark')),
    [],
  )

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
