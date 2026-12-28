import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  className?: string;
}

export function Spinner({ className = 'h-4 w-4' }: SpinnerProps) {
  return (
    <Loader2
      aria-hidden="true"
      className={`animate-spin shrink-0 ${className}`}
    />
  );
}
