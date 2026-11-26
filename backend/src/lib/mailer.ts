import fs from 'fs';
import path from 'path';
import nodemailer, { Transporter } from 'nodemailer';
import { env } from './env';
import { escapeHtml, money, dateLabel } from './format';

let transporter: Transporter | null = null;
if (env.smtp.host) {
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
}

const outbox = path.resolve(__dirname, '../../outbox');

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}

/** SMTP when configured, otherwise console + /backend/outbox HTML file. */
export async function sendMail(options: MailOptions): Promise<void> {
  if (transporter) {
    await transporter.sendMail({ from: env.smtp.from, ...options });
    return;
  }
  fs.mkdirSync(outbox, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(outbox, `${stamp}-${options.to.replace(/[^a-z0-9]/gi, '_')}.html`);
  fs.writeFileSync(
    file,
    `<!-- To: ${escapeHtml(options.to)} | Subject: ${escapeHtml(options.subject)} -->\n${options.html}`,
    'utf8',
  );
  console.log(`\n[mail] ${options.subject} -> ${options.to}`);
  console.log(`[mail] SMTP not configured. Saved to ${file}\n`);
}

const brand = {
  ink: '#15173B',
  ultra: '#3B3BF5',
  paper: '#F7F7FB',
  mist: '#ECECFA',
  marigold: '#FFB81F',
  muted: '#5B5E85',
};

export function emailLayout(title: string, body: string, preheader = ''): string {
  return `<!doctype html>
<html lang="en" dir="ltr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${brand.paper};font-family:'Plus Jakarta Sans',Helvetica,Arial,sans-serif;color:${brand.ink};">
<span style="display:none;visibility:hidden;opacity:0;height:0;width:0">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${brand.paper};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid ${brand.mist};border-radius:14px;overflow:hidden;">
<tr><td style="background:${brand.ink};padding:20px 28px;color:#fff;">
  <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">EMS</span>
  <span style="float:right;font-size:12px;color:${brand.marigold};padding-top:5px;">ADMIT ONE · تذكرة دخول</span>
</td></tr>
<tr><td style="padding:28px;">${body}</td></tr>
<tr><td style="padding:18px 28px;border-top:1px dashed ${brand.mist};color:${brand.muted};font-size:12px;">
  EMS · Event Management System · القاهرة<br>
  This message was sent because you have an EMS account. · أُرسلت هذه الرسالة لأن لديك حسابًا على EMS.
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;background:${brand.ultra};color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;">${escapeHtml(label)}</a>`;

const stub = (rows: [string, string][]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${brand.ink};border-radius:14px;margin:20px 0;color:#fff;">
<tr><td style="padding:20px 22px;">
${rows
  .map(
    ([k, v]) =>
      `<div style="font-size:11px;color:${brand.marigold};margin-top:8px;">${escapeHtml(k)}</div>
       <div style="font-size:16px;font-weight:600;">${escapeHtml(v)}</div>`,
  )
  .join('')}
</td></tr></table>`;

export const welcomeEmail = (name: string) =>
  emailLayout(
    'Welcome to EMS',
    `<h1 style="font-size:26px;margin:0 0 12px;">Welcome, ${escapeHtml(name)}</h1>
     <p style="line-height:1.6;color:${brand.muted};">Your account is ready. Browse events across Cairo, Alexandria and beyond, and keep every ticket in one place.</p>
     <p dir="rtl" lang="ar" style="line-height:1.8;color:${brand.muted};">أهلًا ${escapeHtml(name)}، حسابك جاهز الآن. تصفّح الفعاليات واحتفظ بكل تذاكرك في مكان واحد.</p>
     ${button(`${env.frontendUrl}/events`, 'Browse events')}`,
    'Your EMS account is ready',
  );

export function passwordResetEmail(name: string, link: string) {
  return emailLayout(
    'Reset your password',
    `<h1 style="font-size:26px;margin:0 0 12px;">Reset your password</h1>
     <p style="line-height:1.6;color:${brand.muted};">Hi ${escapeHtml(name)}, use the button below to choose a new password. The link expires in one hour.</p>
     <p dir="rtl" lang="ar" style="line-height:1.8;color:${brand.muted};">استخدم الرابط أدناه لاختيار كلمة مرور جديدة. ينتهي الرابط بعد ساعة.</p>
     ${button(link, 'Choose a new password')}
     <p style="font-size:12px;color:${brand.muted};word-break:break-all;">${escapeHtml(link)}</p>`,
    'Choose a new EMS password',
  );
}

export function bookingConfirmationEmail(opts: {
  name: string;
  eventTitle: string;
  startAt: Date;
  location: string;
  bookingId: string;
  total: number;
  ticketCount: number;
}) {
  return emailLayout(
    'Your tickets are ready',
    `<h1 style="font-size:26px;margin:0 0 12px;">You are going</h1>
     <p style="line-height:1.6;color:${brand.muted};">Hi ${escapeHtml(opts.name)}, your payment went through and ${opts.ticketCount} ticket${opts.ticketCount > 1 ? 's are' : ' is'} ready.</p>
     ${stub([
       ['EVENT · الفعالية', opts.eventTitle],
       ['WHEN · الموعد', dateLabel(opts.startAt)],
       ['WHERE · المكان', opts.location],
       ['TOTAL · الإجمالي', money(opts.total)],
     ])}
     <p style="line-height:1.6;color:${brand.muted};">The PDF ticket is attached. Open your tickets for the QR code, or add the event to your calendar.</p>
     <p dir="rtl" lang="ar" style="line-height:1.8;color:${brand.muted};">تذكرة PDF مرفقة. افتح تذاكرك لعرض رمز QR أو أضف الفعالية إلى تقويمك.</p>
     ${button(`${env.frontendUrl}/tickets`, 'Open my tickets')}
     <p style="font-size:12px;color:${brand.muted};">Booking ${escapeHtml(opts.bookingId)}</p>`,
    `Your tickets for ${opts.eventTitle}`,
  );
}

export function cancellationEmail(opts: {
  name: string;
  eventTitle: string;
  amount: number;
  refunded: boolean;
}) {
  return emailLayout(
    'Booking cancelled',
    `<h1 style="font-size:26px;margin:0 0 12px;">Booking cancelled</h1>
     <p style="line-height:1.6;color:${brand.muted};">Hi ${escapeHtml(opts.name)}, your booking for ${escapeHtml(opts.eventTitle)} has been cancelled.</p>
     ${
       opts.refunded
         ? `<p style="line-height:1.6;color:${brand.muted};">${money(opts.amount)} has been refunded to your original payment method.</p>`
         : ''
     }
     <p dir="rtl" lang="ar" style="line-height:1.8;color:${brand.muted};">أُلغي حجزك لفعالية ${escapeHtml(opts.eventTitle)}${opts.refunded ? ' وتم رد المبلغ' : ''}.</p>
     ${button(`${env.frontendUrl}/events`, 'Find another event')}`,
    'Your EMS booking was cancelled',
  );
}

export function eventCancelledEmail(opts: { name: string; eventTitle: string; amount: number }) {
  return emailLayout(
    'Event cancelled',
    `<h1 style="font-size:26px;margin:0 0 12px;">The event was cancelled</h1>
     <p style="line-height:1.6;color:${brand.muted};">Hi ${escapeHtml(opts.name)}, the organizer cancelled ${escapeHtml(opts.eventTitle)}. Your payment of ${money(opts.amount)} will be refunded.</p>
     <p dir="rtl" lang="ar" style="line-height:1.8;color:${brand.muted};">ألغى المنظّم فعالية ${escapeHtml(opts.eventTitle)}. سيتم رد مبلغ ${money(opts.amount)}.</p>`,
    'An event you booked was cancelled',
  );
}
