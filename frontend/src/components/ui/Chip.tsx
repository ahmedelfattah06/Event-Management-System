import type { ReactNode } from 'react';
import clsx from 'clsx';

type Tone = 'neutral' | 'ultra' | 'marigold' | 'granted' | 'used' | 'invalid';

export function Chip({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return <span className={clsx('chip', `chip-${tone}`, className)}>{children}</span>;
}

const eventTone: Record<string, Tone> = {
  DRAFT: 'neutral',
  PENDING_APPROVAL: 'marigold',
  PUBLISHED: 'granted',
  CANCELLED: 'invalid',
  COMPLETED: 'neutral',
};

const ticketTone: Record<string, Tone> = {
  VALID: 'granted',
  USED: 'used',
  CANCELLED: 'invalid',
};

const bookingTone: Record<string, Tone> = {
  PENDING: 'marigold',
  CONFIRMED: 'granted',
  CANCELLED: 'invalid',
  EXPIRED: 'neutral',
};

export function EventStatusChip({ status, label }: { status: string; label: string }) {
  return <Chip tone={eventTone[status] ?? 'neutral'}>{label}</Chip>;
}

export function TicketStatusChip({ status, label }: { status: string; label: string }) {
  return <Chip tone={ticketTone[status] ?? 'neutral'}>{label}</Chip>;
}

export function BookingStatusChip({ status, label }: { status: string; label: string }) {
  return <Chip tone={bookingTone[status] ?? 'neutral'}>{label}</Chip>;
}
