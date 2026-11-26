const pad = (n: number) => String(n).padStart(2, '0');

const utc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(
    d.getUTCMinutes(),
  )}${pad(d.getUTCSeconds())}Z`;

const esc = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

const fold = (line: string) => {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length) {
    parts.push(' ' + rest.slice(0, 74));
    rest = rest.slice(74);
  }
  return parts.join('\r\n');
};

export interface IcsData {
  ticketCode: string;
  eventTitle: string;
  description: string;
  location: string;
  startAt: Date;
  endAt: Date;
  organizerName: string;
}

export function generateIcs(data: IcsData): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EMS//Event Management System//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${data.ticketCode}@ems.local`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(data.startAt)}`,
    `DTEND:${utc(data.endAt)}`,
    `SUMMARY:${esc(data.eventTitle)}`,
    `DESCRIPTION:${esc(`${data.description}\nTicket ${data.ticketCode} · ${data.organizerName}`)}`,
    `LOCATION:${esc(data.location)}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(data.eventTitle)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
