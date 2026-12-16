import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import Upload from './pages/Upload';
import './styles.css';
// Öffentliche Foto-Upload-Seite (QR-Code): #/upload/<token> – ohne Login, ohne Anwendungs-Shell.
const m = window.location.hash.match(/^#\/upload\/([A-Za-z0-9]+)/);
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode>{m ? <Upload token={m[1].toLowerCase()}/> : <App />}</React.StrictMode>);
if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => { void navigator.serviceWorker.register('./sw.js').catch(() => undefined); });
}
