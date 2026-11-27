import Image from 'next/image';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Square logo from the master files (never redrawn, recolored or distorted).
 * Color version on light backgrounds, white version on navy. Minimum height 80 px, with a
 * clear space of one leaf (1/4 of the height) around it.
 */
export function Logo({
  variante = 'color',
  alto = 80,
  className,
}: {
  variante?: 'color' | 'blanco';
  alto?: number;
  className?: string;
}) {
  const height = Math.max(alto, 80);
  // Master PNG is 2048 x 2155.
  const width = Math.round((height * 2048) / 2155);
  return (
    <span className={cn('inline-block shrink-0', className)} style={{ padding: height / 4 }}>
      <Image
        src={
          variante === 'color' ? '/brand/logo-hesego-color.png' : '/brand/logo-hesego-blanco.png'
        }
        alt="Hesego Ingeniería S.A.S."
        width={width}
        height={height}
        priority
        style={{ width, height }}
      />
    </span>
  );
}

/** Color rule: 6-8 px rounded bar, orange → vivid teal gradient, under each page title. */
export function ReglaColor({ ancho = 160, className }: { ancho?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block h-[7px] rounded-full', className)}
      style={{
        width: Math.min(Math.max(ancho, 110), 220),
        background: 'linear-gradient(90deg, var(--color-naranja), var(--color-teal-vivo))',
      }}
    />
  );
}

/** Page title: optional Rajdhani kicker, Anton headline and the color rule. */
export function TituloPagina({
  kicker,
  titulo,
  children,
  acciones,
}: {
  kicker?: string;
  titulo: string;
  children?: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {kicker && <p className="etiqueta mb-2 text-sm text-naranja-profundo">{kicker}</p>}
        <h1 className="titular text-4xl text-ink sm:text-5xl">{titulo}</h1>
        <ReglaColor className="mt-4" />
        {children && <div className="mt-4 max-w-3xl text-texto-secundario">{children}</div>}
      </div>
      {acciones && <div className="flex flex-wrap gap-3">{acciones}</div>}
    </header>
  );
}

/** Leaf watermark at 5% opacity, only on empty and sign-in screens. */
export function MarcaDeAgua({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute select-none', className)}
      style={{ opacity: 0.05 }}
    >
      <Image src="/brand/logo-hesego-color.png" alt="" width={480} height={505} />
    </div>
  );
}
