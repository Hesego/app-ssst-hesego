'use client';

import { alertaTipoLabel, type AlertaDto, type AlertasResumenDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatoFechaHora } from '@/lib/format';

const CINCO_MINUTOS = 5 * 60_000;

/** In-app alerts (assigned, due soon, overdue, ready to verify). Static: alerts never animate. */
export function AlertasMenu() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const panelId = useId();
  const contenedor = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const query = useQuery({
    queryKey: ['alertas'],
    queryFn: () => api<AlertasResumenDto>('/alertas'),
    refetchInterval: CINCO_MINUTOS,
  });
  const invalidar = () => void queryClient.invalidateQueries({ queryKey: ['alertas'] });
  const leer = useMutation({
    mutationFn: (id: string) => api<void>(`/alertas/${id}/leida`, { method: 'POST' }),
    onSuccess: invalidar,
  });
  const leerTodas = useMutation({
    mutationFn: () => api<void>('/alertas/leidas', { method: 'POST' }),
    onSuccess: invalidar,
  });

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === 'Escape'
          : !contenedor.current?.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', cerrar);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', cerrar);
    };
  }, [abierto]);

  const noLeidas = query.data?.noLeidas ?? 0;
  const abrirAlerta = (a: AlertaDto) => {
    if (!a.leida) leer.mutate(a.id);
    setAbierto(false);
    if (a.hallazgoId) router.push(`/hallazgos/${a.hallazgoId}`);
  };

  return (
    <div ref={contenedor} className="relative">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={panelId}
        aria-label={noLeidas > 0 ? `Alertas: ${noLeidas} sin leer` : 'Alertas'}
        onClick={() => setAbierto((v) => !v)}
        className="relative flex min-h-11 min-w-11 items-center justify-center rounded-xl text-texto-secundario hover:bg-papel hover:text-ink"
      >
        <Bell aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
        {noLeidas > 0 && (
          <span
            aria-hidden="true"
            className="cifra absolute top-1 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-naranja-profundo px-1 text-xs text-blanco"
          >
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div
          id={panelId}
          className="fixed inset-x-4 top-28 z-30 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-[var(--radius-tarjeta)] border-[1.5px] border-linea bg-blanco shadow-[0_12px_32px_-12px_rgb(14_74_87/0.35)]"
        >
          <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-linea px-4 py-3">
            <p className="etiqueta text-sm text-ink">Alertas</p>
            {noLeidas > 0 && (
              <button
                type="button"
                onClick={() => leerTodas.mutate()}
                className="etiqueta flex min-h-9 items-center gap-1.5 text-xs text-teal-profundo"
              >
                <CheckCheck aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                Marcar todas como leídas
              </button>
            )}
          </div>
          {query.data && query.data.alertas.length === 0 ? (
            <p className="px-4 py-6 text-texto-secundario">
              No tienes alertas. Aquí te avisaremos cuando te asignen una acción o se acerque una
              fecha límite.
            </p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto">
              {query.data?.alertas.map((a) => (
                <li key={a.id} className="border-b-[1.5px] border-linea last:border-b-0">
                  <button
                    type="button"
                    onClick={() => abrirAlerta(a)}
                    className={cn(
                      'flex w-full gap-3 px-4 py-3 text-left hover:bg-papel',
                      !a.leida && 'bg-papel/60',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-2 h-2 w-2 shrink-0 rounded-full',
                        a.leida
                          ? 'bg-transparent'
                          : a.tipo === 'ACCION_VENCIDA'
                            ? 'bg-danger'
                            : 'bg-naranja',
                      )}
                    />
                    <span className="min-w-0">
                      <span className="etiqueta block text-xs text-metadatos">
                        {alertaTipoLabel[a.tipo]}
                        {!a.leida && <span className="sr-only"> (sin leer)</span>}
                      </span>
                      <span className="block font-bold leading-snug">{a.titulo}</span>
                      <span className="block text-sm text-texto-secundario">{a.mensaje}</span>
                      <span className="mt-1 block text-xs text-metadatos">
                        {formatoFechaHora(a.createdAt)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
