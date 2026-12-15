import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { CHECK_GROUPS, COMPANY, uploadUrl } from './protocol';
const W = 210, M = 15, R = W - M, BOTTOM = 280;
const GREY = [233, 234, 236];
const SIG = [123, 46, 45];
const de = (iso) => (iso ? iso.split('-').reverse().join('.') : '');
export function contractNumber(r) {
    return r.contractNumber?.trim() || r.id.slice(0, 8).toUpperCase();
}
/** Erzeugt das Übergabe-Protokoll (A4) inkl. QR-Code zur Foto-Upload-Seite. */
export async function buildHandoverPdf(r) {
    if (!r.uploadToken)
        throw new Error('Für diese Vermietung gibt es noch keinen Upload-Token.');
    const link = uploadUrl(r.uploadToken);
    const qr = await QRCode.toDataURL(link, { margin: 0, width: 400, errorCorrectionLevel: 'M' });
    const created = r.createdAt ? r.createdAt.toDate() : new Date();
    const when = created.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'medium' });
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    let y = 0;
    const header = () => {
        doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...SIG);
        doc.text(COMPANY.name, M, 16);
        doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(60);
        doc.text(COMPANY.lines, R, 12, { align: 'right' });
        doc.setDrawColor(...SIG).setLineWidth(0.6).line(M, 22, R, 22);
        doc.setTextColor(0);
        y = 30;
    };
    const newPage = () => { doc.addPage(); header(); };
    const ensure = (h) => { if (y + h > BOTTOM)
        newPage(); };
    const section = (title) => {
        ensure(14);
        doc.setFillColor(...GREY).rect(M, y, R - M, 6, 'F');
        doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(0).text(title, M + 2, y + 4.3);
        y += 9;
    };
    const row = (label, value) => {
        ensure(5.5);
        doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(40);
        doc.text(label, M + 4, y);
        doc.setTextColor(0).text(value || '–', R - 2, y, { align: 'right' });
        doc.setDrawColor(235).setLineWidth(0.1).line(M + 4, y + 1.6, R - 2, y + 1.6);
        y += 5.5;
    };
    const kv = (label, lines) => {
        const body = lines.filter(Boolean);
        ensure(5 * Math.max(body.length, 1) + 2);
        doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90).text(label, M, y);
        doc.setTextColor(0);
        body.forEach((l, i) => doc.text(l, M + 42, y + i * 4.6));
        y += Math.max(body.length, 1) * 4.6 + 2;
    };
    const para = (text, size = 8.5) => {
        doc.setFont('helvetica', 'normal').setFontSize(size).setTextColor(40);
        const lines = doc.splitTextToSize(text, R - M);
        ensure(lines.length * 4 + 3);
        doc.text(lines, M, y);
        y += lines.length * 4 + 3;
    };
    header();
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(0);
    doc.text(`Lieferschein / Übergabe-Protokoll zu Mietvertrag ${contractNumber(r)}`, M, y);
    y += 9;
    kv('Kunde', [r.customerNumber ?? '', r.customerName, r.contactPerson ? `Herr/Frau ${r.contactPerson}` : '',
        ...(r.customerAddress ?? '').split('\n'), r.customerPhone ? `Tel. ${r.customerPhone}` : '']);
    kv('Baustelle', (r.site ?? '').split('\n'));
    kv('Bestellreferenz', [r.orderRef ?? '']);
    kv('Ansprechpartner', [r.createdByName ?? '']);
    kv('Mietzeitraum', [`${de(r.startDate)}${r.plannedEnd ? ` – ${de(r.plannedEnd)} (geplant)` : ''}`]);
    y += 2;
    kv('Gerätebezeichnung', [r.machineName]);
    kv('Gerätenummer', [r.inventoryNumber]);
    kv('Seriennummer', [r.serialNumber ?? '']);
    kv('Übergabe', [`${r.createdByName ?? ''}`, when]);
    y += 2;
    section('Betriebsstände und Servicetermine');
    row('Betriebsstunden', r.hours ?? '');
    row('Wartung / Inspektion fällig bei Std', r.serviceDueHours ?? '');
    row('Kraftstofftank voll?', r.fuelFull ?? '');
    y += 2;
    for (const g of CHECK_GROUPS) {
        section(g.title);
        const vals = (g.id === 'checks' ? r.checks : r.accessories) ?? {};
        for (const i of g.items)
            row(i.label, vals[i.key] ?? '');
        y += 2;
    }
    section('Vorschäden');
    para(r.preDamages?.trim() || 'Keine Vorschäden dokumentiert.', 9);
    if (r.note?.trim()) {
        section('Notiz');
        para(r.note.trim(), 9);
    }
    // QR-Code-Block
    ensure(62);
    para('Die Fotodokumentation (Vorschäden, Zustand bei Übergabe/Rücknahme) wird über den folgenden QR-Code erfasst – '
        + 'einfach mit dem Handy scannen und Fotos zu dieser Maschine hochladen.', 9);
    const qrSize = 38;
    doc.setDrawColor(200).setLineWidth(0.2).rect(M, y, R - M, qrSize + 14);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(0);
    doc.text('Mit diesem QR-Code gelangen Sie zur Fotodokumentation', W / 2, y + 5.5, { align: 'center' });
    doc.addImage(qr, 'PNG', (W - qrSize) / 2, y + 8, qrSize, qrSize);
    y += qrSize + 18;
    para('Der Mieter verpflichtet sich, den Vermieter über notwendige Inspektionsarbeiten zu informieren.');
    para('Der Abholer bestätigt die Übernahme der Mietsachen im dokumentierten Zustand. Der Empfänger/Mieter bestätigt den Erhalt der '
        + 'Mietsachen im dokumentierten Zustand mit Bedienungsanleitung und Einweisung.');
    para('Der Abholer/Mieter der Mietsachen wurde auf den Mietsachen mit der Bedienung, Wartung und der Sicherheit vertraut gemacht.');
    para(`Ergänzend gelten die Allgemeinen Mietbedingungen der ${COMPANY.name}.`);
    // Unterschriften (eigene Seite)
    newPage();
    doc.setFont('helvetica', 'bold').setFontSize(13).text(`Unterschriften zu Mietvertrag ${contractNumber(r)}`, M, y);
    y += 10;
    const cols = ['Abholung', 'Empfänger Baustelle', 'Eingewiesene Person auf Baustelle'];
    const cw = (R - M - 8) / 3;
    cols.forEach((c, i) => {
        const x = M + i * (cw + 4);
        doc.setFont('helvetica', 'bold').setFontSize(9).text(c, x, y);
        doc.setDrawColor(150).setLineWidth(0.3).rect(x, y + 3, cw, 38);
        doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(90).text('Name / Firma / Unterschrift', x, y + 45);
        doc.setTextColor(0);
    });
    y += 56;
    doc.setFont('helvetica', 'normal').setFontSize(9);
    doc.text('Kennzeichen (Abholfahrzeug): ______________________', M, y);
    doc.text(`Datum: ${when}`, M + 100, y);
    // Fußzeile mit Seitenzahl
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120);
        doc.text(`Seite ${p}/${n}`, W / 2, 290, { align: 'center' });
    }
    return doc;
}
export async function downloadHandoverPdf(r) {
    const doc = await buildHandoverPdf(r);
    doc.save(`Uebergabe-Protokoll ${contractNumber(r)}.pdf`);
}
/** Separates Rückgabe-Protokoll mit eigenem QR-Code für Rückgabe-Fotos. */
export async function buildReturnPdf(r) {
    if (!r.returnUploadToken)
        throw new Error('Für die Rückgabe gibt es noch keinen Foto-QR-Code.');
    const link = uploadUrl(r.returnUploadToken);
    const qr = await QRCode.toDataURL(link, { margin: 0, width: 400, errorCorrectionLevel: 'M' });
    const returned = r.returnedAt ? r.returnedAt.toDate() : new Date();
    const when = returned.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'medium' });
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, M = 15, R = 195;
    let y = 30;
    doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(146, 47, 43).text(COMPANY.name, M, 16);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(60).text(COMPANY.lines, R, 12, { align: 'right' });
    doc.setDrawColor(146, 47, 43).line(M, 22, R, 22);
    const line = (label, value) => { doc.setFont('helvetica', 'normal').setFontSize(10).text(label, M, y); doc.setFont('helvetica', 'bold').text(value?.trim() || '–', 90, y); y += 8; };
    doc.setFont('helvetica', 'bold').setFontSize(14).text(`Rückgabe-Protokoll – Mietvertrag ${contractNumber(r)}`, M, y);
    y += 14;
    line('Kunde', r.customerName);
    line('Maschine', `${r.machineName} (${r.inventoryNumber})`);
    line('Seriennummer', r.serialNumber);
    line('Mietzeitraum', `${de(r.startDate)}${r.plannedEnd ? ` – ${de(r.plannedEnd)}` : ''}`);
    line('Rückgabe am', when);
    line('Rücknahme durch', r.returnedByName || '');
    y += 5;
    doc.setFillColor(233, 234, 236).rect(M, y, 180, 7, 'F');
    doc.setFont('helvetica', 'bold').setFontSize(10).text('Betriebsstände und Zustand bei Rückgabe', M + 2, y + 5);
    y += 14;
    line('Betriebsstunden', r.returnedHours);
    line('Kilometerstand', r.returnedKilometers);
    line('Kraftstoffstand', r.returnedFuel);
    doc.setFont('helvetica', 'normal').setFontSize(10).text('Festgestellte Schäden / Bemerkungen:', M, y);
    y += 7;
    const damageLines = doc.splitTextToSize(r.returnDamages?.trim() || 'Keine zusätzlichen Schäden dokumentiert.', 178);
    doc.text(damageLines, M, y);
    y += damageLines.length * 5 + 8;
    doc.setFillColor(233, 234, 236).rect(M, y, 180, 7, 'F');
    doc.setFont('helvetica', 'bold').text('Fotodokumentation Rückgabe', M + 2, y + 5);
    y += 12;
    doc.setFont('helvetica', 'normal').setFontSize(9).text('QR-Code scannen, um Fotos zum Rückgabezustand dieser Maschine hochzuladen.', M, y);
    y += 5;
    doc.addImage(qr, 'PNG', (W - 42) / 2, y, 42, 42);
    y += 49;
    doc.setFont('helvetica', 'normal').setFontSize(9).text('Unterschrift Vermieter: __________________________', M, y).text('Unterschrift Kunde: __________________________', 110, y);
    doc.setFont('helvetica', 'normal').setFontSize(9).text(`Erstellt: ${when}`, M, 278);
    return doc;
}
export async function downloadReturnPdf(r) { const doc = await buildReturnPdf(r); doc.save(`Rueckgabe-Protokoll ${contractNumber(r)}.pdf`); }
