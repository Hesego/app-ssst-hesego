import { CircleAlert } from 'lucide-react';
import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

const CONTROL =
  'w-full rounded-xl border-[1.5px] border-linea bg-blanco px-4 py-2.5 text-base text-ink placeholder:text-metadatos focus:border-teal-profundo aria-[invalid=true]:border-danger';

interface CampoProps {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  children: (props: {
    id: string;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
  }) => ReactNode;
  className?: string;
}

/** Field wrapper: visible label, optional help and an error that says what to fix. */
export function Campo({ etiqueta, ayuda, error, children, className }: CampoProps) {
  const id = useId();
  const describedBy =
    [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="etiqueta text-xs text-texto-secundario">
        {etiqueta}
      </label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-sm text-metadatos">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-danger" role="alert">
          <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          {error}
        </p>
      )}
    </div>
  );
}

export function Entrada({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL, 'min-h-11', className)} {...props} />;
}

export function AreaTexto({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL, 'min-h-24 resize-y', className)} {...props} />;
}

export function Selector({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, 'min-h-11', className)} {...props}>
      {children}
    </select>
  );
}

/** Static alert (safety alerts never animate). */
export function Aviso({
  tono = 'info',
  titulo,
  children,
}: {
  tono?: 'info' | 'error' | 'exito';
  titulo?: string;
  children: ReactNode;
}) {
  const estilos = {
    info: 'border-teal-profundo/40 bg-blanco',
    error: 'border-danger bg-blanco',
    exito: 'border-verde bg-blanco',
  }[tono];
  return (
    <div
      role={tono === 'error' ? 'alert' : 'status'}
      className={cn('rounded-xl border-l-[6px] border-y border-r px-4 py-3', estilos)}
    >
      {titulo && (
        <p
          className={cn(
            'etiqueta text-xs',
            tono === 'error' ? 'text-danger' : 'text-teal-profundo',
          )}
        >
          {titulo}
        </p>
      )}
      <div className="text-ink">{children}</div>
    </div>
  );
}
