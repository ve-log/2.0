import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import Upload from './pages/Upload';
import MachineQrPage from './pages/MachineQr';
import { AuthProvider } from './auth';
import './styles.css';
// Öffentliche Foto-Upload-Seite (QR-Code): #/upload/<token> – ohne Login, ohne Anwendungs-Shell.
const m = window.location.hash.match(/^#\/upload\/([A-Za-z0-9]+)/);
const params = new URLSearchParams(window.location.search);
const machineQr = params.has('machine') && !params.has('area');
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode>{m ? <Upload token={m[1].toLowerCase()}/> : machineQr ? <AuthProvider><MachineQrPage /></AuthProvider> : <App />}</React.StrictMode>);
