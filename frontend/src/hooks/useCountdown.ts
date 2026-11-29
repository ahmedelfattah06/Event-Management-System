import { useEffect, useState } from 'react';

/** Returns the remaining milliseconds until `target`, updating every second. */
export function useCountdown(target: string | Date | undefined) {
  const targetMs = target ? new Date(target).getTime() : 0;
  const [remaining, setRemaining] = useState(() => Math.max(0, targetMs - Date.now()));

  useEffect(() => {
    if (!targetMs) {
      setRemaining(0);
      return;
    }
    setRemaining(Math.max(0, targetMs - Date.now()));
    const id = window.setInterval(() => {
      setRemaining(Math.max(0, targetMs - Date.now()));
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);

  return { remaining, expired: remaining <= 0 };
}
