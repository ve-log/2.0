// Gemeinsame Definitionen für Übergabe-Protokoll, PDF und Foto-Upload.
export const COMPANY = {
    name: 'VE-Log GmbH',
    lines: ['Baumaschinenvermietung', 'Sperberweg 15', '91056 Erlangen'] // ← bei Bedarf anpassen
};
export const OPTIONS = {
    io: ['i.O.', 'Mangel', 'N/A'],
    yn: ['Ja', 'Nein'],
    acc: ['Vorhanden', 'Fehlt', 'N/A']
};
export const DEFAULT_VALUE = { io: 'i.O.', yn: 'Ja', acc: 'Vorhanden' };
const io = (key, label) => ({ key, label, kind: 'io' });
const yn = (key, label) => ({ key, label, kind: 'yn' });
const acc = (key, label) => ({ key, label, kind: 'acc' });
export const CHECK_GROUPS = [
    { id: 'checks', title: 'Flüssigkeiten & Funktionskontrolle', items: [
            io('hydraulikoel', 'Hydrauliköl'), io('motoroel', 'Motoröl'), io('kuehlwasser', 'Kühlwasser'),
            io('motor', 'Motor'), io('tankanzeige', 'Tankanzeige'), io('elektrik', 'Elektrik allgemein'),
            io('beleuchtung', 'Elektrik Beleuchtung (StVZO)'), io('hydraulik', 'Hydraulik Funktionsprüfung')
        ] },
    { id: 'checks', title: 'Allgemeinzustand', items: [
            yn('gereinigt', 'Gerät gereinigt'), io('luftfilter', 'Luftfilter'), io('kabinenfilter', 'Kabinenfilter'),
            io('leckagen', 'Leckagen'), io('abschmierung', 'Abschmierung'), yn('qraufkleber', 'QR-Code Aufkleber i.O.?')
        ] },
    { id: 'accessories', title: 'Zubehör / Dokumente', items: [
            acc('fettpresse', 'Fettpresse'), acc('werkzeug', 'Werkzeug'), acc('bedienungsanleitung', 'Bedienungsanleitung'),
            acc('konformitaet', 'Konformitätserklärung'), acc('tanksieb', 'Tanksieb'), acc('zuendschluessel', 'Zündschlüssel'),
            acc('vorhaengeschloesser', 'Vorhängeschlösser')
        ] }
];
export function defaultValues(id) {
    const out = {};
    for (const g of CHECK_GROUPS)
        if (g.id === id)
            for (const i of g.items)
                out[i.key] = DEFAULT_VALUE[i.kind];
    return out;
}
/** Zufälliger, nicht erratbarer Token (≈ 143 Bit) für den Foto-Upload-Link. */
export function newUploadToken(length = 28) {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint32Array(length));
    return Array.from(bytes, b => chars[b % chars.length]).join('');
}
export const TOKEN_RE = /^[a-z0-9]{20,64}$/;
/** Link, den der QR-Code im PDF enthält (funktioniert auch auf GitHub Pages unter /2.0/). */
export function uploadUrl(token) {
    const base = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`;
    return `${base}#/upload/${token}`;
}
