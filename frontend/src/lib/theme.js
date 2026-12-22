import { createContext, useContext } from 'react'

export const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} })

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
    // Two-line comparisons (e.g. precision vs recall); checked for colour-blind separation.
    compare: ['#7C5CE0', '#D97706'],
    // Light to strong, with a text colour that reads on each step (checked for contrast).
    scale: [
      { fill: '#B3A1F5', text: '#14161A' },
      { fill: '#8C70E6', text: '#0B0C0F' },
      { fill: '#5B38C4', text: '#FFFFFF' },
    ],
    fair: '#0D9488',
    overpaid: '#DC2626',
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
    compare: ['#9D88F2', '#CC8333'],
    scale: [
      { fill: '#5A4DA3', text: '#FFFFFF' },
      { fill: '#7D69D6', text: '#FFFFFF' },
      { fill: '#B5A6FA', text: '#14161A' },
    ],
    fair: '#1FA392',
    overpaid: '#F0626A',
    tooltipBg: '#1B1E25',
    tooltipBorder: '#2E333D',
    tooltipText: '#F2F3F5',
  },
}

export function useChartTheme() {
  const { theme } = useTheme()
  return CHART_THEMES[theme] || CHART_THEMES.light
}
