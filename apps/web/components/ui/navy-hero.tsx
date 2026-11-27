import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Navy gradient header used as the "hero" of the main panel. */
export function CabeceraNavy({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-tarjeta)] px-6 py-8 text-navy-texto sm:px-10 sm:py-10',
        className,
      )}
      style={{ background: 'linear-gradient(135deg, var(--color-navy), var(--color-navy-oscuro))' }}
    >
      {children}
    </section>
  );
}
