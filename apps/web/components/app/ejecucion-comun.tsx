'use client';

import type { BloqueEjecucionDto, EjecucionDetalleDto, TipoFormato } from '@hesego/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { AreaTexto, Aviso, Campo, Entrada } from '@/components/ui/form';
import { api } from '@/lib/api';

/** Wording that changes between a legal audit and a field inspection. */
export const SUSTANTIVO: Record<TipoFormato, { singular: string; criterios: string }> = {
  AUDITORIA_LEGAL: { singular: 'auditoría', criterios: 'requisitos' },
  INSPECCION: { singular: 'inspección', criterios: 'ítems' },
};

/** Shared mutation helper: every execution endpoint returns the updated detail. */
export function useEjecucionMutation<TVars>(
  id: string,
  request: (vars: TVars) => Promise<EjecucionDetalleDto>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (detalle) => {
      queryClient.setQueryData(['ejecucion', id], detalle);
      void queryClient.invalidateQueries({ queryKey: ['ejecuciones'] });
    },
  });
}

/** Excludes an official criterion from one execution, with a mandatory reason. */
export function useExclusion(ejecucionId: string, itemId: string) {
  const excluir = useEjecucionMutation(ejecucionId, (motivo: string) =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/exclusiones`, {
      method: 'POST',
      body: { itemId, motivo },
    }),
  );
  const incluir = useEjecucionMutation(ejecucionId, (exclusionId: string) =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/exclusiones/${exclusionId}`, {
      method: 'DELETE',
    }),
  );
  const quitar = useEjecucionMutation(ejecucionId, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/criterios/${itemId}`, {
      method: 'DELETE',
    }),
  );
  return { excluir, incluir, quitar };
}

/** "No aplica" form: asks why the criterion does not apply before excluding it. */
export function FormularioNoAplica({
  tipo,
  cargando,
  onConfirmar,
}: {
  tipo: TipoFormato;
  cargando: boolean;
  onConfirmar: (motivo: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const { singular } = SUSTANTIVO[tipo];

  if (!abierto) {
    return (
      <Boton variante="fantasma" onClick={() => setAbierto(true)}>
        No aplica en esta {singular}
      </Boton>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onConfirmar(motivo);
      }}
    >
      <Campo etiqueta={`¿Por qué no aplica en esta ${singular}?`}>
        {(props) => (
          <Entrada
            {...props}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            required
            minLength={5}
          />
        )}
      </Campo>
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" variante="secundario" cargando={cargando}>
          Marcar como no aplica
        </Boton>
        <Boton type="button" variante="fantasma" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

export function AgregarCriterio({
  ejecucion,
  bloque,
}: {
  ejecucion: EjecucionDetalleDto;
  bloque: BloqueEjecucionDto;
}) {
  const { singular } = SUSTANTIVO[ejecucion.tipo];
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [evidencias, setEvidencias] = useState('');
  const [normas, setNormas] = useState('');
  const agregar = useEjecucionMutation(ejecucion.id, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucion.id}/criterios`, {
      method: 'POST',
      body: {
        bloqueId: bloque.id,
        texto,
        evidenciasEsperadas: evidencias || null,
        normas: normas
          .split(/[;\n]/)
          .map((n) => n.trim())
          .filter(Boolean),
      },
    }),
  );

  if (!abierto) {
    return (
      <div>
        <Boton
          variante="secundario"
          icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
          onClick={() => setAbierto(true)}
        >
          Agregar criterio a esta {singular}
        </Boton>
      </div>
    );
  }
  return (
    <Tarjeta acento="navy" className="p-5 pt-6">
      <p className="titular text-xl">Criterio solo para esta {singular}</p>
      <p className="mt-1 text-sm text-metadatos">
        No cambia la lista oficial. Para cambiarla, crea un borrador en “Listas de chequeo”.
      </p>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          agregar.mutate(undefined, {
            onSuccess: () => {
              setAbierto(false);
              setTexto('');
              setEvidencias('');
              setNormas('');
            },
          });
        }}
      >
        <Campo etiqueta="Criterio a verificar">
          {(p) => (
            <AreaTexto
              {...p}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              required
              minLength={5}
            />
          )}
        </Campo>
        <Campo etiqueta="Evidencias esperadas (opcional)">
          {(p) => (
            <AreaTexto {...p} value={evidencias} onChange={(e) => setEvidencias(e.target.value)} />
          )}
        </Campo>
        <Campo
          etiqueta="Normas (opcional)"
          ayuda='Separa cada norma con punto y coma, por ejemplo "Decreto 1072 de 2015; Ley 1562 de 2012". Quedan marcadas para validación jurídica.'
        >
          {(p) => <Entrada {...p} value={normas} onChange={(e) => setNormas(e.target.value)} />}
        </Campo>
        {agregar.error && <Aviso tono="error">{agregar.error.message}</Aviso>}
        <div className="flex flex-wrap gap-3">
          <Boton type="submit" cargando={agregar.isPending}>
            Agregar criterio
          </Boton>
          <Boton type="button" variante="fantasma" onClick={() => setAbierto(false)}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

export function Finalizar({ ejecucion }: { ejecucion: EjecucionDetalleDto }) {
  const { singular, criterios } = SUSTANTIVO[ejecucion.tipo];
  const pendientes = ejecucion.progreso.total - ejecucion.progreso.respondidos;
  const finalizar = useEjecucionMutation(ejecucion.id, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucion.id}/finalizar`, {
      method: 'POST',
      body: {},
    }),
  );
  return (
    <Tarjeta acento="verde" className="flex flex-wrap items-center justify-between gap-4 p-5 pt-6">
      <div className="min-w-0 flex-1 basis-64">
        <p className="titular text-xl">Finalizar {singular}</p>
        <p className="mt-1 text-texto-secundario">
          {pendientes > 0
            ? pendientes === 1
              ? `Responde el criterio pendiente para poder finalizarla.`
              : `Responde los ${pendientes} ${criterios} pendientes para poder finalizarla.`
            : `Todos los ${criterios} están respondidos. Al finalizar ya no se podrán cambiar las respuestas.`}
        </p>
        {finalizar.error && (
          <div className="mt-3">
            <Aviso tono="error">{finalizar.error.message}</Aviso>
          </div>
        )}
      </div>
      <Boton
        disabled={pendientes > 0}
        cargando={finalizar.isPending}
        onClick={() => finalizar.mutate(undefined)}
      >
        Finalizar {singular}
      </Boton>
    </Tarjeta>
  );
}

/**
 * Administrator only: deletes the audit or inspection (soft delete) with its findings and actions.
 * Asks for the reason, which stays in the history.
 */
export function EliminarEjecucion({ ejecucion }: { ejecucion: EjecucionDetalleDto }) {
  const { singular } = SUSTANTIVO[ejecucion.tipo];
  const router = useRouter();
  const queryClient = useQueryClient();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const eliminar = useMutation({
    mutationFn: () =>
      api<void>(`/ejecuciones/${ejecucion.id}`, { method: 'DELETE', body: { motivo } }),
    onSuccess: () => {
      router.push(ejecucion.tipo === 'AUDITORIA_LEGAL' ? '/auditorias' : '/inspecciones');
      // Lists, findings, panel and alerts change; the deleted detail must not be fetched again.
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'ejecucion' });
      queryClient.removeQueries({ queryKey: ['ejecucion', ejecucion.id] });
    },
  });
  const hallazgos =
    ejecucion.hallazgos === 1 ? 'su hallazgo' : `sus ${ejecucion.hallazgos} hallazgos`;

  return (
    <Tarjeta acento="ninguno" className="p-5 pt-6">
      <p className="titular text-xl">Eliminar {singular}</p>
      <p className="mt-1 text-texto-secundario">
        Solo el administrador puede hacerlo.{' '}
        {ejecucion.hallazgos > 0
          ? `También se eliminan ${hallazgos} y sus acciones.`
          : 'No tiene hallazgos.'}{' '}
        Nada se borra físicamente: queda en el historial con el motivo.
      </p>
      {!abierto ? (
        <div className="mt-4">
          <Boton
            variante="peligro"
            icono={<Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => setAbierto(true)}
          >
            Eliminar {singular}
          </Boton>
        </div>
      ) : (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            eliminar.mutate();
          }}
        >
          <Campo etiqueta={`¿Por qué eliminas esta ${singular}?`}>
            {(props) => (
              <Entrada
                {...props}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                required
                minLength={5}
                maxLength={500}
              />
            )}
          </Campo>
          {eliminar.error && <Aviso tono="error">{eliminar.error.message}</Aviso>}
          <div className="flex flex-wrap gap-3">
            <Boton type="submit" variante="peligro" cargando={eliminar.isPending}>
              Eliminar {singular}
            </Boton>
            <Boton
              type="button"
              variante="fantasma"
              onClick={() => {
                setAbierto(false);
                setMotivo('');
              }}
            >
              Cancelar
            </Boton>
          </div>
        </form>
      )}
    </Tarjeta>
  );
}
