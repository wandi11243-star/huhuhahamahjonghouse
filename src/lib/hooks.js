import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api.js'

// Ambil data berkala. Berhenti saat tab tersembunyi supaya hemat kuota dan request.
export function usePoll(path, ms = 3000) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const alive = useRef(true)
  const load = useCallback(async () => {
    if (!path) return
    try {
      const d = await api(path)
      if (alive.current) { setData(d); setError(null) }
    } catch (e) { if (alive.current) setError(e) }
  }, [path])
  useEffect(() => {
    alive.current = true
    load()
    if (!ms) return () => { alive.current = false }
    const id = setInterval(() => { if (!document.hidden) load() }, ms)
    return () => { alive.current = false; clearInterval(id) }
  }, [load, ms])
  return { data, error, reload: load, setData }
}
export function useNow(ms = 1000) {
  const [t, set] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => set(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return t
}
