import type { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';

interface TicketShapeProps {
  children: ReactNode;
  /** horizontal = dashed line across the ticket (stub at the bottom); vertical = stub at the side */
  orientation?: 'horizontal' | 'vertical';
  /** CSS length for the perforation line position */
  perforation?: string;
  className?: string;
  style?: CSSProperties;
  notchBg?: string;
}

/**
 * The one ticket primitive. Real semicircular notches sit on the perforation line;
 * reuse this component rather than rounding every surface.
 */
export function TicketShape({
  children,
  orientation = 'horizontal',
  perforation,
  className,
  style,
  notchBg,
}: TicketShapeProps) {
  const vars = {
    '--perf': perforation ?? (orientation === 'vertical' ? '66%' : 'calc(100% - 68px)'),
    ...(notchBg ? { '--notch-bg': notchBg } : {}),
    ...style,
  } as CSSProperties;

  return (
    <div
      className={clsx(
        'ticket-shape',
        orientation === 'vertical' ? 'ticket-shape--v' : 'ticket-shape--h',
        className,
      )}
      style={vars}
    >
      <span className="ticket-notch ticket-notch-a" aria-hidden />
      <span className="ticket-notch ticket-notch-b" aria-hidden />
      {children}
    </div>
  );
}
