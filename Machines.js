import { useEffect, useMemo, useState } from 'react';
import { Archive, FileText, Images, Pencil, Plus, RotateCcw, Search, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { deleteObject, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase';
import { useLiveQuery } from '../hooks';
import { can } from '../permissions';
import { statusNames } from '../types';
import { DemoBanner, ErrorBox, Field, Modal, useToast } from '../components/ui';
const EMPTY = { inventoryNumber: '', name: '', manufacturer: '', model: '', serialNumber: '', status: 'available' };
export default function Machines({ session, selectedMachineId }) {
    const toast = useToast();
    const allowed = can(session, 'machines.view');
    const { data, loading, error } = useLiveQuery(() => (allowed && !session.demo && db ? query(collection(db, 'machines'), orderBy('inventoryNumber')) : null), [allowed, session.demo]);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [editing, setEditing] = useState(null);
    const [photoMachine, setPhotoMachine] = useState(null);
    const [documentMachine, setDocumentMachine] = useState(null);
    useEffect(() => {
        if (!selectedMachineId || loading)
            return;
        const selected = data.find(machine => machine.id === selectedMachineId);
        if (selected)
            setDocumentMachine(selected);
    }, [selectedMachineId, loading, data]);
    const [qrMachine, setQrMachine] = useState(null);
    const rows = useMemo(() => {
        const s = search.trim().toLowerCase();
        return data.filter(m => (filter === 'all' ? m.status !== 'archived' : m.status === filter) &&
            (!s || [m.name, m.inventoryNumber, m.manufacturer, m.model, m.serialNumber].some(v => v?.toLowerCase().includes(s))));
    }, [data, search, filter]);
    if (!allowed)
        return <div className="panel"><p className="muted">Du hast keine Berechtigung, Maschinen zu sehen.</p></div>;
    async function setStatus(m, status) {
        if (!db)
            return;
        try {
            await updateDoc(doc(db, 'machines', m.id), { status, updatedAt: serverTimestamp(), updatedBy: session.uid });
            toast(status === 'archived' ? 'Maschine archiviert.' : 'Maschine wiederhergestellt.');
        }
        catch {
            toast('Status konnte nicht geändert werden (Berechtigung?).', 'err');
        }
    }
    return (<>
      {session.demo && <DemoBanner />}
      <div className="welcome-row">
        <div><span className="eyebrow">FLOTTE</span><h1>Maschinen<span className="title-dot">.</span></h1><p>{rows.length} Einträge</p></div>
        {can(session, 'machines.create') && <button className="primary" onClick={() => setEditing('new')} disabled={session.demo}><Plus size={17}/> Maschine hinzufügen</button>}
      </div>

      <div className="toolbar">
        <div className="search"><Search size={16}/><input placeholder="Suchen (Name, Inventarnummer, Seriennummer …)" value={search} onChange={e => setSearch(e.target.value)}/></div>
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">Alle aktiven</option>
          {Object.keys(statusNames).map(s => <option key={s} value={s}>{statusNames[s]}</option>)}
        </select>
      </div>

      <ErrorBox message={error}/>
      <section className="panel table-panel">
        {loading ? <p className="muted">Lädt …</p> : rows.length === 0 ? <p className="muted">Keine Maschinen gefunden.</p> : (<table className="table">
            <thead><tr><th>Inv.-Nr.</th><th>Bezeichnung</th><th>Hersteller / Modell</th><th>Serien-Nr.</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(m => (<tr key={m.id}>
                  <td><b>{m.inventoryNumber}</b></td>
                  <td>{m.name}</td>
                  <td>{[m.manufacturer, m.model].filter(Boolean).join(' ') || '–'}</td>
                  <td>{m.serialNumber || '–'}</td>
                  <td><span className={`status ${m.status}`}>{statusNames[m.status]}</span></td>
                  <td className="row-actions">
                    <button className="icon-btn" title="Dauerhaften Maschinen-QR-Code anzeigen" onClick={() => setQrMachine(m)}><QrCode size={16}/></button>
                    {(can(session, 'documents.view') || can(session, 'documents.upload')) && <button className="icon-btn" title="Maschinendokumente verwalten" onClick={() => setDocumentMachine(m)}><FileText size={16}/></button>}
                    {can(session, 'rentals.view') && <button className="icon-btn" title="Alle Vermietungsfotos dieser Maschine" onClick={() => setPhotoMachine(m)}><Images size={16}/></button>}
                    {can(session, 'machines.edit') && <button className="icon-btn" title="Bearbeiten" onClick={() => setEditing(m)}><Pencil size={16}/></button>}
                    {can(session, 'machines.archive') && (m.status === 'archived'
                    ? <button className="icon-btn" title="Wiederherstellen" onClick={() => void setStatus(m, 'available')}><RotateCcw size={16}/></button>
                    : <button className="icon-btn" title="Archivieren" onClick={() => void setStatus(m, 'archived')}><Archive size={16}/></button>)}
                  </td>
                </tr>))}
            </tbody>
          </table>)}
      </section>

      {editing && <MachineForm session={session} machine={editing === 'new' ? null : editing} existing={data} onClose={() => setEditing(null)} onManageDocuments={m => { setEditing(null); setDocumentMachine(m); }}/>}
      {photoMachine && <MachinePhotosDialog machine={photoMachine} onClose={() => setPhotoMachine(null)}/>}
      {documentMachine && <MachineDocumentsDialog machine={documentMachine} session={session} onClose={() => setDocumentMachine(null)}/>}
      {qrMachine && <MachineQrDialog machine={qrMachine} onClose={() => setQrMachine(null)} onManageDocuments={() => { setQrMachine(null); setDocumentMachine(qrMachine); }} canManageDocuments={can(session, 'documents.view') || can(session, 'documents.upload')}/>}
    </>);
}
function MachineForm({ session, machine, existing, onClose, onManageDocuments }) {
    const toast = useToast();
    const [f, setF] = useState(machine ? {
        inventoryNumber: machine.inventoryNumber, name: machine.name, manufacturer: machine.manufacturer ?? '',
        model: machine.model ?? '', serialNumber: machine.serialNumber ?? '', status: machine.status
    } : EMPTY);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setF(s => ({ ...s, [k]: e.target.value }));
    async function submit(e) {
        e.preventDefault();
        if (!db)
            return;
        const inv = f.inventoryNumber.trim();
        const name = f.name.trim();
        if (!inv || !name) {
            setErr('Inventarnummer und Bezeichnung sind Pflicht.');
            return;
        }
        if (existing.some(m => m.id !== machine?.id && m.inventoryNumber.toLowerCase() === inv.toLowerCase())) {
            setErr('Diese Inventarnummer gibt es schon.');
            return;
        }
        const payload = { inventoryNumber: inv, name, manufacturer: f.manufacturer.trim(), model: f.model.trim(),
            serialNumber: f.serialNumber.trim(), status: f.status, updatedAt: serverTimestamp(), updatedBy: session.uid };
        setBusy(true);
        setErr('');
        try {
            let machineId = machine?.id;
            if (machine)
                await updateDoc(doc(db, 'machines', machine.id), payload);
            else {
                const created = await addDoc(collection(db, 'machines'), { ...payload, createdAt: serverTimestamp(), createdBy: session.uid });
                machineId = created.id;
            }
            if (machineId)
                await setDoc(doc(db, 'machinePublic', machineId), {
                    machineId, inventoryNumber: inv, name,
                    manufacturer: f.manufacturer.trim(), model: f.model.trim(),
                    publicPageEnabled: true, updatedAt: serverTimestamp()
                }, { merge: true });
            toast(machine ? 'Maschine gespeichert und Kundenansicht aktualisiert.' : 'Maschine angelegt und Kundenansicht vorbereitet.');
            onClose();
        }
        catch {
            setErr('Speichern fehlgeschlagen. Berechtigung oder Eingaben prüfen.');
        }
        finally {
            setBusy(false);
        }
    }
    return (<Modal title={machine ? 'Maschine bearbeiten' : 'Neue Maschine'} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Inventarnummer *"><input value={f.inventoryNumber} onChange={set('inventoryNumber')} maxLength={40} autoFocus/></Field>
        <Field label="Bezeichnung *"><input value={f.name} onChange={set('name')} maxLength={120} placeholder="z. B. Minibagger 1,8 t"/></Field>
        <Field label="Hersteller"><input value={f.manufacturer} onChange={set('manufacturer')} maxLength={80}/></Field>
        <Field label="Modell"><input value={f.model} onChange={set('model')} maxLength={80}/></Field>
        <Field label="Seriennummer"><input value={f.serialNumber} onChange={set('serialNumber')} maxLength={80}/></Field>
        <Field label="Status">
          <select value={f.status} onChange={set('status')}>
            {Object.keys(statusNames).map(s => <option key={s} value={s}>{statusNames[s]}</option>)}
          </select>
        </Field>
        <div className="full-row"><ErrorBox message={err}/></div>
        {machine && (can(session, 'documents.view') || can(session, 'documents.upload')) && <div className="full-row"><button type="button" className="secondary" onClick={() => onManageDocuments(machine)}><FileText size={16}/> Dokumente dieser Maschine verwalten</button></div>}
        <div className="form-actions full-row">
          <button type="button" className="secondary" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </div>
      </form>
    </Modal>);
}
function MachinePhotosDialog({ machine, onClose }) {
    const [items, setItems] = useState(null);
    const [err, setErr] = useState('');
    useEffect(() => {
        let cancelled = false;
        async function load() {
            if (!db || !storage) {
                setErr('Firebase ist nicht eingerichtet.');
                setItems([]);
                return;
            }
            try {
                const snap = await getDocs(query(collection(db, 'rentals'), where('machineId', '==', machine.id)));
                const rentals = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                const groups = await Promise.all(rentals.flatMap(rental => [
                    rental.uploadToken ? (async () => { const result = await listAll(ref(storage, `rentalPhotos/${rental.uploadToken}`)); return Promise.all(result.items.map(async (file) => ({ url: await getDownloadURL(file), rentalLabel: `${rental.startDate ?? ''} · ${rental.customerName ?? 'Vermietung'} · Übergabe` }))); })() : Promise.resolve([]),
                    rental.returnUploadToken ? (async () => { const result = await listAll(ref(storage, `rentalPhotos/${rental.returnUploadToken}`)); return Promise.all(result.items.map(async (file) => ({ url: await getDownloadURL(file), rentalLabel: `${rental.startDate ?? ''} · ${rental.customerName ?? 'Vermietung'} · Rückgabe` }))); })() : Promise.resolve([])
                ]));
                if (!cancelled)
                    setItems(groups.flat());
            }
            catch (e) {
                if (!cancelled) {
                    setErr(e?.code === 'permission-denied' ? 'Keine Berechtigung, die Vermietungsfotos zu lesen.' : 'Fotos konnten nicht geladen werden. Bitte Firebase-Berechtigungen prüfen.');
                    setItems([]);
                }
            }
        }
        void load();
        return () => { cancelled = true; };
    }, [machine.id]);
    return (<Modal title={`Maschinenfotos – ${machine.name}`} onClose={onClose}>
      <p className="muted">Übergabe- und Rückgabefotos dieser Maschine. Die Bilder bleiben dauerhaft in der Maschinenakte erreichbar.</p>
      <ErrorBox message={err}/>
      {items === null ? <p className="muted">Fotos werden geladen …</p>
            : items.length === 0 ? <p className="muted">Für diese Maschine wurden noch keine Fotos hochgeladen.</p>
                : <div className="photo-grid">{items.map((item, i) => <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer"><img src={item.url} alt={item.rentalLabel} loading="lazy"/><small>{item.rentalLabel}</small></a>)}</div>}
    </Modal>);
}
const DOCUMENT_CATEGORIES = [
    { id: 'uvv', label: 'UVV-Prüfung / Prüfprotokoll', required: true, hint: 'Prüfbericht und nächster Prüftermin' },
    { id: 'manual', label: 'Betriebsanleitung', required: true, hint: 'Möglichst in deutscher Sprache' },
    { id: 'ce', label: 'CE-Kennzeichnung / EU-Konformitätserklärung', required: true, hint: 'Soweit für die Maschine erforderlich' },
    { id: 'tuv', label: 'TÜV / Hauptuntersuchung', required: false, hint: 'Nur bei zulassungs- bzw. prüfpflichtigen Fahrzeugen/Anhängern' },
    { id: 'inspection', label: 'Weitere Prüfberichte', required: false, hint: 'Zum Beispiel sicherheitstechnische Prüfungen' },
    { id: 'echeck', label: 'E-Check / elektrische Prüfung', required: false, hint: 'Prüfprotokolle für elektrische Maschinen und Betriebsmittel' },
    { id: 'maintenance', label: 'Wartung / Inspektion', required: false, hint: 'Wartungsnachweise und Serviceberichte' },
    { id: 'insurance', label: 'Versicherung / Nachweise', required: false, hint: 'Interne Versicherungs- oder Gerätedaten' },
    { id: 'accessories', label: 'Anbaugeräte / Zubehör', required: false, hint: 'Unterlagen zu Löffeln, Gabeln, Schaufeln usw.' },
    { id: 'damage', label: 'Schäden / Reparaturen', required: false, hint: 'Kostenvoranschläge, Reparaturberichte, Fotos' },
    { id: 'other', label: 'Sonstige Dokumente', required: false, hint: 'Weitere Bescheinigungen und Unterlagen' },
];
function MachineDocumentsDialog({ machine, session, onClose }) {
    const toast = useToast();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [category, setCategory] = useState('uvv');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [issueDate, setIssueDate] = useState('');
    const [expiry, setExpiry] = useState('');
    const [isPublic, setIsPublic] = useState(false);
    const [error, setError] = useState('');
    const mayUpload = can(session, 'documents.upload');
    const mayDelete = can(session, 'documents.delete');
    async function load() {
        if (!db)
            return;
        setLoading(true);
        try {
            const snap = await getDocs(query(collection(db, 'machineFiles'), where('machineId', '==', machine.id)));
            setItems(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setError('');
        }
        catch {
            setError('Dokumente konnten nicht geladen werden. Bitte Berechtigungen prüfen.');
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => { void load(); }, [machine.id]);
    async function upload(file) {
        if (!file || !db || !storage)
            return;
        const allowed = /\.(pdf|jpe?g|png|webp|docx?|xlsx?|odt|ods)$/i.test(file.name);
        if (!allowed) {
            setError('Bitte PDF, Bild oder Office-Datei auswählen.');
            return;
        }
        if (file.size > 20 * 1024 * 1024) {
            setError('Die Datei darf maximal 20 MB groß sein.');
            return;
        }
        if (!title.trim()) {
            setError('Bitte eine aussagekräftige Überschrift eingeben.');
            return;
        }
        setBusy(true);
        setError('');
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `machineDocuments/${machine.id}/${category}/${Date.now()}_${safeName}`;
        try {
            const fileRef = ref(storage, storagePath);
            await uploadBytes(fileRef, file, { contentType: file.type || 'application/octet-stream' });
            const downloadURL = await getDownloadURL(fileRef);
            await addDoc(collection(db, 'machineFiles'), {
                machineId: machine.id, inventoryNumber: machine.inventoryNumber, machineName: machine.name,
                category, categoryLabel: DOCUMENT_CATEGORIES.find(c => c.id === category)?.label ?? 'Sonstige Dokumente',
                title: title.trim(), description: description.trim(), issueDate: issueDate || null,
                fileName: file.name, storagePath, downloadURL, contentType: file.type || '', size: file.size,
                expiryDate: expiry || null, isPublic, uploadedAt: serverTimestamp(), uploadedBy: session.uid,
            });
            setTitle('');
            setDescription('');
            setIssueDate('');
            setExpiry('');
            setIsPublic(false);
            await load();
            toast(isPublic ? 'Dokument gespeichert und für Kunden freigegeben.' : 'Dokument wurde zur Maschinenakte hinzugefügt.');
        }
        catch {
            setError('Upload fehlgeschlagen. Bitte Firebase Storage-Regeln und Dokumentenrechte prüfen.');
        }
        finally {
            setBusy(false);
        }
    }
    async function remove(item) {
        if (!db || !storage || !mayDelete)
            return;
        if (!window.confirm(`Dokument „${item.fileName}“ wirklich löschen?`))
            return;
        try {
            await deleteObject(ref(storage, item.storagePath));
            await deleteDoc(doc(db, 'machineFiles', item.id));
            await load();
            toast('Dokument gelöscht.');
        }
        catch {
            setError('Dokument konnte nicht gelöscht werden.');
        }
    }
    const categoryLabel = (id) => DOCUMENT_CATEGORIES.find(c => c.id === id)?.label ?? 'Sonstige Dokumente';
    return <Modal title={`Dokumente – ${machine.name}`} onClose={onClose}>
    <p className="muted">Maschinenakte · {machine.inventoryNumber}. Dokumente bleiben dauerhaft dieser Maschine zugeordnet.</p>
    {mayUpload && <div className="doc-upload-panel">
      <h3>Dokument hinzufügen</h3>
      <Field label="Dokumentenart"><select value={category} onChange={e => setCategory(e.target.value)}>{DOCUMENT_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}{c.required ? ' · empfohlen' : ''}</option>)}</select></Field>
      <p className="doc-hint">{DOCUMENT_CATEGORIES.find(c => c.id === category)?.hint}</p>
      <Field label="Überschrift / Dokumentname *"><input value={title} onChange={e => setTitle(e.target.value)} maxLength={140} placeholder="z. B. UVV-Prüfung 2026 – Bagger 01"/></Field>
      <Field label="Beschreibung / Hinweise"><textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={1000} placeholder="z. B. Prüfung bestanden, Prüfer, festgestellte Mängel …"/></Field>
      <div className="form-grid"><Field label="Prüf-/Ausstellungsdatum"><input type="date" value={issueDate} onChange={e => setIssueDate(e.target.value)}/></Field>
      <Field label="Gültig bis / nächster Prüftermin"><input type="date" value={expiry} onChange={e => setExpiry(e.target.value)}/></Field></div>
      <label className="check-row"><input type="checkbox" checked={isPublic} onChange={e => setIsPublic(e.target.checked)}/> Für Kunden über den Maschinen-QR-Code veröffentlichen</label>
      <Field label="Datei (PDF, Bild oder Office-Datei, max. 20 MB)"><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.odt,.ods" disabled={busy} onChange={e => { void upload(e.target.files?.[0]); e.currentTarget.value = ''; }}/></Field>
      {busy && <p className="muted">Wird hochgeladen …</p>}
    </div>}
    <ErrorBox message={error}/>
    <h3 className="doc-section-title">Vorhandene Dokumente</h3>
    {loading ? <p className="muted">Dokumente werden geladen …</p> : items.length === 0 ? <p className="muted">Noch keine Dokumente hinterlegt.</p> : <div className="doc-list">{items.map(item => <div key={item.id} className="doc-row">
      <div className="doc-row-info"><b>{item.title || item.fileName}</b><small>{item.categoryLabel || categoryLabel(item.category)} · {item.fileName}{item.issueDate ? ` · ausgestellt ${item.issueDate}` : ''}{item.expiryDate ? ` · nächster Termin ${item.expiryDate}` : ''}{item.isPublic ? ' · QR freigegeben' : ' · intern'}</small>{item.description && <span className="doc-description">{item.description}</span>}</div>
      <div className="doc-row-actions"><a className="secondary" href={item.downloadURL} target="_blank" rel="noreferrer">Öffnen</a>{mayDelete && <button type="button" className="icon-btn" title="Löschen" onClick={() => void remove(item)}>×</button>}</div>
    </div>)}</div>}
    {!mayUpload && <p className="muted">Du hast keine Berechtigung, Dokumente hochzuladen.</p>}
    <div className="form-actions"><button type="button" className="secondary" onClick={onClose}>Schließen</button></div>
  </Modal>;
}
function MachineQrDialog({ machine, onClose, onManageDocuments, canManageDocuments }) {
    const [qr, setQr] = useState('');
    const [link, setLink] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        const url = new URL(window.location.href);
        url.search = '';
        url.hash = '';
        url.searchParams.set('machine', machine.id);
        setLink(url.toString());
        void QRCode.toDataURL(url.toString(), { width: 520, margin: 2, errorCorrectionLevel: 'H' })
            .then(setQr).catch(() => setError('QR-Code konnte nicht erstellt werden.'));
    }, [machine.id]);
    return <Modal title={`Maschinen-QR · ${machine.inventoryNumber}`} onClose={onClose}>
    <div style={{ textAlign: 'center' }}>
      <p className="muted">Diesen QR-Code dauerhaft an der Maschine anbringen. Kunden sehen die freigegebenen Informationen; angemeldete Mitarbeiter sehen zusätzlich die interne Ansicht gemäß ihren Rechten.</p>
      {qr && <img src={qr} alt={`QR-Code für ${machine.name}`} style={{ width: 'min(280px, 85%)', height: 'auto' }}/>}
      {error && <ErrorBox message={error}/>}
      <p style={{ overflowWrap: 'anywhere', fontSize: 12 }}>{link}</p>
      <div className="form-actions"><button className="secondary" onClick={() => void navigator.clipboard?.writeText(link)}>Link kopieren</button><a className="primary" href={qr} download={`VE-Log-QR-${machine.inventoryNumber}.png`}>QR-Code herunterladen</a></div>
      {canManageDocuments && <div className="form-actions"><button className="secondary" onClick={onManageDocuments}><FileText size={16}/> Dokumente dieser Maschine verwalten</button></div>}
    </div>
  </Modal>;
}
