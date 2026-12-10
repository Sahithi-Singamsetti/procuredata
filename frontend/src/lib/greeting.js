import { CloudSun, Coffee, Moon, Sparkles, Sunrise, Sunset } from 'lucide-react'

import { formatNumber } from './format.js'

// A friendly, time-aware greeting for the top of the dashboard.
// `pending` is the supplier review count, or null while it is still loading.
export function getGreeting(name, pending, now = new Date()) {
  const hour = now.getHours()
  const day = now.getDay() // 0 = Sunday
  const who = name ? `, ${name}` : ''

  let greeting
  if (hour >= 5 && hour < 12) {
    greeting = {
      icon: day === 1 ? Coffee : Sunrise,
      tone: 'peach',
      title: `Good morning${who}`,
      note: day === 1 ? 'New week, clean slate. Coffee first, then data.' : 'Fresh coffee, fresh data. Let’s make it a tidy one.',
    }
  } else if (hour >= 12 && hour < 17) {
    greeting = {
      icon: day === 5 ? Sparkles : CloudSun,
      tone: 'sky',
      title: `Good afternoon${who}`,
      note: day === 5 ? 'Friday afternoon: the weekend is almost here.' : 'Halfway there. Keep that momentum going.',
    }
  } else if (hour >= 17 && hour < 22) {
    greeting = {
      icon: Sunset,
      tone: 'lavender',
      title: `Good evening${who}`,
      note: `Almost done for the day${who}. Wrap up and log off on time.`,
    }
  } else {
    greeting = {
      icon: Moon,
      tone: 'lavender',
      title: `Working late${who}?`,
      note: 'Burning the midnight oil. Don’t forget to rest.',
    }
  }

  if (pending != null) {
    greeting.task =
      pending > 0
        ? `${formatNumber(pending)} supplier ${pending === 1 ? 'pair is' : 'pairs are'} waiting for your review.`
        : 'The supplier review queue is clear. Nice work!'
  }
  return greeting
}
