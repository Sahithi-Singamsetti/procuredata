import { CloudSun, Coffee, Moon, Sparkles, Sunrise, Sunset } from 'lucide-react'

// A friendly, time-aware greeting for the top of the dashboard.
export function getGreeting(name, now = new Date()) {
  const hour = now.getHours()
  const day = now.getDay() // 0 = Sunday
  const who = name ? `, ${name}` : ''

  let greeting
  if (hour >= 5 && hour < 12) {
    greeting = {
      icon: day === 1 ? Coffee : Sunrise,
      tone: 'peach',
      title: `Good morning${who}`,
    }
  } else if (hour >= 12 && hour < 17) {
    greeting = {
      icon: day === 5 ? Sparkles : CloudSun,
      tone: 'sky',
      title: `Good afternoon${who}`,
    }
  } else if (hour >= 17 && hour < 22) {
    greeting = {
      icon: Sunset,
      tone: 'lavender',
      title: `Good evening${who}`,
    }
  } else {
    greeting = {
      icon: Moon,
      tone: 'lavender',
      title: `Working late${who}?`,
    }
  }

  return greeting
}
