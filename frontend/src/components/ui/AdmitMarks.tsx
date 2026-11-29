import clsx from 'clsx';

interface AdmitMarksProps {
  /** People already admitted. */
  checked: number;
  /** Tickets sold (the denominator). */
  total: number;
  /** How many marks make up the strip. */
  segments?: number;
  /** Accessible description; the marks themselves are decorative. */
  label?: string;
  className?: string;
  filledClassName?: string;
  emptyClassName?: string;
}

/**
 * The gate meter used on the organizer dashboard and the scanner: a strip of small
 * "admit" marks that fills as people check in. It is deliberately not a progress ring.
 */
export function AdmitMarks({
  checked,
  total,
  segments = 32,
  label,
  className,
  filledClassName = 'bg-granted',
  emptyClassName = 'bg-mist',
}: AdmitMarksProps) {
  const ratio = total > 0 ? Math.min(1, Math.max(0, checked / total)) : 0;
  const filled = checked > 0 ? Math.max(1, Math.round(ratio * segments)) : 0;

  return (
    <div
      className={clsx('flex w-full items-stretch gap-[3px]', className)}
      role="img"
      aria-label={label}
    >
      {Array.from({ length: segments }, (_, index) => (
        <span
          key={index}
          aria-hidden
          className={clsx(
            'min-w-[2px] flex-1 rounded-[2px] transition-colors',
            index < filled ? filledClassName : emptyClassName,
          )}
        />
      ))}
    </div>
  );
}
