import { useMemo, useState, type FormEvent } from 'react'
import { Plus, RotateCcw, Search, Truck } from 'lucide-react'
import { collection, doc, limit, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { useLiveQuery } from '../hooks'
import { can, type Session } from '../permissions'
import { formatDate } from '../lib/username'
import type { Machine, Rental } from '../types'
import { DemoBanner, ErrorBox, Field, Modal, useToast } from '../components/ui'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const day = (s?: string) => (s ? s.split('-').reverse().join('.') : '–')

export default function Rentals({ session }: { session: Session }) {
  const allowed = can(session, 'rentals.view')
  const canIssue = can(session, 'rentals.issue')
  const canReturn = can(session, 'rentals.return')
  const { data, loading, error } = useLiveQuery<Rental>(
    () => (allowed && !session.demo && db ? query(collection(db, 'rentals'), orderBy('createdAt', 'desc'), limit(200)) : null), [allowed, session.demo])

  const [tab, setTab] = useState<'active' | 'returned' | 'all'>('active')
  const [creating, setCreating] = useState(false)
  const [returning, setReturning] = useState<Rental | null>(null)

  const rows = useMemo(() => data.filter(r => tab === 'all' || r.status === tab), [data, tab])
  const activeCount = data.filter(r => r.status === 'active').length

  if (!allowed) return <div className="panel"><p className="muted">Du hast keine Berechtigung, Vermietungen zu sehen.</p></div>

  return (
    <>
      {session.demo && <DemoBanner />}
      <div className="welcome-row">
        <div><span className="eyebrow">VERMIETUNG</span><h1>Vermietungen<span className="title-dot">.</span></h1><p>{activeCount} aktuell vermietet</p></div>
        {canIssue && <button className="primary" onClick={() => setCreating(true)} disabled={session.demo}><Plus size={17} /> Neu vermieten</button>}
      </div>

      <div className="tabs">
        {([['active', 'Aktiv'], ['returned', 'Zurückgegeben'], ['all', 'Alle']] as const).map(([k, l]) =>
          <button key={k} className={tab === k ? 'tab on' : 'tab'} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      <ErrorBox message={error} />
      <section className="panel table-panel">
        {loading ? <p className="muted">Lädt …</p> : rows.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Truck size={27} /></div>
            <b>{tab === 'active' ? 'Aktuell ist nichts vermietet.' : 'Keine Einträge.'}</b>
            {canIssue && tab === 'active' && <p>Mit „Neu vermieten“ gibst du eine Maschine aus deiner Flotte an einen Kunden aus.</p>}
          </div>
        ) : (
          <table className="table">
            <thead><tr><th>Maschine</th><th>Kunde</th><th>Zeitraum</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td><b>{r.machineName}</b><br /><small className="muted">{r.inventoryNumber}</small></td>
                  <td>{r.customerName}{r.customerPhone && <><br /><small className="muted">{r.customerPhone}</small></>}</td>
                  <td>{day(r.startDate)} – {day(r.plannedEnd)}{r.status === 'returned' && r.returnedAt && <><br /><small className="muted">zurück: {formatDate(r.returnedAt)}</small></>}</td>
                  <td><span className={`status ${r.status === 'active' ? 'rented' : 'available'}`}>{r.status === 'active' ? 'Vermietet' : 'Zurückgegeben'}</span></td>
                  <td className="row-actions">
                    {canReturn && r.status === 'active' && <button className="icon-btn" title="Zurücknehmen" onClick={() => setReturning(r)}><RotateCcw size={16} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {creating && <RentalForm session={session} onClose={() => setCreating(false)} />}
      {returning && <ReturnDialog session={session} rental={returning} onClose={() => setReturning(null)} />}
    </>
  )
}

function RentalForm({ session, onClose }: { session: Session; onClose: () => void }) {
  const toast = useToast()
  const machines = useLiveQuery<Machine>(() => (db ? query(collection(db, 'machines'), orderBy('inventoryNumber')) : null), [])
  const [search, setSearch] = useState('')
  const [machineId, setMachineId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [startDate, setStartDate] = useState(today())
  const [plannedEnd, setPlannedEnd] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const available = useMemo(() => {
    const s = search.trim().toLowerCase()
    return machines.data.filter(m => m.status === 'available' &&
      (!s || [m.name, m.inventoryNumber, m.manufacturer, m.model].some(v => v?.toLowerCase().includes(s))))
  }, [machines.data, search])
  const chosen = machines.data.find(m => m.id === machineId)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!db || !chosen) { setErr('Bitte eine Maschine auswählen.'); return }
    if (!customerName.trim()) { setErr('Bitte den Kundennamen eintragen.'); return }
    if (!startDate) { setErr('Bitte ein Startdatum wählen.'); return }
    if (plannedEnd && plannedEnd < startDate) { setErr('Das Ende liegt vor dem Start.'); return }
    const firestore = db
    setBusy(true); setErr('')
    try {
      await runTransaction(firestore, async tx => {
        const mref = doc(firestore, 'machines', chosen.id)
        const snap = await tx.get(mref)
        if (!snap.exists() || snap.data().status !== 'available') throw new Error('NOT_AVAILABLE')
        tx.update(mref, { status: 'rented', updatedAt: serverTimestamp(), updatedBy: session.uid })
        tx.set(doc(collection(firestore, 'rentals')), {
          machineId: chosen.id, machineName: chosen.name, inventoryNumber: chosen.inventoryNumber,
          customerName: customerName.trim(), customerPhone: customerPhone.trim(),
          startDate, plannedEnd, note: note.trim(), status: 'active',
          createdAt: serverTimestamp(), createdBy: session.uid, createdByName: session.displayName
        })
      })
      toast(`${chosen.name} wurde vermietet.`)
      onClose()
    } catch (e) {
      setErr((e as Error).message === 'NOT_AVAILABLE'
        ? 'Diese Maschine ist inzwischen nicht mehr verfügbar. Bitte eine andere wählen.'
        : 'Speichern fehlgeschlagen. Berechtigung oder Eingaben prüfen.')
    } finally { setBusy(false) }
  }

  return (
    <Modal title="Neu vermieten" onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <div className="full-row">
          <span className="field-label">Maschine auswählen *</span>
          <div className="search" style={{ marginTop: 6 }}><Search size={16} /><input placeholder="Suchen …" value={search} onChange={e => setSearch(e.target.value)} autoFocus /></div>
          <div className="pick-list">
            {machines.loading ? <p className="muted">Lädt …</p>
              : available.length === 0 ? <p className="muted">{machines.data.length === 0 ? 'Noch keine Maschinen angelegt.' : 'Keine verfügbare Maschine gefunden.'}</p>
              : available.map(m => (
                <button type="button" key={m.id} className={m.id === machineId ? 'pick-item selected' : 'pick-item'} onClick={() => setMachineId(m.id)}>
                  <b>{m.inventoryNumber}</b><span>{m.name}</span><small>{[m.manufacturer, m.model].filter(Boolean).join(' ')}</small>
                </button>))}
          </div>
        </div>
        <Field label="Kunde *"><input value={customerName} onChange={e => setCustomerName(e.target.value)} maxLength={120} placeholder="Name / Firma" /></Field>
        <Field label="Telefon"><input value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} maxLength={40} /></Field>
        <Field label="Von *"><input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></Field>
        <Field label="Bis (geplant)"><input type="date" value={plannedEnd} min={startDate} onChange={e => setPlannedEnd(e.target.value)} /></Field>
        <div className="full-row"><Field label="Notiz"><input value={note} onChange={e => setNote(e.target.value)} maxLength={500} placeholder="z. B. Lieferung auf Baustelle" /></Field></div>
        <div className="full-row"><ErrorBox message={err} /></div>
        <div className="form-actions full-row">
          <button type="button" className="secondary" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary" disabled={busy || !chosen}>{busy ? 'Speichert …' : 'Vermieten'}</button>
        </div>
      </form>
    </Modal>
  )
}

function ReturnDialog({ session, rental, onClose }: { session: Session; rental: Rental; onClose: () => void }) {
  const toast = useToast()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function confirm() {
    if (!db) return
    const firestore = db
    setBusy(true); setErr('')
    try {
      await runTransaction(firestore, async tx => {
        const rref = doc(firestore, 'rentals', rental.id)
        const mref = doc(firestore, 'machines', rental.machineId)
        const [rs, ms] = await Promise.all([tx.get(rref), tx.get(mref)])
        if (!rs.exists() || rs.data().status !== 'active') throw new Error('DONE')
        tx.update(rref, { status: 'returned', returnedAt: serverTimestamp(), returnedBy: session.uid })
        // Nur zurücksetzen, wenn die Maschine noch als vermietet geführt wird (z. B. nicht zwischenzeitlich in der Werkstatt).
        if (ms.exists() && ms.data().status === 'rented') tx.update(mref, { status: 'available', updatedAt: serverTimestamp(), updatedBy: session.uid })
      })
      toast('Maschine zurückgenommen.')
      onClose()
    } catch (e) {
      setErr((e as Error).message === 'DONE' ? 'Diese Vermietung wurde bereits abgeschlossen.' : 'Rücknahme fehlgeschlagen (Berechtigung?).')
    } finally { setBusy(false) }
  }

  return (
    <Modal title="Maschine zurücknehmen" onClose={onClose}>
      <p><b>{rental.machineName}</b> ({rental.inventoryNumber}) von <b>{rental.customerName}</b> wird als zurückgegeben gebucht und wieder auf „Verfügbar“ gesetzt.</p>
      <ErrorBox message={err} />
      <div className="form-actions">
        <button className="secondary" onClick={onClose}>Abbrechen</button>
        <button className="primary" onClick={() => void confirm()} disabled={busy}>{busy ? 'Bucht …' : 'Zurücknehmen'}</button>
      </div>
    </Modal>
  )
}
