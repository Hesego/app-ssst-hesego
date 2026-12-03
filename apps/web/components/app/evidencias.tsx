'use client';

import type { EvidenciaDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, FileText, Paperclip, Trash2 } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';
import { Aviso } from '@/components/ui/form';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatoFechaHora } from '@/lib/format';
import { CamaraFoto, tieneCamaraNativa } from './camara-foto';

const ACCEPT =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const BOTON =
  'etiqueta inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-linea bg-blanco px-4 text-sm text-teal-profundo hover:border-teal-profundo';

type Destino = { respuestaId: string } | { accionId: string };

const ruta = (d: Destino) =>
  'respuestaId' in d
    ? `/respuestas/${d.respuestaId}/evidencias`
    : `/acciones/${d.accionId}/evidencias`;

/**
 * Evidence of an answer or an action: lists it and adds new files with "Tomar foto" (camera of
 * the phone, tablet or computer) or "Adjuntar archivo" (photos and documents already on the
 * device). Date, time and area are stored by the API.
 */
export function Evidencias({
  destino,
  editable,
  onCambio,
  className,
}: {
  destino: Destino;
  editable: boolean;
  onCambio?: () => void;
  className?: string;
}) {
  const archivoId = useId();
  const fotoId = useId();
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  const queryClient = useQueryClient();
  const key = ['evidencias', destino];
  const lista = useQuery({ queryKey: key, queryFn: () => api<EvidenciaDto[]>(ruta(destino)) });

  const subir = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('archivo', file);
      if ('respuestaId' in destino) form.append('respuestaId', destino.respuestaId);
      else form.append('accionId', destino.accionId);
      if (file.lastModified) form.append('capturadaEn', new Date(file.lastModified).toISOString());
      return api<EvidenciaDto>('/evidencias', { method: 'POST', formData: form });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      onCambio?.();
    },
  });

  const retirar = useMutation({
    mutationFn: (id: string) => api<void>(`/evidencias/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      onCambio?.();
    },
  });

  function elegir(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) subir.mutate(file);
    event.target.value = '';
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {lista.data && lista.data.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {lista.data.map((e) => (
            <li key={e.id} className="w-28">
              <a
                href={e.url}
                target="_blank"
                rel="noopener"
                className="block overflow-hidden rounded-lg border-[1.5px] border-linea bg-papel"
                title={`${e.nombreOriginal} · ${formatoFechaHora(e.tomadaAt)}`}
              >
                {e.esImagen ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL served by the API
                  <img
                    src={e.url}
                    alt={`Evidencia ${e.nombreOriginal}`}
                    className="h-20 w-full object-cover"
                  />
                ) : (
                  <span className="flex h-20 items-center justify-center text-teal-profundo">
                    <FileText aria-hidden="true" className="h-8 w-8" strokeWidth={2} />
                  </span>
                )}
              </a>
              <p className="mt-1 truncate text-xs text-metadatos">{formatoFechaHora(e.tomadaAt)}</p>
              {editable && (
                <button
                  type="button"
                  onClick={() => retirar.mutate(e.id)}
                  className="mt-0.5 flex items-center gap-1 text-xs text-texto-secundario hover:text-danger"
                  aria-label={`Retirar evidencia ${e.nombreOriginal}`}
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
                  Retirar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && (
        <div className="flex flex-wrap gap-2" aria-busy={subir.isPending || undefined}>
          {/* Phones and tablets: the input opens their camera. Computers: the webcam window. */}
          <input
            id={fotoId}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            onChange={elegir}
          />
          <label
            htmlFor={fotoId}
            onClick={(event) => {
              if (tieneCamaraNativa()) return;
              event.preventDefault();
              setCamaraAbierta(true);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.currentTarget.click();
            }}
            tabIndex={0}
            role="button"
            className={cn(BOTON, subir.isPending && 'pointer-events-none opacity-60')}
          >
            <Camera aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            Tomar foto
          </label>

          <input
            id={archivoId}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            tabIndex={-1}
            onChange={elegir}
          />
          <label
            htmlFor={archivoId}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.currentTarget.click();
            }}
            tabIndex={0}
            role="button"
            className={cn(BOTON, subir.isPending && 'pointer-events-none opacity-60')}
          >
            <Paperclip aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            Adjuntar archivo
          </label>

          {subir.isPending && (
            <p role="status" className="flex min-h-11 items-center text-sm text-texto-secundario">
              Subiendo evidencia…
            </p>
          )}
          {camaraAbierta && (
            <CamaraFoto onFoto={(f) => subir.mutate(f)} onCerrar={() => setCamaraAbierta(false)} />
          )}
        </div>
      )}
      {(subir.error || retirar.error) && (
        <Aviso tono="error">{(subir.error ?? retirar.error)?.message}</Aviso>
      )}
    </div>
  );
}
