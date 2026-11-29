import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import clsx from 'clsx';

export function Logo({ to = '/', className }: { to?: string; className?: string }) {
  return (
    <Link
      to={to}
      className={clsx('inline-flex items-center gap-2 text-ink', className)}
      aria-label="EMS home"
    >
      <span className="relative inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-ink text-paper">
        <Ticket className="h-5 w-5 -rotate-6" strokeWidth={2.2} aria-hidden />
        <span className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-marigold" aria-hidden />
      </span>
      <span className="font-display text-xl font-extrabold tracking-[-0.04em]">EMS</span>
    </Link>
  );
}
