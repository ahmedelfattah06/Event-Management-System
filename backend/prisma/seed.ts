import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createQrToken, randomCode } from '../src/lib/security';

const prisma = new PrismaClient();
const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:4000';
const uploads = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploads, { recursive: true });

const now = Date.now();
const hours = (n: number) => n * 60 * 60 * 1000;
const days = (n: number) => n * 24 * 60 * 60 * 1000;
const at = (base: number, hour = 20, minute = 0) => {
  const d = new Date(base);
  d.setHours(hour, minute, 0, 0);
  return d;
};

/** Graphic poster covers, drawn locally so the seed never calls an external CDN. */
function writeCover(name: string, bg: string, accent: string, accent2: string, seed: number) {
  const rand = (n: number) => ((Math.sin(seed * 99 + n) + 1) / 2).toFixed(3);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675">
  <rect width="1200" height="675" fill="${bg}"/>
  <circle cx="${(Number(rand(1)) * 900 + 150).toFixed(0)}" cy="${(Number(rand(2)) * 300 + 160).toFixed(0)}" r="${(Number(rand(3)) * 150 + 130).toFixed(0)}" fill="${accent}"/>
  <path d="M0 ${(Number(rand(4)) * 200 + 380).toFixed(0)} Q 300 ${(Number(rand(5)) * 160 + 300).toFixed(0)} 600 ${(Number(rand(6)) * 200 + 380).toFixed(0)} T 1200 ${(Number(rand(7)) * 200 + 380).toFixed(0)} V675 H0 Z" fill="${accent2}" opacity="0.9"/>
  <g stroke="${bg}" stroke-width="2" opacity="0.5">
    <line x1="0" y1="540" x2="1200" y2="540"/>
    <line x1="0" y1="570" x2="1200" y2="570"/>
    <line x1="0" y1="600" x2="1200" y2="600"/>
  </g>
  <rect x="72" y="72" width="86" height="12" fill="${accent}"/>
  <rect x="72" y="100" width="44" height="44" fill="none" stroke="${accent}" stroke-width="8"/>
  <circle cx="${(Number(rand(8)) * 700 + 380).toFixed(0)}" cy="${(Number(rand(9)) * 100 + 200).toFixed(0)}" r="${(Number(rand(10)) * 40 + 24).toFixed(0)}" fill="${bg}" stroke="${accent}" stroke-width="6"/>
  <path d="M1200 0 L1200 240 L840 0 Z" fill="${accent2}" opacity="0.65"/>
  <path d="M0 675 L0 480 L300 675 Z" fill="${accent}" opacity="0.25"/>
</svg>`;
  fs.writeFileSync(path.join(uploads, name), svg, 'utf8');
  return `${backendUrl}/uploads/${name}`;
}

const covers = [
  writeCover('seed-jazz.svg', '#15173B', '#FFB81F', '#3B3BF5', 1),
  writeCover('seed-summit.svg', '#1E2150', '#7A7AFF', '#FFB81F', 2),
  writeCover('seed-calligraphy.svg', '#15173B', '#F7F7FB', '#3B3BF5', 3),
  writeCover('seed-derby.svg', '#0E1030', '#3B3BF5', '#FFB81F', 4),
  writeCover('seed-ramadan.svg', '#16183F', '#FFB81F', '#12A66A', 5),
  writeCover('seed-desert.svg', '#1E2150', '#FFC64A', '#D93A3F', 6),
  writeCover('seed-dubai.svg', '#15173B', '#3B3BF5', '#FFB81F', 7),
  writeCover('seed-bookfair.svg', '#0E1030', '#ECECFA', '#FFB81F', 8),
];

interface SeedTicketType {
  name: string;
  price: number;
  quantity: number;
  sold: number;
}

interface SeedEvent {
  title: string;
  description: string;
  category: string;
  location: string;
  start: Date;
  end: Date;
  capacity: number;
  refundable: boolean;
  refundDeadlineHours: number;
  status: string;
  organizer: 0 | 1;
  cover: string;
  types: SeedTicketType[];
}

const eventsData: SeedEvent[] = [
  {
    title: 'Cairo Jazz Festival · مهرجان القاهرة للجاز',
    description:
      'Three stages, one night on the Nile. Egyptian and international jazz ensembles play from sunset until the last encore at the Opera House gardens. · ثلاث مسارح وليلة واحدة على النيل، تقدم فيها فرق الجاز المصرية والعالمية حفلاتها حتى آخر تصفيق.',
    category: 'concert',
    location: 'Cairo Opera House, Zamalek · دار الأوبرا المصرية، الزمالك',
    start: new Date(now + hours(4)),
    end: new Date(now + hours(8)),
    capacity: 900,
    refundable: true,
    refundDeadlineHours: 2,
    status: 'PUBLISHED',
    organizer: 0,
    cover: covers[0],
    types: [
      { name: 'General admission · دخول عام', price: 450, quantity: 400, sold: 0 },
      { name: 'VIP terrace · شرفة كبار الزوار', price: 1200, quantity: 150, sold: 0 },
      { name: 'Student · طلاب', price: 250, quantity: 100, sold: 0 },
    ],
  },
  {
    title: 'Startup Summit Cairo · قمة الشركات الناشئة',
    description:
      'A full day of founders, investors and product teams. Talks on building in Egypt, a demo floor and one-to-one investor tables. · يوم كامل مع المؤسسين والمستثمرين وفرق المنتجات، جلسات عن البناء في مصر وأرضية للعروض وطاولات للمستثمرين.',
    category: 'conference',
    location: 'Cairo Convention Centre, Nasr City · مركز القاهرة للمؤتمرات، مدينة نصر',
    start: at(now + days(20), 9),
    end: at(now + days(20), 18),
    capacity: 600,
    refundable: true,
    refundDeadlineHours: 24,
    status: 'PUBLISHED',
    organizer: 0,
    cover: covers[1],
    types: [
      { name: 'Standard pass · تصريح عادي', price: 750, quantity: 250, sold: 0 },
      { name: 'Pro pass · تصريح احترافي', price: 1800, quantity: 150, sold: 0 },
      { name: 'Online stream · بث مباشر', price: 0, quantity: 200, sold: 0 },
    ],
  },
  {
    title: 'Arabic Calligraphy Workshop · ورشة الخط العربي',
    description:
      'A hands-on morning with reed pens, ink and paper. Learn the Diwani letterforms from a master calligrapher, materials included. · صباح عملي مع أقلام القصب والحبر والورق، تعلّم حروف الخط الديواني مع خطاط متمرس، والمواد مشمولة.',
    category: 'workshop',
    location: 'Bibliotheca Alexandrina, Alexandria · مكتبة الإسكندرية',
    start: at(now + days(8), 10),
    end: at(now + days(8), 14),
    capacity: 60,
    refundable: true,
    refundDeadlineHours: 12,
    status: 'PUBLISHED',
    organizer: 0,
    cover: covers[2],
    types: [
      { name: 'Workshop seat · مقعد الورشة', price: 300, quantity: 30, sold: 0 },
      { name: 'Seat + materials · مقعد ومواد', price: 450, quantity: 30, sold: 0 },
    ],
  },
  {
    title: 'Al Ahly vs Zamalek — Derby Night · ليلة الديربي',
    description:
      'The city stops for ninety minutes. Gates open three hours before kick-off; bring your ticket and your voice. · تتوقف المدينة تسعين دقيقة. تفتح البوابات قبل المباراة بثلاث ساعات، أحضر تذكرتك وصوتك.',
    category: 'sports',
    location: 'Cairo International Stadium, Nasr City · استاد القاهرة الدولي',
    start: at(now + days(30), 19),
    end: at(now + days(30), 22),
    capacity: 5000,
    refundable: false,
    refundDeadlineHours: 0,
    status: 'PUBLISHED',
    organizer: 1,
    cover: covers[3],
    types: [
      { name: 'Tribune · المدرج', price: 350, quantity: 3000, sold: 0 },
      { name: 'Premium · مميز', price: 900, quantity: 1000, sold: 0 },
      { name: 'VIP box · صندوق VIP', price: 2500, quantity: 10, sold: 0 },
    ],
  },
  {
    title: 'Ramadan Nights Exhibition · ليالي رمضان',
    description:
      'Lanterns, calligraphy and street food in the old quarter. A free evening exhibition with a guided tour of the restored houses. · فوانيس وخط عربي وأكل الشارع في الحي القديم. معرض مسائي مجاني مع جولة مرشدة في البيوت المرممة.',
    category: 'exhibition',
    location: 'Old Zagazig Cultural Quarter · حي الزقازيق القديم',
    start: at(now + days(6), 19),
    end: at(now + days(6), 23),
    capacity: 800,
    refundable: true,
    refundDeadlineHours: 6,
    status: 'PUBLISHED',
    organizer: 0,
    cover: covers[4],
    types: [
      { name: 'Free entry · دخول مجاني', price: 0, quantity: 500, sold: 0 },
      { name: 'Guided tour · جولة مرشدة', price: 120, quantity: 300, sold: 0 },
    ],
  },
  {
    title: 'Desert Sound Concert · حفل صوت الصحراء',
    description:
      'An open-air stage outside Riyadh with oud, electronics and a sky full of stars. Camping chairs welcome; bring a jacket. · مسرح مفتوح خارج الرياض مع العود والإلكترونيات وسماء مليئة بالنجوم. أحضر كرسيًا وسترة.',
    category: 'concert',
    location: 'Diriyah Desert Stage, Riyadh · مسرح الدرعية الصحراوي، الرياض',
    start: at(now + days(45), 21),
    end: at(now + days(45), 23),
    capacity: 3000,
    refundable: true,
    refundDeadlineHours: 72,
    status: 'PUBLISHED',
    organizer: 1,
    cover: covers[5],
    types: [
      { name: 'Lawn · الساحة', price: 200, quantity: 2000, sold: 0 },
      { name: 'Seated · مقاعد', price: 550, quantity: 800, sold: 0 },
      { name: 'Backstage · خلف الكواليس', price: 1400, quantity: 200, sold: 0 },
    ],
  },
  {
    title: 'Dubai Design Week · أسبوع دبي للتصميم',
    description:
      'Studios, prototypes and material libraries across Dubai Design District. One pass covers every open studio. · استوديوهات ونماذج ومكتبات مواد في حي دبي للتصميم. تصريح واحد يفتح كل الاستوديوهات.',
    category: 'exhibition',
    location: 'Dubai Design District (d3) · حي دبي للتصميم',
    start: at(now + days(60), 10),
    end: at(now + days(67), 21),
    capacity: 1200,
    refundable: true,
    refundDeadlineHours: 24,
    status: 'PUBLISHED',
    organizer: 1,
    cover: covers[6],
    types: [
      { name: 'Day pass · تصريح يوم', price: 150, quantity: 800, sold: 0 },
      { name: 'Week pass · تصريح أسبوع', price: 400, quantity: 400, sold: 0 },
    ],
  },
  {
    title: 'Alexandria Book Fair · معرض الإسكندرية للكتاب',
    description:
      'Two hundred publishers, a children’s corner and nightly readings by the sea. The week pass is already gone; day passes are almost finished. · مئتا دار نشر وركن للأطفال وقراءات مسائية على البحر. نفد تصريح الأسبوع، وبقيت أيام قليلة لتصريح اليوم.',
    category: 'exhibition',
    location: 'Alexandria Library Plaza, Corniche · ساحة مكتبة الإسكندرية، الكورنيش',
    start: at(now + days(15), 11),
    end: at(now + days(15), 21),
    capacity: 500,
    refundable: true,
    refundDeadlineHours: 24,
    status: 'PUBLISHED',
    organizer: 0,
    cover: covers[7],
    types: [
      { name: 'Day pass · تصريح يوم', price: 100, quantity: 20, sold: 0 },
      { name: 'Week pass · تصريح أسبوع', price: 350, quantity: 10, sold: 0 },
    ],
  },
];

async function main() {
  console.log('Seeding EMS…');

  // clear in dependency order so the seed is repeatable
  await prisma.attendance.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.bookingItem.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.eventStaff.deleteMany();
  await prisma.ticketType.deleteMany();
  await prisma.event.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.user.deleteMany();

  const [adminHash, passHash, staffHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Pass@1234', 10),
    bcrypt.hash('Staff@1234', 10),
  ]);

  const admin = await prisma.user.create({
    data: {
      name: 'Dina Fahmy',
      email: 'admin@ems.com',
      passwordHash: adminHash,
      role: 'ADMIN',
      phone: '+20 100 111 2233',
      isApproved: true,
    },
  });

  const organizerApproved = await prisma.user.create({
    data: {
      name: 'Nour El-Sayed',
      email: 'organizer@ems.com',
      passwordHash: passHash,
      role: 'ORGANIZER',
      organizationName: 'Nile Stages',
      phone: '+20 100 555 7788',
      isApproved: true,
    },
  });

  const organizerPending = await prisma.user.create({
    data: {
      name: 'Tarek Mostafa',
      email: 'pending@ems.com',
      passwordHash: passHash,
      role: 'ORGANIZER',
      organizationName: 'Delta Events',
      phone: '+20 101 222 3344',
      isApproved: false,
    },
  });

  const staff1 = await prisma.user.create({
    data: {
      name: 'Hassan Ali',
      email: 'staff1@ems.com',
      passwordHash: staffHash,
      role: 'STAFF',
      phone: '+20 102 888 9900',
      isApproved: true,
    },
  });
  const staff2 = await prisma.user.create({
    data: {
      name: 'Mariam Fouad',
      email: 'staff2@ems.com',
      passwordHash: staffHash,
      role: 'STAFF',
      phone: '+20 102 777 6655',
      isApproved: true,
    },
  });

  const attendeeNames = ['Amira Hassan', 'Omar Khaled', 'Salma Adel', 'Yousef Ibrahim', 'Layla Nabil'];
  const attendees = [];
  for (let i = 0; i < attendeeNames.length; i++) {
    attendees.push(
      await prisma.user.create({
        data: {
          name: attendeeNames[i],
          email: `attendee${i + 1}@ems.com`,
          passwordHash: passHash,
          role: 'ATTENDEE',
          phone: `+20 10${i} 444 55${i}6`,
          isApproved: true,
          createdAt: new Date(now - days(40 - i * 3)),
        },
      }),
    );
  }

  const organizers = [organizerApproved, organizerPending];
  const eventIds: string[] = [];

  for (let i = 0; i < eventsData.length; i++) {
    const e = eventsData[i];
    const event = await prisma.event.create({
      data: {
        organizerId: organizers[e.organizer].id,
        title: e.title,
        description: e.description,
        category: e.category,
        location: e.location,
        startAt: e.start,
        endAt: e.end,
        capacity: e.capacity,
        imageUrl: e.cover,
        status: e.status,
        refundable: e.refundable,
        refundDeadlineHours: e.refundDeadlineHours,
        createdAt: new Date(now - days(30 - i)),
        ticketTypes: {
          create: e.types.map((t) => ({
            name: t.name,
            price: t.price,
            quantity: t.quantity,
            sold: 0,
            held: 0,
            saleStart: new Date(now - days(10)),
            saleEnd: new Date(e.start.getTime() - hours(1)),
            maxPerOrder: 6,
          })),
        },
      },
      include: { ticketTypes: { orderBy: { price: 'asc' } } },
    });
    eventIds.push(event.id);

    // Assign gate staff to the first four events.
    if (i < 4) {
      await prisma.eventStaff.createMany({
        data: [
          { eventId: event.id, userId: staff1.id },
          ...(i % 2 === 0 ? [{ eventId: event.id, userId: staff2.id }] : []),
        ],
      });
    }
  }

  // A pending organizer also has a draft event (so the admin queue has something to approve).
  const pendingDraft = await prisma.event.create({
    data: {
      organizerId: organizerPending.id,
      title: 'Nile Rooftop Sessions · جلسات سطح النيل',
      description:
        'An intimate rooftop series overlooking the Nile, four Sundays in a row. Awaiting approval before tickets go live. · سلسلة جلسات على السطح تطل على النيل، أربعة آحاد متتالية. بانتظار الموافقة قبل طرح التذاكر.',
      category: 'concert',
      location: 'Zamalek Rooftop, Cairo · سطح الزمالك، القاهرة',
      startAt: at(now + days(35), 20),
      endAt: at(now + days(35), 23),
      capacity: 120,
      status: 'PENDING_APPROVAL',
      refundable: true,
      refundDeadlineHours: 24,
      imageUrl: covers[1],
      ticketTypes: {
        create: [
          {
            name: 'Rooftop seat · مقعد السطح',
            price: 500,
            quantity: 120,
            sold: 0,
            held: 0,
            saleStart: new Date(now - days(2)),
            saleEnd: new Date(now + days(34)),
            maxPerOrder: 4,
          },
        ],
      },
    },
  });

  const events = await prisma.event.findMany({
    where: { id: { in: eventIds } },
    include: { ticketTypes: { orderBy: { price: 'asc' } } },
  });

  const byTitle = (fragment: string) => {
    const ev = events.find((e) => e.title.includes(fragment));
    if (!ev) throw new Error(`Seed event not found: ${fragment}`);
    return ev;
  };

  type BookingSpec = {
    event: string;
    type: number;
    qty: number;
    user: number;
    daysAgo: number;
    checkedIn?: number;
  };

  const specs: BookingSpec[] = [
    { event: 'Cairo Jazz', type: 0, qty: 2, user: 0, daysAgo: 9, checkedIn: 1 },
    { event: 'Cairo Jazz', type: 0, qty: 2, user: 1, daysAgo: 7, checkedIn: 1 },
    { event: 'Cairo Jazz', type: 1, qty: 1, user: 2, daysAgo: 4, checkedIn: 1 },
    { event: 'Cairo Jazz', type: 2, qty: 2, user: 3, daysAgo: 2 },
    { event: 'Cairo Jazz', type: 0, qty: 1, user: 4, daysAgo: 1 },
    { event: 'Startup Summit', type: 0, qty: 3, user: 0, daysAgo: 12 },
    { event: 'Startup Summit', type: 1, qty: 1, user: 4, daysAgo: 6 },
    { event: 'Startup Summit', type: 2, qty: 2, user: 2, daysAgo: 3 },
    { event: 'Startup Summit', type: 0, qty: 2, user: 1, daysAgo: 1 },
    { event: 'Calligraphy', type: 0, qty: 2, user: 1, daysAgo: 5 },
    { event: 'Calligraphy', type: 1, qty: 1, user: 3, daysAgo: 2 },
    { event: 'Derby', type: 0, qty: 4, user: 0, daysAgo: 8 },
    { event: 'Derby', type: 1, qty: 2, user: 2, daysAgo: 4 },
    { event: 'Derby', type: 2, qty: 6, user: 1, daysAgo: 3 },
    { event: 'Derby', type: 2, qty: 4, user: 4, daysAgo: 2 },
    { event: 'Ramadan', type: 0, qty: 2, user: 4, daysAgo: 6 },
    { event: 'Ramadan', type: 1, qty: 2, user: 1, daysAgo: 2 },
    { event: 'Desert Sound', type: 0, qty: 3, user: 2, daysAgo: 7 },
    { event: 'Desert Sound', type: 1, qty: 2, user: 0, daysAgo: 2 },
    { event: 'Dubai Design', type: 0, qty: 2, user: 3, daysAgo: 1 },
    { event: 'Alexandria Book Fair', type: 0, qty: 6, user: 0, daysAgo: 5 },
    { event: 'Alexandria Book Fair', type: 0, qty: 6, user: 1, daysAgo: 3 },
    { event: 'Alexandria Book Fair', type: 0, qty: 6, user: 2, daysAgo: 1 },
    { event: 'Alexandria Book Fair', type: 1, qty: 6, user: 3, daysAgo: 4 },
    { event: 'Alexandria Book Fair', type: 1, qty: 4, user: 4, daysAgo: 2 },
  ];

  for (const spec of specs) {
    const event = byTitle(spec.event);
    const type = event.ticketTypes[spec.type];
    const user = attendees[spec.user];
    const createdAt = new Date(now - days(spec.daysAgo) - hours(2));
    const total = type.price * spec.qty;

    const booking = await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        totalAmount: total,
        status: 'CONFIRMED',
        expiresAt: new Date(createdAt.getTime() + 10 * 60 * 1000),
        createdAt,
        items: {
          create: [{ ticketTypeId: type.id, quantity: spec.qty, unitPrice: type.price }],
        },
      },
    });

    if (total > 0) {
      await prisma.payment.create({
        data: {
          bookingId: booking.id,
          amount: total,
          method: 'CARD',
          last4: '4242',
          status: 'SUCCESS',
          transactionRef: `SEED-${booking.id.slice(-8).toUpperCase()}`,
          paidAt: new Date(createdAt.getTime() + 60 * 1000),
        },
      });
    }

    const tickets = [];
    for (let n = 0; n < spec.qty; n++) {
      const id = crypto.randomUUID();
      tickets.push(
        await prisma.ticket.create({
          data: {
            id,
            bookingId: booking.id,
            ticketTypeId: type.id,
            ticketCode: `EMS-${event.id}-${randomCode(6)}`,
            qrToken: createQrToken(id),
            status: 'VALID',
            holderName: user.name,
            issuedAt: new Date(createdAt.getTime() + 2 * 60 * 1000),
          },
        }),
      );
    }

    for (let n = 0; n < (spec.checkedIn ?? 0); n++) {
      await prisma.attendance.create({
        data: {
          ticketId: tickets[n].id,
          staffId: staff1.id,
          checkInTime: new Date(now - hours(2) - n * 7 * 60 * 1000),
          method: n % 3 === 0 ? 'MANUAL' : 'QR',
        },
      });
      await prisma.ticket.update({ where: { id: tickets[n].id }, data: { status: 'USED' } });
    }

    await prisma.ticketType.update({
      where: { id: type.id },
      data: { sold: { increment: spec.qty } },
    });
  }

  // One live hold, so the organizer dashboard shows a pending booking.
  const jazz = byTitle('Cairo Jazz');
  const jazzGeneral = jazz.ticketTypes[0];
  await prisma.booking.create({
    data: {
      userId: attendees[4].id,
      eventId: jazz.id,
      totalAmount: jazzGeneral.price * 2,
      status: 'PENDING',
      expiresAt: new Date(now + 8 * 60 * 1000),
      createdAt: new Date(now - 2 * 60 * 1000),
      items: { create: [{ ticketTypeId: jazzGeneral.id, quantity: 2, unitPrice: jazzGeneral.price }] },
    },
  });
  await prisma.ticketType.update({ where: { id: jazzGeneral.id }, data: { held: { increment: 2 } } });

  // A cancelled booking for history.
  const summit = byTitle('Startup Summit');
  const cancelled = await prisma.booking.create({
    data: {
      userId: attendees[2].id,
      eventId: summit.id,
      totalAmount: 750,
      status: 'CANCELLED',
      expiresAt: new Date(now - days(10)),
      createdAt: new Date(now - days(11)),
      items: { create: [{ ticketTypeId: summit.ticketTypes[0].id, quantity: 1, unitPrice: 750 }] },
    },
  });
  await prisma.payment.create({
    data: {
      bookingId: cancelled.id,
      amount: 750,
      method: 'CARD',
      last4: '4242',
      status: 'REFUNDED',
      transactionRef: `SEED-REFUND-${cancelled.id.slice(-6).toUpperCase()}`,
      paidAt: new Date(now - days(10)),
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: attendees[0].id,
        type: 'PAYMENT_SUCCESS',
        message: 'Payment received. Your tickets for Cairo Jazz Festival are ready.',
        link: '/tickets',
        isRead: false,
        sentAt: new Date(now - hours(3)),
      },
      {
        userId: attendees[0].id,
        type: 'EVENT_REMINDER',
        message: 'Cairo Jazz Festival starts in a few hours. Doors open at 19:00.',
        link: '/tickets',
        isRead: false,
        sentAt: new Date(now - hours(5)),
      },
      {
        userId: organizerApproved.id,
        type: 'EVENT_APPROVED',
        message: '"Cairo Jazz Festival" was approved and is now live.',
        link: '/organizer',
        isRead: true,
        sentAt: new Date(now - days(12)),
      },
      {
        userId: admin.id,
        type: 'EVENT_APPROVAL',
        message: '"Nile Rooftop Sessions" is waiting for approval.',
        link: '/admin/approvals',
        isRead: false,
        sentAt: new Date(now - days(1)),
      },
    ],
  });

  console.log(`Seeded:
  admin@ems.com / Admin@123
  organizer@ems.com / Pass@1234  (approved)
  pending@ems.com / Pass@1234    (pending approval)
  staff1@ems.com / Staff@1234
  staff2@ems.com / Staff@1234
  attendee1..5@ems.com / Pass@1234
  ${events.length + 1} events, ${specs.length + 2} bookings, pending event ${pendingDraft.id}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
