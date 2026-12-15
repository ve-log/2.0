import { useRef, useState } from 'react';
import { Camera, Check, Images } from 'lucide-react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../firebase';
import { TOKEN_RE } from '../lib/protocol';
/** Konvertiert unterstützte Handy-Bilder in ein kompaktes JPEG. */
async function toJpeg(file, max = 2200) {
    let bitmap = null;
    try {
        if (typeof createImageBitmap === 'function')
            bitmap = await createImageBitmap(file);
    }
    catch { /* Browser kann z. B. HEIC nicht dekodieren. */ }
    if (!bitmap) {
        throw new Error('Dieses Bildformat kann dein Browser nicht öffnen (häufig HEIC). Bitte in der Galerie als JPG/JPEG teilen oder ein anderes Foto auswählen.');
    }
    try {
        const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx)
            throw new Error('Bildverarbeitung auf diesem Gerät nicht verfügbar.');
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Foto konnte nicht in JPEG umgewandelt werden.')), 'image/jpeg', 0.84));
        return blob;
    }
    finally {
        bitmap.close();
    }
}
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
function explainUploadError(error) {
    const code = error?.code ?? '';
    if (code === 'storage/unauthorized')
        return 'Firebase hat den Upload abgelehnt. Bitte Storage-Regeln prüfen und mit „firebase deploy --only storage“ veröffentlichen.';
    if (code === 'storage/bucket-not-found' || code === 'storage/unknown')
        return 'Firebase Storage wurde nicht gefunden. Bitte storageBucket in der .env-Datei und den Storage-Bucket in Firebase prüfen.';
    if (code === 'storage/retry-limit-exceeded' || code === 'storage/canceled')
        return 'Upload unterbrochen. Bitte Internetverbindung prüfen und erneut versuchen.';
    if (error instanceof Error)
        return error.message;
    return 'Unbekannter Upload-Fehler. Bitte Verbindung und Firebase-Konfiguration prüfen.';
}
/** Öffentliche Seite ohne Login – wird über den geheimen QR-Code-Token geöffnet. */
export default function Upload({ token }) {
    const cam = useRef(null);
    const gal = useRef(null);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(0);
    const [total, setTotal] = useState(0);
    const [err, setErr] = useState('');
    const [success, setSuccess] = useState('');
    if (!TOKEN_RE.test(token) || !storage) {
        return <div className="upload-page"><div className="upload-card"><h1>Link ungültig</h1><p>Bitte den QR-Code im Übergabe-Protokoll erneut scannen. Falls Firebase nicht eingerichtet ist, muss die .env-Konfiguration ergänzt werden.</p></div></div>;
    }
    const st = storage;
    async function send(files) {
        if (!files || files.length === 0)
            return;
        const list = Array.from(files).filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
        if (list.length === 0) {
            setErr('Bitte eine Bilddatei auswählen.');
            return;
        }
        setBusy(true);
        setErr('');
        setSuccess('');
        setDone(0);
        setTotal(list.length);
        let uploaded = 0;
        for (const file of list) {
            try {
                const blob = await toJpeg(file);
                const path = `rentalPhotos/${token}/${Date.now()}-${rid()}.jpg`;
                const storageRef = ref(st, path);
                await uploadBytes(storageRef, blob, { contentType: 'image/jpeg', customMetadata: { originalName: file.name.slice(0, 120), uploadedAt: new Date().toISOString() } });
                await getDownloadURL(storageRef);
                uploaded += 1;
                setDone(uploaded);
            }
            catch (e) {
                setErr(`${file.name}: ${explainUploadError(e)}`);
            }
        }
        setBusy(false);
        if (uploaded > 0)
            setSuccess(`${uploaded} von ${list.length} Foto(s) erfolgreich hochgeladen. Die Fotos sind dauerhaft in der Maschinenakte unter Maschinen → Fotos sichtbar.`);
        if (cam.current)
            cam.current.value = '';
        if (gal.current)
            gal.current.value = '';
    }
    return (<div className="upload-page">
      <div className="upload-card">
        <div className="upload-brand">VE-Log</div>
        <h1>Fotodokumentation</h1>
        <p>Fotos zum Maschinenzustand hochladen. Der QR-Code ordnet die Bilder automatisch der Übergabe oder Rückgabe zu.</p>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => void send(e.target.files)}/>
        <input ref={gal} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={e => void send(e.target.files)}/>
        <button className="primary upload-btn" disabled={busy} onClick={() => cam.current?.click()}><Camera size={20}/> Foto aufnehmen</button>
        <button className="secondary upload-btn" disabled={busy} onClick={() => gal.current?.click()}><Images size={20}/> Aus Galerie wählen</button>
        {busy && <p className="muted">Lädt hoch … {done}/{total}</p>}
        {success && <p className="upload-ok"><Check size={18}/> {success}</p>}
        {err && <div className="error-box" role="alert">{err}</div>}
      </div>
    </div>);
}
