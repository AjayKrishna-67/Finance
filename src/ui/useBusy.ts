import { useCallback, useRef, useState } from 'react';

/**
 * Runs one piece of work at a time. `run` ignores a tap while the last one is
 * still being handled, so a double tap cannot save twice. Work that closes the
 * screen returns 'closed': then every later tap is ignored too.
 */
export function useBusy(): {
  busy: boolean;
  run: (work: () => Promise<'closed' | void>) => Promise<void>;
} {
  const [busy, setBusy] = useState(false);
  // State changes only after the next render, which a fast second tap can beat.
  const locked = useRef(false);

  const run = useCallback(async (work: () => Promise<'closed' | void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    let closed = false;
    try {
      closed = (await work()) === 'closed';
    } finally {
      if (!closed) {
        locked.current = false;
        setBusy(false);
      }
    }
  }, []);

  return { busy, run };
}

/** Waits until the screen has been drawn, before work that blocks it. */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)));
  });
}
