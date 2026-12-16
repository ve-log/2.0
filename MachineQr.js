import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { BookOpen, Download, FileText, LockKeyhole, Wrench } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../auth';
import { can } from '../permissions';
import { Brand } from '../components/ui';
export default function MachineQrPage() {
    const { session, status } = useAuth();
    const machineId = new URLSearchParams(window.location.search).get('machine') || '';
    const [machine, setMachine] = useState(null);
    const [files, setFiles] = useState([]);
    const [internal, setInternal] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    useEffect(() => {
        let alive = true;
        async function load() {
            if (status === 'loading')
                return;
            if (!db || !machineId) {
                setError('Der Maschinen-QR-Code ist ungültig.');
                setLoading(false);
                return;
            }
            setLoading(true);
            setError('');
            try {
                // Öffentliche Daten werden aus einem bewusst reduzierten Dokument gelesen – nie aus der internen Maschinenakte.
                const pub = await getDoc(doc(db, 'machinePublic', machineId));
                if (!pub.exists() || pub.data().publicPageEnabled !== true)
                    throw new Error('Diese Maschinen-Seite wurde noch nicht veröffentlicht.');
                const p = { machineId, ...pub.data() };
                const docs = await getDocs(query(collection(db, 'machineFiles'), where('machineId', '==', machineId), where('isPublic', '==', true)));
                let staffMachine = null;
                if (session && can(session, 'machines.view')) {
                    const snap = await getDoc(doc(db, 'machines', machineId));
                    if (snap.exists())
                        staffMachine = { id: snap.id, ...snap.data() };
                }
                if (alive) {
                    setMachine(p);
                    setFiles(docs.docs.map(d => ({ id: d.id, ...d.data() })));
                    setInternal(staffMachine);
                }
            }
            catch (e) {
                if (alive)
                    setError(e instanceof Error ? e.message : 'Maschineninformationen konnten nicht geladen werden.');
            }
            finally {
                if (alive)
                    setLoading(false);
            }
        }
        void load();
        return () => { alive = false; };
    }, [machineId, status, session?.uid, session?.permissions.join('|')]);
    if (loading)
        return <div className="qr-page"><div className="qr-card">Maschineninformationen werden geladen …</div></div>;
    if (error || !machine)
        return <div className="qr-page"><div className="qr-card"><Brand /><h1>Maschine nicht verfügbar</h1><p>{error || 'Keine öffentlichen Informationen vorhanden.'}</p><a className="secondary" href="/">Zur VE-Log Anmeldung</a></div></div>;
    const staff = !!session && !!internal;
    return <main className="qr-page"><article className="qr-card">
    <header className="qr-header"><Brand /><span className={staff ? 'qr-role staff' : 'qr-role'}>{staff ? `${session.role} · angemeldet` : 'Öffentliche Maschineninfo'}</span></header>
    <div className="qr-machine-head"><div className="qr-machine-icon"><Wrench size={26}/></div><div><small>MASCHINENAKTE · {machine.inventoryNumber}</small><h1>{machine.name}</h1><p>{[machine.manufacturer, machine.model].filter(Boolean).join(' ') || 'Baumaschine'}</p></div></div>
    <section className="qr-section"><h2>Maschineninformationen</h2><dl className="qr-details"><div><dt>Inventarnummer</dt><dd>{machine.inventoryNumber}</dd></div>{machine.manufacturer && <div><dt>Hersteller</dt><dd>{machine.manufacturer}</dd></div>}{machine.model && <div><dt>Modell</dt><dd>{machine.model}</dd></div>}{staff && <div><dt>Interner Status</dt><dd>{String(internal?.status ?? '–')}</dd></div>}</dl></section>
    <section className="qr-section"><h2><FileText size={17}/> Veröffentlichte Dokumente</h2>{files.length ? <div className="qr-doc-list">{files.map(f => <a key={f.id} href={f.downloadURL} target="_blank" rel="noreferrer"><FileText size={18}/><span><b>{f.title || f.categoryLabel || f.fileName || 'Dokument'}</b><small>{f.categoryLabel || ''}{f.fileName ? ` · ${f.fileName}` : ''}{f.issueDate ? ` · ausgestellt ${f.issueDate}` : ''}{f.expiryDate ? ` · nächster Termin ${f.expiryDate}` : ''}</small>{f.description && <small>{f.description}</small>}</span><Download size={17}/></a>)}</div> : <p className="qr-muted">Für Kunden wurden noch keine Dokumente freigegeben.</p>}</section>
    {staff ? <section className="qr-section qr-staff-actions"><h2><Wrench size={17}/> Mitarbeiterbereich</h2><p>Angemeldet als {session.displayName}. Interne Funktionen richten sich nach deinen VE-Log-Berechtigungen.</p><div className="qr-actions">{can(session, 'machines.edit') && <a className="primary" href="./?area=Maschinen">Maschinenverwaltung öffnen</a>}{can(session, 'rentals.issue') && <a className="secondary" href="./?area=Vermietungen">Übergabe / Vermietung öffnen</a>}{can(session, 'rentals.return') && <a className="secondary" href="./?area=Vermietungen">Rückgabe öffnen</a>}{(can(session, 'documents.view') || can(session, 'documents.upload')) && <a className="secondary" href={`./?area=Maschinen&machine=${machine.machineId}`}>Maschinendokumente verwalten</a>}</div></section> : <div className="qr-public-note"><LockKeyhole size={16}/> Interne Daten und Bearbeitungsfunktionen sind nur nach Anmeldung sichtbar.</div>}
    <footer className="qr-footer"><BookOpen size={14}/> VE-Log · Digitale Maschinenakte</footer>
  </article></main>;
}
