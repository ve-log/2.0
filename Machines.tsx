import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Archive, Images, Pencil, Plus, RotateCcw, Search } from 'lucide-react'
import { addDoc, collection, doc, getDocs, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { getDownloadURL, listAll, ref } from 'firebase/storage'
import { db, storage } from '../firebase'
import { useLiveQuery } from '../hooks'
import { can, type Session } from '../permissions'
import { statusNames, type Machine, type MachineStatus } from '../types'
import { DemoBanner, ErrorBox, Field, Modal, useToast } from '../components/ui'

interface FormState { inventoryNumber: string; name: string; manufacturer: string; model: string; serialNumber: string; status: MachineStatus }
const EMPTY: FormState = { inventoryNumber: '', name: '', manufacturer: '', model: '', serialNumber: '', status: 'available' }

export default function Machines({ session }: { session: Session }) {
  const toast = useToast()
  const allowed = can(session, 'machines.view')
  const { data, loading, error } = useLiveQuery<Machine>(
    () => (allowed && !session.demo && db ? query(collection(db, 'machines'), orderBy('inventoryNumber')) : null), [allowed, session.demo])

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | MachineStatus>('all')
  const [editing, setEditing] = useState<Machine | 'new' | null>(null)
  const [photoMachine, setPhotoMachine] = useState<Machine | null>(null)

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    return data.filter(m =>
      (filter === 'all' ? m.status !== 'archived' : m.status === filter) &&
      (!s || [m.name, m.inventoryNumber, m.manufacturer, m.model, m.serialNumber].some(v => v?.toLowerCase().includes(s))))
  }, [data, search, filter])

  if (!allowed) return <div className="panel"><p className="muted">Du hast keine Berechtigung, Maschinen zu sehen.</p></div>

  async function setStatus(m: Machine, status: MachineStatus) {
    if (!db) return
    try {
      await updateDoc(doc(db, 'machines', m.id), { status, updatedAt: serverTimestamp(), updatedBy: session.uid })
      toast(status === 'archived' ? 'Maschine archiviert.' : 'Maschine wiederhergestellt.')
    } catch { toast('Status konnte nicht geändert werden (Berechtigung?).', 'err') }
  }

  return (
    <>
      {session.demo && <DemoBanner />}
      <div className="welcome-row">
        <div><span className="eyebrow">FLOTTE</span><h1>Maschinen<span className="title-dot">.</span></h1><p>{rows.length} Einträge</p></div>
        {can(session, 'machines.create') && <button className="primary" onClick={() => setEditing('new')} disabled={session.demo}><Plus size={17} /> Maschine hinzufügen</button>}
      </div>

      <div className="toolbar">
        <div className="search"><Search size={16} /><input placeholder="Suchen (Name, Inventarnummer, Seriennummer …)" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <select value={filter} onChange={e => setFilter(e.target.value as typeof filter)}>
          <option value="all">Alle aktiven</option>
          {(Object.keys(statusNames) as MachineStatus[]).map(s => <option key={s} value={s}>{statusNames[s]}</option>)}
        </select>
      </div>

      <ErrorBox message={error} />
      <section className="panel table-panel">
        {loading ? <p className="muted">Lädt …</p> : rows.length === 0 ? <p className="muted">Keine Maschinen gefunden.</p> : (
          <table className="table">
            <thead><tr><th>Inv.-Nr.</th><th>Bezeichnung</th><th>Hersteller / Modell</th><th>Serien-Nr.</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(m => (
                <tr key={m.id}>
                  <td><b>{m.inventoryNumber}</b></td>
                  <td>{m.name}</td>
                  <td>{[m.manufacturer, m.model].filter(Boolean).join(' ') || '–'}</td>
                  <td>{m.serialNumber || '–'}</td>
                  <td><span className={`status ${m.status}`}>{statusNames[m.status]}</span></td>
                  <td className="row-actions">
                    {can(session, 'rentals.view') && <button className="icon-btn" title="Alle Vermietungsfotos dieser Maschine" onClick={() => setPhotoMachine(m)}><Images size={16} /></button>}
                    {can(session, 'machines.edit') && <button className="icon-btn" title="Bearbeiten" onClick={() => setEditing(m)}><Pencil size={16} /></button>}
                    {can(session, 'machines.archive') && (m.status === 'archived'
                      ? <button className="icon-btn" title="Wiederherstellen" onClick={() => void setStatus(m, 'available')}><RotateCcw size={16} /></button>
                      : <button className="icon-btn" title="Archivieren" onClick={() => void setStatus(m, 'archived')}><Archive size={16} /></button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {editing && <MachineForm session={session} machine={editing === 'new' ? null : editing} existing={data} onClose={() => setEditing(null)} />}
      {photoMachine && <MachinePhotosDialog machine={photoMachine} onClose={() => setPhotoMachine(null)} />}
    </>
  )
}

function MachineForm({ session, machine, existing, onClose }: { session: Session; machine: Machine | null; existing: Machine[]; onClose: () => void }) {
  const toast = useToast()
  const [f, setF] = useState<FormState>(machine ? {
    inventoryNumber: machine.inventoryNumber, name: machine.name, manufacturer: machine.manufacturer ?? '',
    model: machine.model ?? '', serialNumber: machine.serialNumber ?? '', status: machine.status } : EMPTY)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF(s => ({ ...s, [k]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!db) return
    const inv = f.inventoryNumber.trim()
    const name = f.name.trim()
    if (!inv || !name) { setErr('Inventarnummer und Bezeichnung sind Pflicht.'); return }
    if (existing.some(m => m.id !== machine?.id && m.inventoryNumber.toLowerCase() === inv.toLowerCase())) {
      setErr('Diese Inventarnummer gibt es schon.'); return
    }
    const payload = { inventoryNumber: inv, name, manufacturer: f.manufacturer.trim(), model: f.model.trim(),
      serialNumber: f.serialNumber.trim(), status: f.status, updatedAt: serverTimestamp(), updatedBy: session.uid }
    setBusy(true); setErr('')
    try {
      if (machine) await updateDoc(doc(db, 'machines', machine.id), payload)
      else await addDoc(collection(db, 'machines'), { ...payload, createdAt: serverTimestamp(), createdBy: session.uid })
      toast(machine ? 'Maschine gespeichert.' : 'Maschine angelegt.')
      onClose()
    } catch { setErr('Speichern fehlgeschlagen. Berechtigung oder Eingaben prüfen.') }
    finally { setBusy(false) }
  }

  return (
    <Modal title={machine ? 'Maschine bearbeiten' : 'Neue Maschine'} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Inventarnummer *"><input value={f.inventoryNumber} onChange={set('inventoryNumber')} maxLength={40} autoFocus /></Field>
        <Field label="Bezeichnung *"><input value={f.name} onChange={set('name')} maxLength={120} placeholder="z. B. Minibagger 1,8 t" /></Field>
        <Field label="Hersteller"><input value={f.manufacturer} onChange={set('manufacturer')} maxLength={80} /></Field>
        <Field label="Modell"><input value={f.model} onChange={set('model')} maxLength={80} /></Field>
        <Field label="Seriennummer"><input value={f.serialNumber} onChange={set('serialNumber')} maxLength={80} /></Field>
        <Field label="Status">
          <select value={f.status} onChange={set('status')}>
            {(Object.keys(statusNames) as MachineStatus[]).map(s => <option key={s} value={s}>{statusNames[s]}</option>)}
          </select>
        </Field>
        <div className="full-row"><ErrorBox message={err} /></div>
        <div className="form-actions full-row">
          <button type="button" className="secondary" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</button>
        </div>
      </form>
    </Modal>
  )
}


function MachinePhotosDialog({ machine, onClose }: { machine: Machine; onClose: () => void }) {
  const [items, setItems] = useState<{ url: string; rentalLabel: string }[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!db || !storage) { setErr('Firebase ist nicht eingerichtet.'); setItems([]); return }
      try {
        const snap = await getDocs(query(collection(db, 'rentals'), where('machineId', '==', machine.id)))
        const rentals = snap.docs.map(d => ({ id: d.id, ...d.data() as { uploadToken?: string; returnUploadToken?: string; startDate?: string; customerName?: string } }))
        const groups = await Promise.all(rentals.flatMap(rental => [
          rental.uploadToken ? (async () => { const result = await listAll(ref(storage!, `rentalPhotos/${rental.uploadToken}`)); return Promise.all(result.items.map(async file => ({ url: await getDownloadURL(file), rentalLabel: `${rental.startDate ?? ''} · ${rental.customerName ?? 'Vermietung'} · Übergabe` }))) })() : Promise.resolve([]),
          rental.returnUploadToken ? (async () => { const result = await listAll(ref(storage!, `rentalPhotos/${rental.returnUploadToken}`)); return Promise.all(result.items.map(async file => ({ url: await getDownloadURL(file), rentalLabel: `${rental.startDate ?? ''} · ${rental.customerName ?? 'Vermietung'} · Rückgabe` }))) })() : Promise.resolve([])
        ]))
        if (!cancelled) setItems(groups.flat())
      } catch (e) {
        if (!cancelled) { setErr((e as { code?: string })?.code === 'permission-denied' ? 'Keine Berechtigung, die Vermietungsfotos zu lesen.' : 'Fotos konnten nicht geladen werden. Bitte Firebase-Berechtigungen prüfen.'); setItems([]) }
      }
    }
    void load()
    return () => { cancelled = true }
  }, [machine.id])
  return (
    <Modal title={`Maschinenfotos – ${machine.name}`} onClose={onClose}>
      <p className="muted">Übergabe- und Rückgabefotos dieser Maschine. Die Bilder bleiben dauerhaft in der Maschinenakte erreichbar.</p>
      <ErrorBox message={err} />
      {items === null ? <p className="muted">Fotos werden geladen …</p>
        : items.length === 0 ? <p className="muted">Für diese Maschine wurden noch keine Fotos hochgeladen.</p>
        : <div className="photo-grid">{items.map((item, i) => <a key={`${item.url}-${i}`} href={item.url} target="_blank" rel="noreferrer"><img src={item.url} alt={item.rentalLabel} loading="lazy" /><small>{item.rentalLabel}</small></a>)}</div>}
    </Modal>
  )
}
