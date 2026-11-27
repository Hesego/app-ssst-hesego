import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Acento = 'teal' | 'naranja' | 'verde' | 'navy' | 'danger' | 'ninguno';

const ACENTO: Record<Acento, string> = {
  teal: 'bg-teal-vivo',
  naranja: 'bg-naranja',
  verde: 'bg-verde',
  navy: 'bg-navy',
  danger: 'bg-danger',
  ninguno: '',
};

/** Card: white, 1.5 px border, 16 px radius, navy-tinted shadow and a 5 px accent bar on top. */
export function Tarjeta({
  acento = 'teal',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { acento?: Acento; children: ReactNode }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-tarjeta)] border-[1.5px] border-linea bg-blanco shadow-[var(--shadow-tarjeta)]',
        className,
      )}
      {...props}
    >
      {acento !== 'ninguno' && (
        <span
          aria-hidden="true"
          className={cn('absolute inset-x-0 top-0 h-[5px]', ACENTO[acento])}
        />
      )}
      {children}
    </div>
  );
}
