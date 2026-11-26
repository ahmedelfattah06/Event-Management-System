import cron from 'node-cron';
import { prisma } from '../lib/prisma';
import { expireOverdueBookings } from '../services/booking.service';

export function startJobs() {
  // Release holds of abandoned pending bookings every minute.
  cron.schedule('* * * * *', async () => {
    try {
      const expired = await expireOverdueBookings();
      if (expired > 0) console.log(`[cron] expired ${expired} pending booking(s)`);
    } catch (err) {
      console.error('[cron] hold expiry failed', err);
    }
  });

  // Mark finished events as COMPLETED every day just after midnight.
  cron.schedule('5 0 * * *', async () => {
    try {
      const result = await prisma.event.updateMany({
        where: { status: 'PUBLISHED', endAt: { lt: new Date() } },
        data: { status: 'COMPLETED' },
      });
      if (result.count) console.log(`[cron] completed ${result.count} event(s)`);
    } catch (err) {
      console.error('[cron] event completion failed', err);
    }
  });

  console.log('[cron] hold expiry and event completion jobs scheduled');
}
