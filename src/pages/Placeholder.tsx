import type { Area } from '../App'

const TEXT: Partial<Record<Area, string>> = {
  Vermietungen: 'Ausgabe, Rücknahme, Fotos, Signatur und Zählerstände.',
  Werkstatt: 'Wartung, Reparaturen und Prüftermine (TÜV/UVV).',
  Lagerplatz: 'Stellplätze und Bewegungen auf dem Lagerplatz.',
  Dokumente: 'Fahrzeugakte mit Upload und Suche.'
}

export default function Placeholder({ area }: { area: Area }) {
  return (
    <>
      <div className="welcome-row">
        <div><span className="eyebrow">MODUL</span><h1>{area}<span className="title-dot">.</span></h1><p>{TEXT[area]}</p></div>
      </div>
      <section className="panel"><div className="empty-state"><b>Kommt in der nächsten Ausbaustufe.</b>
        <p>Die Zugriffsregeln für diesen Bereich sind bereits vorbereitet (Firestore/Storage).</p></div></section>
    </>
  )
}
