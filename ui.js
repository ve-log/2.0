import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X } from 'lucide-react';
export function Brand() {
    return (<div className="brand">
      <div className="brand-mark">VE<span>·</span></div>
      <div><b>VE-Log</b><small>BAUMASCHINENVERMIETUNG</small></div>
    </div>);
}
export function Modal({ title, onClose, children }) {
    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (<div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Schließen"><X /></button></div>
        {children}
      </div>
    </div>);
}
export function Field({ label, children }) {
    return <label className="field"><span>{label}</span>{children}</label>;
}
export function ErrorBox({ message }) {
    return message ? <div className="error-box" role="alert">{message}</div> : null;
}
export function DemoBanner() {
    return <div className="demo-banner">Demo-Vorschau: Firebase ist nicht verbunden – es werden keine Daten geladen oder gespeichert.</div>;
}
const ToastCtx = createContext(() => undefined);
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
    const [items, setItems] = useState([]);
    const push = useCallback((text, kind = 'ok') => {
        const id = Date.now() + Math.random();
        setItems(t => [...t, { id, text, kind }]);
        setTimeout(() => setItems(t => t.filter(x => x.id !== id)), 4500);
    }, []);
    return (<ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">{items.map(t => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}</div>
    </ToastCtx.Provider>);
}
