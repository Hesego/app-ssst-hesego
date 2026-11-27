import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Tono = 'teal' | 'naranja' | 'verde' | 'ink' | 'navy-cifra' | 'navy-texto';

const TONO: Record<Tono, string> = {
  // Large figures: vivid colors are allowed as large text / fills per the manual.
  teal: 'text-teal-profundo',
  naranja: 'text-naranja',
  verde: 'text-verde',
  ink: 'text-ink',
  'navy-cifra': 'text-navy-cifra',
  'navy-texto': 'text-navy-texto',
};

/**
 * Hero figure: Saira Condensed ExtraBold number stacked over its Rajdhani label.
 * Use at most 2 or 3 per screen; everything else is secondary.
 */
export function CifraHeroe({
  valor,
  sufijo,
  etiqueta,
  tono = 'teal',
  etiquetaClassName,
  className,
}: {
  valor: ReactNode;
  sufijo?: string;
  etiqueta: string;
  tono?: Tono;
  etiquetaClassName?: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col', className)}>
      <span className={cn('cifra text-6xl sm:text-7xl', TONO[tono])}>
        {valor}
        {sufijo && <span className="ml-1 text-4xl sm:text-5xl">{sufijo}</span>}
      </span>
      <span className={cn('etiqueta mt-2 text-sm', etiquetaClassName ?? 'text-texto-secundario')}>
        {etiqueta}
      </span>
    </div>
  );
}

/** Secondary figure (supporting data next to hero figures). */
export function CifraApoyo({
  valor,
  etiqueta,
  className,
}: {
  valor: ReactNode;
  etiqueta: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col', className)}>
      <span className="cifra text-3xl text-ink">{valor}</span>
      <span className="etiqueta mt-1 text-xs text-metadatos">{etiqueta}</span>
    </div>
  );
}

/** Progress bar with the teal → orange gradient. */
export function BarraProgreso({
  valor,
  etiqueta,
  className,
}: {
  /** 0 to 100 */
  valor: number;
  etiqueta: string;
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, valor));
  return (
    <div
      role="progressbar"
      aria-label={etiqueta}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn('h-2.5 w-full overflow-hidden rounded-full bg-linea', className)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{
          width: `${pct}%`,
          background: 'linear-gradient(90deg, var(--color-teal-vivo), var(--color-naranja))',
        }}
      />
    </div>
  );
}

/** Numbered square: only when the content really is a sequence (e.g. checklist blocks). */
export function NumeroSeccion({ numero, activo = false }: { numero: number; activo?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'cifra inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg',
        activo
          ? 'bg-teal-profundo text-blanco'
          : 'border-[1.5px] border-linea bg-blanco text-teal-profundo',
      )}
    >
      {String(numero).padStart(2, '0')}
    </span>
  );
}
