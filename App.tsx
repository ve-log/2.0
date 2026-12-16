import { useState } from 'react'
import { ChevronDown, ClipboardList, FileText, FolderOpen, LogOut, Menu, Truck, Users as UsersIcon, Wrench, X, Archive, Settings as SettingsIcon, Home } from 'lucide-react'
import { AuthProvider, useAuth } from './auth'
import { can, isAdmin, type Session } from './permissions'
import { roleNames } from './types'
import { Brand, ToastProvider } from './components/ui'
import Login, { NoAccess } from './pages/Login'
import Dashboard from './pages/Dashboard'
import Machines from './pages/Machines'
import Users from './pages/Users'
import Settings from './pages/Settings'
import Rentals from './pages/Rentals'
import Placeholder from './pages/Placeholder'

export type Area = 'Übersicht' | 'Maschinen' | 'Vermietungen' | 'Werkstatt' | 'Lagerplatz' | 'Dokumente' | 'Benutzer' | 'Einstellungen'

const NAV: { label: Area; icon: typeof Truck; show: (s: Session) => boolean }[] = [
  { label: 'Übersicht', icon: ClipboardList, show: () => true },
  { label: 'Maschinen', icon: Truck, show: s => can(s, 'machines.view') },
  { label: 'Vermietungen', icon: FileText, show: s => can(s, 'rentals.view') },
  { label: 'Werkstatt', icon: Wrench, show: s => can(s, 'workshop.view') },
  { label: 'Lagerplatz', icon: Archive, show: s => can(s, 'yard.view') },
  { label: 'Dokumente', icon: FolderOpen, show: s => can(s, 'documents.view') },
  { label: 'Benutzer', icon: UsersIcon, show: s => isAdmin(s) },
  { label: 'Einstellungen', icon: SettingsIcon, show: () => true }
]

const initials = (name: string) => name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()

function Shell({ session }: { session: Session }) {
  const { logout } = useAuth()
  const [active, setActive] = useState<Area>(() => {
    const requested = new URLSearchParams(window.location.search).get('area') as Area | null
    return requested && NAV.some(item => item.label === requested && item.show(session)) ? requested : 'Übersicht'
  })
  const [menu, setMenu] = useState(false)
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('machine'))
  const items = NAV.filter(n => n.show(session))
  const go = (a: Area, machineId?: string) => { setActive(a); setSelectedMachineId(machineId ?? null); setMenu(false) }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <div className="side-brand"><Brand /><button className="mobile-close" onClick={() => setMenu(false)} aria-label="Menü schließen"><X /></button></div>
        <div className="workspace">
          <div className="workspace-icon">VE</div>
          <div><b>VE-Log GmbH</b><small>Unternehmensbereich</small></div>
          <ChevronDown size={15} />
        </div>
        <div className="nav-caption">ARBEITSBEREICH</div>
        <nav>
          {items.map(({ label, icon: Icon }) => (
            <button key={label} onClick={() => go(label)} className={active === label ? 'nav-item selected' : 'nav-item'}>
              <Icon size={18} />{label}{label === 'Benutzer' && <span className="nav-lock">ADMIN</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="profile" onClick={() => void logout()} title="Abmelden">
            <div className="avatar">{initials(session.displayName)}</div>
            <div><b>{session.displayName}</b><small>{roleNames[session.role]}{session.demo ? ' · Demo' : ''}</small></div>
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenu(true)} aria-label="Menü öffnen"><Menu /></button>
          <div className="crumb">VE-Log <span>/</span> {active}</div>
          <div className="top-actions">
            <button className="header-action dashboard-action" onClick={() => go('Übersicht')} title="Zum Dashboard" aria-label="Zum Dashboard">
              <Home size={17} /><span>Dashboard</span>
            </button>
            <div className="top-user"><div className="avatar">{initials(session.displayName)}</div>
              <div><b>{session.displayName}</b><small>{session.jobTitle || roleNames[session.role]}</small></div></div>
            <button className="header-action logout-action" onClick={() => void logout()} title="Abmelden" aria-label="Abmelden">
              <LogOut size={17} /><span>Abmelden</span>
            </button>
          </div>
        </header>
        <div className="content">
          {active === 'Übersicht' && <Dashboard session={session} go={go} />}
          {active === 'Maschinen' && <Machines session={session} selectedMachineId={selectedMachineId} />}
          {active === 'Vermietungen' && <Rentals session={session} />}
          {active === 'Benutzer' && <Users session={session} />}
          {active === 'Einstellungen' && <Settings session={session} />}
          {(active === 'Werkstatt' || active === 'Lagerplatz' || active === 'Dokumente') && <Placeholder area={active} />}
        </div>
      </main>
    </div>
  )
}

function Gate() {
  const { status, session } = useAuth()
  if (status === 'loading') return <div className="splash">Lädt …</div>
  if (status === 'noAccess') return <NoAccess />
  if (status === 'ready' && session) return <Shell session={session} />
  return <Login />
}

export default function App() {
  return <AuthProvider><ToastProvider><Gate /></ToastProvider></AuthProvider>
}
