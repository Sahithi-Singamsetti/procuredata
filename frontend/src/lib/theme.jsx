import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} })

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

export function useTheme() {
  return useContext(ThemeContext)
}

// Chart colors need concrete values (SVG attributes can't resolve CSS vars reliably).
const CHART_THEMES = {
  light: {
    grid: '#ECEEF2',
    axis: '#8A8F98',
    primary: '#B7A6F4',
    secondary: '#9EDFC0',
    highlight: '#16A34A',
    accent: '#C8F169',
    series: ['#B7A6F4', '#8FC9F5', '#9EDFC0', '#F6C48E', '#F2A7C3', '#C8F169', '#A3B1F7', '#F7DF8B', '#9AD8E0', '#D4B8F0'],
    tooltipBg: '#FFFFFF',
    tooltipBorder: '#E6E8EC',
    tooltipText: '#14161A',
  },
  dark: {
    grid: '#262A33',
    axis: '#8B919C',
    primary: '#9D88F2',
    secondary: '#5FC99A',
    highlight: '#4ADE80',
    accent: '#C8F169',
    series: ['#9D88F2', '#62AEEA', '#5FC99A', '#E9A866', '#E688AC', '#B5DD55', '#8494F0', '#E2C35F', '#5CC0CC', '#BE98E8'],
    tooltipBg: '#1B1E25',
    tooltipBorder: '#2E333D',
    tooltipText: '#F2F3F5',
  },
}

export function useChartTheme() {
  const { theme } = useTheme()
  return CHART_THEMES[theme] || CHART_THEMES.light
}
