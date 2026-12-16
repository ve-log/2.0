import { BriefcaseBusiness, ChevronDown, ClipboardList, Plus, Truck, Wrench } from 'lucide-react'
import { useState } from 'react'
import { collection, limit, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase'
import { useLiveQuery } from '../hooks'
import { can, isAdmin, isSuperadmin, type Session } from '../permissions'
import { formatDate } from '../lib/username'
import { roleNames, type AuditLog, type Machine, type UserProfile } from '../types'
import type { Area } from '../App'

function Stat({ label, value, note, icon, active, onClick, children }: {
  label: string; value: string; note: string; icon: React.ReactNode
  active: boolean; onClick: () => void; children: React.ReactNode
}) {
  return (
    <div className={`stat-card stat-card-action ${active ? 'expanded' : ''}`}>
      <button type="button" className="stat-card-button" onClick={onClick} aria-expanded={active}>
        <div className="stat-top"><span>{label}</span><div className="stat-icon">{icon}</div></div>
        <strong>{value}</strong>
        <small>{note}</small>
        <ChevronDown className="stat-chevron" size={16} />
      </button>
      {active && <div className="stat-dropdown">{children}</div>}
    </div>
  )
}

export default function Dashboard({ session, go }: { session: Session; go: (a: Area, machineId?: string) => void }) {
  const [openStat, setOpenStat] = useState<string | null>(null)
  const canMachines = can(session, 'machines.view') && !session.demo
  const canUsers = (isAdmin(session) || can(session, 'users.view')) && !session.demo
  const canLogs = isSuperadmin(session) && !session.demo

  const machines = useLiveQuery<Machine>(() => (canMachines && db ? query(collection(db, 'machines')) : null), [canMachines])
  const users = useLiveQuery<UserProfile>(() => (canUsers && db ? query(collection(db, 'users'), orderBy('displayName'), limit(8)) : null), [canUsers])
  const logs = useLiveQuery<AuditLog>(() => (canLogs && db ? query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(8)) : null), [canLogs])

  const hour = new Date().getHours()
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend'
  const first = session.displayName.split(' ')[0]

  return (
    <>
      <div className="welcome-row">
        <div>
          <span className="eyebrow">{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()}</span>
          <h1>{greeting}, {first}<span className="title-dot">.</span></h1>
          <p>Willkommen in deiner VE-Log Unternehmenszentrale.</p>
        </div>
        {can(session, 'machines.create') && <button className="primary" onClick={() => go('Maschinen')}><Plus size={17} /> Maschine hinzufügen</button>}
      </div>

      <div className="stats-grid">
        {([
          { id: 'all', label: 'Maschinen im Bestand', note: 'Alle aktiven Maschinen', icon: <Truck />, rows: machines.data.filter(m => m.status !== 'archived') },
          { id: 'rented', label: 'Aktuelle Vermietungen', note: 'Derzeit im Einsatz', icon: <BriefcaseBusiness />, rows: machines.data.filter(m => m.status === 'rented') },
          { id: 'workshop', label: 'In der Werkstatt', note: 'Wartung & Reparatur', icon: <Wrench />, rows: machines.data.filter(m => m.status === 'workshop') },
          { id: 'available', label: 'Verfügbar', note: 'Sofort einsetzbar', icon: <ClipboardList />, rows: machines.data.filter(m => m.status === 'available') }
        ]).map(item => (
          <Stat key={item.id} label={item.label} value={canMachines ? String(item.rows.length) : '--'} note={item.note}
            icon={item.icon} active={openStat === item.id} onClick={() => setOpenStat(openStat === item.id ? null : item.id)}>
            {!canMachines ? <p className="stat-dropdown-empty">Keine Berechtigung zum Anzeigen der Maschinen.</p>
              : machines.loading ? <p className="stat-dropdown-empty">Maschinen werden geladen …</p>
              : item.rows.length === 0 ? <p className="stat-dropdown-empty">Keine Maschinen in dieser Kategorie.</p>
              : <div className="stat-machine-list">{item.rows.map(m => (
                <button type="button" className="stat-machine-row" key={m.id} onClick={() => { setOpenStat(null); go('Maschinen', m.id) }}>
                  <span><b>{m.name}</b><small>{m.inventoryNumber}</small></span>
                  <span className={`status ${m.status}`}>{m.status === 'available' ? 'Verfügbar' : m.status === 'rented' ? 'Vermietet' : 'Werkstatt'}</span>
                </button>
              ))}</div>}
          </Stat>
        ))}
      </div>

      <div className="dashboard-grid" style={isSuperadmin(session) ? undefined : { gridTemplateColumns: '1fr' }}>
        <section className="panel">
          <div className="panel-head">
            <div><span className="eyebrow">FLOTTE</span><h2>Maschinenübersicht</h2></div>
            {canMachines && <button className="text-button" onClick={() => go('Maschinen')}>Alle Maschinen <span>→</span></button>}
          </div>
          {!canMachines ? (
            <div className="empty-state"><p>{session.demo ? 'Demo-Modus: keine Daten.' : 'Du hast keine Berechtigung, Maschinen zu sehen.'}</p></div>
          ) : machines.loading ? (
            <div className="empty-state"><p>Lädt …</p></div>
          ) : machines.data.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><Truck size={27} /></div>
              <b>Deine Flotte wartet auf dich.</b>
              <p>Lege die erste Maschine an. VE-Log erstellt dazu automatisch die digitale Fahrzeugakte.</p>
              {can(session, 'machines.create') && <button className="secondary" onClick={() => go('Maschinen')}><Plus size={16} /> Erste Maschine anlegen</button>}
            </div>
          ) : (
            <div className="mini-list">
              {machines.data.slice(0, 6).map(m => (
                <div className="mini-row" key={m.id}><b>{m.name}</b><small>{m.inventoryNumber}</small><span className={`status ${m.status}`}>{m.status}</span></div>
              ))}
            </div>
          )}
        </section>

        {isSuperadmin(session) && <section className="panel">
          <div className="panel-head"><div><span className="eyebrow">AKTIVITÄTEN</span><h2>Letzte Vorgänge</h2></div></div>
          {logs.data.length === 0 ? (
            <div className="activity-empty"><ClipboardList size={25} /><p>Noch keine Aktivitäten vorhanden.</p></div>
          ) : (
            <div className="mini-list">
              {logs.data.map(l => <div className="mini-row stack" key={l.id}><b>{l.summary}</b><small>{l.actorName} · {formatDate(l.createdAt)}</small></div>)}
            </div>
          )}
        </section>}
      </div>

      {canUsers && (
        <section className="panel team-panel">
          <div className="panel-head">
            <div><span className="eyebrow">TEAM</span><h2>Mitarbeiter & Funktionen</h2></div>
            {isAdmin(session) && <button className="text-button" onClick={() => go('Benutzer')}>Benutzerverwaltung <span>→</span></button>}
          </div>
          <div className="people-list">
            {users.data.length === 0 && <p className="muted">{users.loading ? 'Lädt …' : 'Noch keine Benutzer.'}</p>}
            {users.data.map((p, i) => (
              <div className="person" key={p.uid}>
                <div className={`avatar person-${i % 3}`}>{p.displayName.split(' ').map(x => x[0]).slice(0, 2).join('')}</div>
                <div className="person-name"><b>{p.displayName}</b><small>{p.jobTitle}</small></div>
                <span className="department">{p.department}</span>
                <span className="role-tag">{roleNames[p.role]}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <footer>VE-Log <span>·</span> Baumaschinenvermietung <span>·</span> <b>Version 0.2</b></footer>
    </>
  )
}
