// Gemeinsame Definitionen für Übergabe-Protokoll, PDF und Foto-Upload.

export const COMPANY = {
  name: 'VE-Log GmbH',
  lines: ['Baumaschinenvermietung', 'Sperberweg 15', '91056 Erlangen']   // ← bei Bedarf anpassen
}

export type CheckKind = 'io' | 'yn' | 'acc'
export const OPTIONS: Record<CheckKind, string[]> = {
  io: ['i.O.', 'Mangel', 'N/A'],
  yn: ['Ja', 'Nein'],
  acc: ['Vorhanden', 'Fehlt', 'N/A']
}
export const DEFAULT_VALUE: Record<CheckKind, string> = { io: 'i.O.', yn: 'Ja', acc: 'Vorhanden' }

export interface CheckItem { key: string; label: string; kind: CheckKind }
export interface CheckGroup { id: 'checks' | 'accessories'; title: string; items: CheckItem[] }

const io = (key: string, label: string): CheckItem => ({ key, label, kind: 'io' })
const yn = (key: string, label: string): CheckItem => ({ key, label, kind: 'yn' })
const acc = (key: string, label: string): CheckItem => ({ key, label, kind: 'acc' })

export const CHECK_GROUPS: CheckGroup[] = [
  { id: 'checks', title: 'Flüssigkeiten & Funktionskontrolle', items: [
    io('hydraulikoel', 'Hydrauliköl'), io('motoroel', 'Motoröl'), io('kuehlwasser', 'Kühlwasser'),
    io('motor', 'Motor'), io('tankanzeige', 'Tankanzeige'), io('elektrik', 'Elektrik allgemein'),
    io('beleuchtung', 'Elektrik Beleuchtung (StVZO)'), io('hydraulik', 'Hydraulik Funktionsprüfung') ] },
  { id: 'checks', title: 'Allgemeinzustand', items: [
    yn('gereinigt', 'Gerät gereinigt'), io('luftfilter', 'Luftfilter'), io('kabinenfilter', 'Kabinenfilter'),
    io('leckagen', 'Leckagen'), io('abschmierung', 'Abschmierung'), yn('qraufkleber', 'QR-Code Aufkleber i.O.?') ] },
  { id: 'accessories', title: 'Zubehör / Dokumente', items: [
    acc('fettpresse', 'Fettpresse'), acc('werkzeug', 'Werkzeug'), acc('bedienungsanleitung', 'Bedienungsanleitung'),
    acc('konformitaet', 'Konformitätserklärung'), acc('tanksieb', 'Tanksieb'), acc('zuendschluessel', 'Zündschlüssel'),
    acc('vorhaengeschloesser', 'Vorhängeschlösser') ] }
]

export function defaultValues(id: 'checks' | 'accessories'): Record<string, string> {
  const out: Record<string, string> = {}
  for (const g of CHECK_GROUPS) if (g.id === id) for (const i of g.items) out[i.key] = DEFAULT_VALUE[i.kind]
  return out
}

/** Zufälliger, nicht erratbarer Token (≈ 143 Bit) für den Foto-Upload-Link. */
export function newUploadToken(length = 28): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint32Array(length))
  return Array.from(bytes, b => chars[b % chars.length]).join('')
}

export const TOKEN_RE = /^[a-z0-9]{20,64}$/

/** Link, den der QR-Code im PDF enthält (funktioniert auch auf GitHub Pages unter /2.0/). */
export function uploadUrl(token: string): string {
  const base = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`
  return `${base}#/upload/${token}`
}
