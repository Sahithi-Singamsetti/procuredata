import { useEffect, useState } from 'react'

// Values kept in memory while the app is open, so a page shows the same
// results when you leave it and come back. A browser refresh clears them.
// Kept in memory (not localStorage) because it can hold File objects and large results.
const store = new Map()

export function usePageState(key, initial) {
  const [value, setValue] = useState(() => (store.has(key) ? store.get(key) : initial))

  useEffect(() => {
    store.set(key, value)
  }, [key, value])

  return [value, setValue]
}
