import { useCallback, useSyncExternalStore } from 'react'

// The signed-in person's profile. There is no login system yet, so it lives in
// this browser's localStorage and every part of the app reads the same copy.
const KEY = 'pd-profile'
const EVENT = 'procuredata:profile-changed'

export const DEFAULT_PROFILE = { name: 'Sahithi', role: 'Admin', team: 'Procurement analytics' }

let cached = null
let cachedRaw

function read() {
  let raw = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    // Storage can be unavailable (private mode): fall back to the default profile.
  }
  if (raw !== cachedRaw || !cached) {
    cachedRaw = raw
    try {
      cached = { ...DEFAULT_PROFILE, ...(raw ? JSON.parse(raw) : {}) }
    } catch {
      cached = DEFAULT_PROFILE
    }
  }
  return cached
}

function subscribe(callback) {
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(EVENT, callback)
    window.removeEventListener('storage', callback)
  }
}

export function useProfile() {
  const profile = useSyncExternalStore(subscribe, read, () => DEFAULT_PROFILE)
  const update = useCallback((changes) => {
    const next = { ...read(), ...changes }
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Not saved, but the change event still updates this visit.
    }
    cached = next
    window.dispatchEvent(new Event(EVENT))
  }, [])
  return [profile, update]
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || ''
}
