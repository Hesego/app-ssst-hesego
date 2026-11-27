import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { MarcaDeAgua } from './brand';

/** Empty screens invite to act, with the leaf watermark as subtle texture. */
export function PantallaVacia({
  titulo,
  children,
  accion,
}: {
  titulo: string;
  children?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-tarjeta)] border-[1.5px] border-dashed border-linea bg-blanco px-6 py-14 text-center">
      <MarcaDeAgua className="-right-16 -bottom-24" />
      <p className="titular text-2xl text-ink">{titulo}</p>
      {children && <div className="mx-auto mt-3 max-w-xl text-texto-secundario">{children}</div>}
      {accion && <div className="mt-6 flex justify-center">{accion}</div>}
    </div>
  );
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-texto-secundario">
      <Loader2
        aria-hidden="true"
        className="h-5 w-5 animate-spin text-teal-profundo"
        strokeWidth={2}
      />
      {texto}
    </div>
  );
}
