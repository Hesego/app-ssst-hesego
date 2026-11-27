import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro';

const BASE =
  'etiqueta inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTE: Record<Variante, string> = {
  // Orange is the call to action. Large/bold label on #FF6B1A uses ink for AA contrast.
  primario: 'bg-naranja text-ink hover:bg-[#ff7f3a]',
  secundario: 'border-[1.5px] border-linea bg-blanco text-teal-profundo hover:border-teal-profundo',
  fantasma: 'text-texto-secundario hover:bg-linea/60',
  peligro: 'bg-danger text-blanco hover:bg-[#a83024]',
};

export function Boton({
  variante = 'primario',
  cargando = false,
  icono,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  cargando?: boolean;
  icono?: ReactNode;
}) {
  return (
    <button
      className={cn(BASE, VARIANTE[variante], className)}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...props}
    >
      {cargando ? (
        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={2} />
      ) : (
        icono
      )}
      {children}
    </button>
  );
}

export function BotonEnlace({
  href,
  variante = 'primario',
  icono,
  className,
  children,
}: {
  href: string;
  variante?: Variante;
  icono?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={cn(BASE, VARIANTE[variante], className)}>
      {icono}
      {children}
    </Link>
  );
}
