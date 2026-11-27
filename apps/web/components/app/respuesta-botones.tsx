'use client';

import { respuestaLabel, type RespuestaValor } from '@hesego/shared';
import { Ban, Check, X } from 'lucide-react';
import { cn } from '@/lib/cn';

const OPCIONES: { valor: RespuestaValor; icono: typeof Check; activo: string }[] = [
  { valor: 'SI', icono: Check, activo: 'border-teal-profundo bg-teal-profundo text-blanco' },
  // Red is reserved for errors and "NO" answers.
  { valor: 'NO', icono: X, activo: 'border-danger bg-danger text-blanco' },
  { valor: 'NA', icono: Ban, activo: 'border-texto-secundario bg-texto-secundario text-blanco' },
];

/** SI / NO / N/A answer buttons. `grande` makes them thumb-sized for field inspections on phones. */
export function RespuestaBotones({
  valor,
  onElegir,
  disabled = false,
  grande = false,
  etiqueta,
}: {
  valor: RespuestaValor | null;
  onElegir: (valor: RespuestaValor) => void;
  disabled?: boolean;
  grande?: boolean;
  etiqueta: string;
}) {
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className={cn('grid grid-cols-3 gap-2', grande ? 'w-full' : 'w-full max-w-xs')}
    >
      {OPCIONES.map(({ valor: v, icono: Icon, activo }) => {
        const seleccionado = valor === v;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={seleccionado}
            disabled={disabled}
            onClick={() => onElegir(v)}
            className={cn(
              'etiqueta flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              grande ? 'min-h-16 text-lg' : 'min-h-11 text-sm',
              seleccionado ? activo : 'border-linea bg-blanco text-ink hover:border-teal-profundo',
            )}
          >
            <Icon aria-hidden="true" className={grande ? 'h-6 w-6' : 'h-4 w-4'} strokeWidth={2} />
            {respuestaLabel[v]}
          </button>
        );
      })}
    </div>
  );
}
