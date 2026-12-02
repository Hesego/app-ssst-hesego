'use client';

import { puedeValidarNormas, type NormaDto } from '@hesego/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Undo2 } from 'lucide-react';
import { Boton } from '@/components/ui/button';
import { Aviso } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatoFechaHora } from '@/lib/format';

/**
 * One norm of a criterion's legal framework. Norms pending legal validation show "Por validar";
 * administrators and the auditors granted the privilege can validate them (or withdraw a
 * validation made from the app). The state is global to the norm, so every audit sees it.
 * It never blocks answering or finishing an audit.
 */
export function NormaMarcoLegal({ norma }: { norma: NormaDto }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const puede = user !== null && puedeValidarNormas(user);

  const validar = useMutation({
    mutationFn: (validada: boolean) =>
      api<NormaDto>(`/catalogo/normas/${norma.id}/validacion`, {
        method: 'PATCH',
        body: { validada },
      }),
    onSuccess: () => {
      // The same norm appears in many audits and in the catalog.
      void queryClient.invalidateQueries({ queryKey: ['ejecucion'] });
      void queryClient.invalidateQueries({ queryKey: ['catalogo'] });
    },
  });

  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span>{norma.nombre}</span>
        {norma.requiereValidacionJuridica && (
          <span
            className="text-xs font-bold text-naranja-profundo"
            title={norma.notaValidacion ?? undefined}
          >
            Por validar
          </span>
        )}
        {!norma.requiereValidacionJuridica && norma.validadaAt && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-ink">
            <CheckCircle2
              aria-hidden="true"
              className="h-4 w-4 text-teal-profundo"
              strokeWidth={2}
            />
            Validada
          </span>
        )}
      </div>
      {norma.requiereValidacionJuridica && norma.notaValidacion && (
        <p className="text-xs text-ink">{norma.notaValidacion}</p>
      )}
      {!norma.requiereValidacionJuridica && norma.validadaAt && (
        <p className="text-xs text-ink">
          Validada por {norma.validadaPor?.nombre ?? 'un usuario'} el{' '}
          {formatoFechaHora(norma.validadaAt)}
        </p>
      )}
      {puede && norma.requiereValidacionJuridica && (
        <div>
          <Boton
            variante="secundario"
            icono={<CheckCircle2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            cargando={validar.isPending}
            onClick={() => validar.mutate(true)}
            aria-label={`Validar norma: ${norma.nombre}`}
          >
            Validar norma
          </Boton>
        </div>
      )}
      {puede && !norma.requiereValidacionJuridica && norma.validadaAt && (
        <div>
          <Boton
            variante="fantasma"
            icono={<Undo2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            cargando={validar.isPending}
            onClick={() => validar.mutate(false)}
            aria-label={`Quitar validación: ${norma.nombre}`}
          >
            Quitar validación
          </Boton>
        </div>
      )}
      {validar.error && <Aviso tono="error">{validar.error.message}</Aviso>}
    </li>
  );
}
