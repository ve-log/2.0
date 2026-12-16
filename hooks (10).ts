import { useEffect, useState, type DependencyList } from 'react'
import { onSnapshot, type Query } from 'firebase/firestore'

export interface Live<T> { data: T[]; loading: boolean; error: string }

/** Live-Abfrage; `make` darf null liefern (keine Berechtigung / Demo-Modus). */
export function useLiveQuery<T>(make: () => Query | null, deps: DependencyList): Live<T> {
  const [state, setState] = useState<Live<T>>({ data: [], loading: true, error: '' })
  useEffect(() => {
    const q = make()
    if (!q) { setState({ data: [], loading: false, error: '' }); return }
    setState(s => ({ ...s, loading: true }))
    return onSnapshot(
      q,
      snap => setState({ data: snap.docs.map(d => ({ id: d.id, ...d.data() }) as T), loading: false, error: '' }),
      err => setState({ data: [], loading: false,
        error: err.code === 'permission-denied' ? 'Keine Berechtigung für diese Daten.' : 'Daten konnten nicht geladen werden.' })
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}
