import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variante = 'neutro' | 'teal' | 'naranja' | 'verde' | 'danger' | 'navy';

/**
 * Chips and status pills: Rajdhani uppercase. On light they carry a `linea` border;
 * with white text they use deep fills (teal / orange deep) to keep AA contrast.
 */
const VARIANTE: Record<Variante, string> = {
  neutro: 'border-[1.5px] border-linea bg-blanco text-texto-secundario',
  teal: 'bg-teal-profundo text-blanco',
  naranja: 'bg-naranja-profundo text-blanco',
  verde: 'border-[1.5px] border-linea bg-blanco text-teal-profundo',
  danger: 'bg-danger text-blanco',
  navy: 'bg-navy text-navy-texto',
};

export function Chip({
  variante = 'neutro',
  icono,
  children,
  className,
}: {
  variante?: Variante;
  icono?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'etiqueta inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs leading-none',
        VARIANTE[variante],
        className,
      )}
    >
      {icono}
      {children}
    </span>
  );
}
