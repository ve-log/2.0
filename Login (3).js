import { useState } from 'react';
import { ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '../auth';
import { firebaseConfigured } from '../firebase';
import { Brand, ErrorBox } from '../components/ui';
export default function Login() {
    const { login, notice, startDemo } = useAuth();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function submit(e) {
        e.preventDefault();
        if (!username.trim() || !password) {
            setError('Bitte Benutzername und Passwort eingeben.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            await login(username, password);
        }
        catch (err) {
            setError(err.message);
        }
        finally {
            setBusy(false);
        }
    }
    return (<main className="login-page">
      <section className="login-card">
        <Brand />
        <div className="login-copy">
          <span className="eyebrow">WILLKOMMEN ZURÜCK</span>
          <h1>Anmelden bei<br /><em>VE-Log.</em></h1>
          <p>Deine zentrale Plattform für Maschinen, Vermietung und Werkstatt.</p>
        </div>

        {firebaseConfigured ? (<form onSubmit={submit}>
            <label>Benutzername
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Benutzername" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}/>
            </label>
            <label>Passwort
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Passwort" autoComplete="current-password"/>
            </label>
            <ErrorBox message={error || notice}/>
            <button className="primary full" type="submit" disabled={busy}>
              {busy ? 'Wird angemeldet …' : 'Sicher anmelden'} <span>→</span>
            </button>
          </form>) : (<div className="setup-note">
            <b>Firebase ist noch nicht verbunden.</b><br />
            Lege eine Datei <code>.env</code> an (Vorlage: <code>.env.example</code>) und trage die Firebase-Webkonfiguration ein.
            Danach Entwicklungsserver neu starten.
            <button className="secondary demo-btn" type="button" onClick={startDemo}>Nur Oberfläche ansehen (Demo)</button>
          </div>)}

        <div className="login-foot"><ShieldCheck size={15}/> Persönlicher, geschützter Zugang</div>
      </section>

      <aside className="login-aside">
        <div className="aside-top"><span>VE-LOG · INTERNES SYSTEM</span></div>
        <div className="hero-art">
          <div className="hero-ring ring-one"/><div className="hero-ring ring-two"/>
          <div className="machine-silhouette"><Truck size={210} strokeWidth={0.75}/></div>
          <div className="hero-label"><span>FLOTTE IM BLICK.</span><b>Alles im Griff.</b></div>
        </div>
        <div className="aside-bottom"><span>MASCHINEN · MENSCHEN · BEWEGUNG</span><span>© VE-Log</span></div>
      </aside>
    </main>);
}
export function NoAccess() {
    const { logout } = useAuth();
    return (<main className="login-page single">
      <section className="login-card">
        <Brand />
        <div className="login-copy">
          <span className="eyebrow">KEIN ZUGRIFF</span>
          <h1>Konto nicht<br /><em>freigeschaltet.</em></h1>
          <p>Dein Konto hat noch keine Rolle. Bitte wende dich an einen Administrator.</p>
        </div>
        <button className="primary full" onClick={() => void logout()}>Abmelden <span>→</span></button>
      </section>
    </main>);
}
