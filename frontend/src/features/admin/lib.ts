import { useEffect, useState } from 'react'
import { describeError } from '@/lib/api'

// A variant counts as "low" when this few units are left. The seed data has limited items of 5 and 3.
export const LOW_STOCK = 5

// Runs a request once when the component mounts. Give a component a `key` to run it again.
export function useLoad<T>(load: () => Promise<T>): { data: T | null; error: string } {
  const [state, setState] = useState<{ data: T | null; error: string }>({ data: null, error: '' })
  useEffect(() => {
    let cancelled = false
    load()
      .then((data) => {
        if (!cancelled) setState({ data, error: '' })
      })
      .catch((err) => {
        if (!cancelled) setState({ data: null, error: describeError(err) })
      })
    return () => {
      cancelled = true
    }
    // Runs once per mount on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return state
}
