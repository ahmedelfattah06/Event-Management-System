import PDFDocument from 'pdfkit';

export interface TicketPdfData {
  ticketCode: string;
  holderName: string;
  qrDataUrl: string;
  eventTitle: string;
  eventLocation: string;
  startAt: Date;
  ticketType: string;
  price: number;
  organizerName: string;
  bookingId: string;
}

const C = {
  ink: '#15173B',
  ultra: '#3B3BF5',
  paper: '#F7F7FB',
  mist: '#ECECFA',
  marigold: '#FFB81F',
  muted: '#5B5E85',
};

const dateFmt = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);

/** Builds a ticket-shaped PDF: notched paper, dashed perforation, QR on the stub. */
export function generateTicketPdf(data: TicketPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const W = 595;
      const H = 270;
      const split = 405;
      const doc = new PDFDocument({ size: [W, H], margin: 0, info: { Title: `EMS ticket ${data.ticketCode}` } });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // paper background
      doc.rect(0, 0, W, H).fill(C.paper);

      // ticket body
      doc.save();
      doc.roundedRect(18, 14, W - 36, H - 28, 14).fill('#FFFFFF');
      doc.lineWidth(1).strokeColor(C.mist).roundedRect(18, 14, W - 36, H - 28, 14).stroke();
      doc.restore();

      // notches cut into the top and bottom edges at the perforation
      doc.circle(split, 14, 13).fill(C.paper);
      doc.circle(split, H - 14, 13).fill(C.paper);
      doc.lineWidth(1).strokeColor(C.mist);
      doc.circle(split, 14, 13).stroke();
      doc.circle(split, H - 14, 13).stroke();

      // ink header strip
      doc.save();
      doc.roundedRect(18, 14, split - 18, 46, 14).fill(C.ink);
      doc.rect(18, 40, split - 18, 20).fill(C.ink);
      doc.restore();
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(15).text('EMS', 40, 30);
      doc.fillColor(C.marigold).font('Helvetica-Bold').fontSize(8).text('ADMIT ONE', 76, 35, { characterSpacing: 1.5 });
      doc.fillColor(C.muted).font('Helvetica').fontSize(8).text(`BOOKING ${data.bookingId.slice(0, 12).toUpperCase()}`, 40, 52);

      // event
      doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(21);
      doc.text(data.eventTitle, 40, 78, { width: split - 70, height: 54, ellipsis: true, lineGap: 1 });
      doc.fillColor(C.ultra).font('Helvetica-Bold').fontSize(8).text('WHEN', 40, 140);
      doc.fillColor(C.ink).font('Helvetica').fontSize(10.5).text(dateFmt(data.startAt), 40, 152, { width: split - 70 });
      doc.fillColor(C.ultra).font('Helvetica-Bold').fontSize(8).text('WHERE', 40, 172);
      doc.fillColor(C.ink).font('Helvetica').fontSize(10.5).text(data.eventLocation, 40, 184, { width: split - 70, ellipsis: true });
      doc.fillColor(C.ultra).font('Helvetica-Bold').fontSize(8).text('HOLDER', 40, 204);
      doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(11).text(data.holderName, 40, 216, { width: 200 });
      doc.fillColor(C.muted).font('Helvetica').fontSize(8).text(`Organized by ${data.organizerName}`, 250, 218, {
        width: split - 280,
        ellipsis: true,
      });

      // perforation
      doc.save();
      doc.dash(4, { space: 4 });
      doc.lineWidth(1.2).strokeColor('#C9C9E8');
      doc.moveTo(split, 34).lineTo(split, H - 34).stroke();
      doc.undash();
      doc.restore();

      // stub
      doc.fillColor(C.marigold).font('Helvetica-Bold').fontSize(8).text('ADMIT ONE', split + 22, 30, { characterSpacing: 1.5 });
      doc.fillColor(C.ink).font('Helvetica-Bold').fontSize(12).text(data.ticketType, split + 22, 44, { width: 150, ellipsis: true });

      const qrBase64 = data.qrDataUrl.split(',')[1] ?? '';
      const qr = Buffer.from(qrBase64, 'base64');
      if (qr.length) doc.image(qr, split + 45, 72, { width: 122, height: 122 });

      doc.fillColor(C.ink).font('Courier-Bold').fontSize(9).text(data.ticketCode, split + 12, 208, {
        width: W - split - 30,
        align: 'center',
      });
      doc.fillColor(C.muted).font('Helvetica').fontSize(7.5).text(
        `EGP ${data.price.toLocaleString('en-EG')} · Scan at the gate`,
        split + 12,
        224,
        { width: W - split - 30, align: 'center' },
      );
      doc.fillColor(C.muted).font('Helvetica').fontSize(6.5).text('Non-transferable · One entry', 40, 240);

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
