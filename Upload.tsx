import { useRef, useState } from 'react'
import { Camera, Check, Images } from 'lucide-react'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { storage } from '../firebase'
import { TOKEN_RE } from '../lib/protocol'

/** Verkleinert Fotos vor dem Upload (spart Mobilfunk-Daten, Original-Qualität reicht ab 2000 px nicht mehr zu). */
async function shrink(file: File, max = 2200): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>(res => c.toBlob(res, 'image/jpeg', 0.85))
    return blob ?? file
  } catch { return file }
}

const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join('')

/** Öffentliche Seite (ohne Login) – wird über den QR-Code im Übergabe-Protokoll geöffnet. */
export default function Upload({ token }: { token: string }) {
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)
  const [err, setErr] = useState('')

  if (!TOKEN_RE.test(token) || !storage) {
    return <div className="upload-page"><div className="upload-card"><h1>Link ungültig</h1><p>Bitte den QR-Code im Protokoll erneut scannen.</p></div></div>
  }
  const st = storage

  async function send(files: FileList | null) {
    if (!files || files.length === 0) return
    const list = Array.from(files).filter(f => f.type.startsWith('image/'))
    if (list.length === 0) { setErr('Bitte Bilder auswählen.'); return }
    setBusy(true); setErr(''); setTotal(t => t + list.length)
    for (const f of list) {
      try {
        const blob = await shrink(f)
        const r = ref(st, `rentalPhotos/${token}/${Date.now()}-${rid()}.jpg`)
        await uploadBytes(r, blob, { contentType: blob.type.startsWith('image/') ? blob.type : 'image/jpeg' })
        await getDownloadURL(r).catch(() => undefined)
        setDone(d => d + 1)
      } catch { setErr('Ein Foto konnte nicht hochgeladen werden. Bitte Verbindung prüfen und erneut versuchen.') }
    }
    setBusy(false)
    if (cam.current) cam.current.value = ''
    if (gal.current) gal.current.value = ''
  }

  return (
    <div className="upload-page">
      <div className="upload-card">
        <div className="upload-brand">VE-Log</div>
        <h1>Fotodokumentation</h1>
        <p>Fotos zu dieser Maschine hochladen (Vorschäden, Zustand, Schäden bei Rückgabe).</p>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => void send(e.target.files)} />
        <input ref={gal} type="file" accept="image/*" multiple hidden onChange={e => void send(e.target.files)} />
        <button className="primary upload-btn" disabled={busy} onClick={() => cam.current?.click()}><Camera size={20} /> Foto aufnehmen</button>
        <button className="secondary upload-btn" disabled={busy} onClick={() => gal.current?.click()}><Images size={20} /> Aus Galerie wählen</button>
        {busy && <p className="muted">Lädt hoch … {done}/{total}</p>}
        {!busy && done > 0 && <p className="upload-ok"><Check size={18} /> {done} Foto{done === 1 ? '' : 's'} hochgeladen. Weitere können jederzeit folgen.</p>}
        {err && <div className="error-box" role="alert">{err}</div>}
      </div>
    </div>
  )
}
