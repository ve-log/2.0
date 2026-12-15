import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
/** Live-Abfrage; `make` darf null liefern (keine Berechtigung / Demo-Modus). */
export function useLiveQuery(make, deps) {
    const [state, setState] = useState({ data: [], loading: true, error: '' });
    useEffect(() => {
        const q = make();
        if (!q) {
            setState({ data: [], loading: false, error: '' });
            return;
        }
        setState(s => ({ ...s, loading: true }));
        return onSnapshot(q, snap => setState({ data: snap.docs.map(d => ({ id: d.id, ...d.data() })), loading: false, error: '' }), err => setState({ data: [], loading: false,
            error: err.code === 'permission-denied' ? 'Keine Berechtigung für diese Daten.' : 'Daten konnten nicht geladen werden.' }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    return state;
}
