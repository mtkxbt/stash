import { useEffect, useState } from 'react';

export function useAnimatedPresence(open: boolean, durationMs = 180) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }

    if (!mounted) return;
    setClosing(true);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setMounted(false);
      setClosing(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, durationMs);

    return () => window.clearTimeout(timer);
  }, [open, mounted, durationMs]);

  return { mounted, closing };
}
