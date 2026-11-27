'use client';

import type {
  BloqueEjecucionDto,
  CriterioEjecucionDto,
  EjecucionDetalleDto,
  RespuestaValor,
} from '@hesego/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FilePlus2, History, Plus, Scale, TriangleAlert, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { BarraProgreso, CifraApoyo, CifraHeroe, NumeroSeccion } from '@/components/ui/figures';
import { AreaTexto, Aviso, Campo, Entrada } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatoFecha, formatoPorcentaje } from '@/lib/format';
import { Evidencias } from './evidencias';
import { RespuestaBotones } from './respuesta-botones';

/** Shared mutation helper: every execution endpoint returns the updated detail. */
function useEjecucionMutation<TVars>(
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

/** Legal audit, desktop layout: blocks with progress on the left, requirements with their expected evidence on the right. */
export function AuditoriaDetalle({ ejecucion }: { ejecucion: EjecucionDetalleDto }) {
  const { tieneRol } = useAuth();
  const [bloqueId, setBloqueId] = useState(ejecucion.bloques[0]?.id);
  const bloque = ejecucion.bloques.find((b) => b.id === bloqueId) ?? ejecucion.bloques[0];
  const enCurso = ejecucion.estado === 'EN_CURSO';
  const puedeAjustar = enCurso && tieneRol('ADMIN', 'PROFESIONAL_SST');
  const pendientes = ejecucion.progreso.total - ejecucion.progreso.respondidos;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="etiqueta text-sm text-naranja-profundo">
            {ejecucion.codigo} · {ejecucion.formato.codigo} versión {ejecucion.version.version}
          </p>
          <h1 className="titular mt-2 text-4xl sm:text-5xl">Auditoría legal</h1>
          <ReglaColor className="mt-4" />
          <p className="mt-4 text-texto-secundario">
            {ejecucion.area?.nombre ?? 'Toda la empresa'} · {formatoFecha(ejecucion.fecha)} ·{' '}
            {ejecucion.responsable.nombre}
          </p>
        </div>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <CifraHeroe
            valor={formatoPorcentaje(ejecucion.progreso.cumplimiento)}
            sufijo={ejecucion.progreso.cumplimiento !== null ? '%' : undefined}
            etiqueta="Cumplimiento"
            tono="teal"
          />
          <CifraHeroe valor={pendientes} etiqueta="Requisitos por responder" tono="naranja" />
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-10 gap-y-3">
        <div className="min-w-64 flex-1">
          <BarraProgreso
            valor={
              ejecucion.progreso.total
                ? (ejecucion.progreso.respondidos / ejecucion.progreso.total) * 100
                : 0
            }
            etiqueta="Avance de la auditoría"
          />
        </div>
        <CifraApoyo valor={ejecucion.progreso.si} etiqueta="SI" />
        <CifraApoyo valor={ejecucion.progreso.no} etiqueta="NO" />
        <CifraApoyo valor={ejecucion.progreso.na} etiqueta="N/A" />
        <CifraApoyo valor={ejecucion.hallazgos} etiqueta="Hallazgos" />
      </div>

      {!enCurso && (
        <Aviso tono="exito" titulo="Auditoría finalizada">
          Los hallazgos siguen su ciclo en la{' '}
          <Link href="/hallazgos" className="font-bold text-teal-profundo underline">
            tabla de hallazgos
          </Link>
          .
        </Aviso>
      )}

      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        <nav aria-label="Bloques de la auditoría" className="lg:sticky lg:top-6 lg:self-start">
          <ol className="flex flex-col gap-2">
            {ejecucion.bloques.map((b) => {
              const activo = b.id === bloque?.id;
              const completo = b.progreso.total > 0 && b.progreso.respondidos === b.progreso.total;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => setBloqueId(b.id)}
                    aria-current={activo ? 'step' : undefined}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-xl border-[1.5px] p-3 text-left',
                      activo
                        ? 'border-teal-profundo bg-blanco'
                        : 'border-transparent hover:bg-blanco',
                    )}
                  >
                    <NumeroSeccion numero={b.orden} activo={activo} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug">{b.titulo}</span>
                      <span className="mt-1 flex items-center gap-1.5 text-sm text-metadatos">
                        {completo && (
                          <CheckCircle2
                            aria-hidden="true"
                            className="h-4 w-4 text-teal-profundo"
                            strokeWidth={2}
                          />
                        )}
                        {b.progreso.respondidos} de {b.progreso.total}
                      </span>
                      <BarraProgreso
                        className="mt-2 h-1.5"
                        valor={
                          b.progreso.total ? (b.progreso.respondidos / b.progreso.total) * 100 : 0
                        }
                        etiqueta={`Avance del bloque ${b.orden}`}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {bloque && (
          <section aria-labelledby="bloque-actual" className="flex min-w-0 flex-col gap-5">
            <div className="flex items-center gap-3">
              <NumeroSeccion numero={bloque.orden} activo />
              <h2 id="bloque-actual" className="titular text-2xl">
                {bloque.titulo}
              </h2>
            </div>
            {bloque.criterios.map((c) => (
              // Remounts when the saved answer changes, so the inputs show the stored values.
              <CriterioAuditoria
                key={`${c.id}-${c.respuesta?.updatedAt ?? 'nueva'}`}
                ejecucionId={ejecucion.id}
                criterio={c}
                enCurso={enCurso}
                puedeAjustar={puedeAjustar}
              />
            ))}
            {puedeAjustar && <AgregarCriterio ejecucionId={ejecucion.id} bloque={bloque} />}
          </section>
        )}
      </div>

      {enCurso && <Finalizar ejecucion={ejecucion} />}
    </div>
  );
}

function CriterioAuditoria({
  ejecucionId,
  criterio,
  enCurso,
  puedeAjustar,
}: {
  ejecucionId: string;
  criterio: CriterioEjecucionDto;
  enCurso: boolean;
  puedeAjustar: boolean;
}) {
  const r = criterio.respuesta;
  const [observaciones, setObservaciones] = useState(r?.observaciones ?? '');
  const [responsable, setResponsable] = useState(r?.responsableTexto ?? '');
  const [excluyendo, setExcluyendo] = useState(false);
  const [motivo, setMotivo] = useState('');

  const responder = useEjecucionMutation(ejecucionId, (valor: RespuestaValor) =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/respuestas/${criterio.id}`, {
      method: 'PUT',
      body: {
        valor,
        observaciones: observaciones || null,
        responsableTexto: responsable || null,
        textoAbierto: null,
      },
    }),
  );
  const excluir = useEjecucionMutation(ejecucionId, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/exclusiones`, {
      method: 'POST',
      body: { itemId: criterio.id, motivo },
    }),
  );
  const incluir = useEjecucionMutation(ejecucionId, (exclusionId: string) =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/exclusiones/${exclusionId}`, {
      method: 'DELETE',
    }),
  );
  const quitar = useEjecucionMutation(ejecucionId, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/criterios/${criterio.id}`, {
      method: 'DELETE',
    }),
  );

  const cambiosSinGuardar =
    r !== null &&
    (observaciones !== (r.observaciones ?? '') || responsable !== (r.responsableTexto ?? ''));
  const error = responder.error ?? excluir.error ?? incluir.error ?? quitar.error;

  if (criterio.exclusion) {
    return (
      <Tarjeta acento="ninguno" className="border-dashed p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Chip>No aplica en esta auditoría</Chip>
            <p className="mt-3 text-texto-secundario line-through decoration-linea">
              {criterio.texto}
            </p>
            <p className="mt-2 text-sm text-metadatos">
              Motivo: {criterio.exclusion.motivo} · {criterio.exclusion.user.nombre}
            </p>
          </div>
          {puedeAjustar && (
            <Boton
              variante="secundario"
              cargando={incluir.isPending}
              icono={<Undo2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              onClick={() => incluir.mutate(criterio.exclusion!.id)}
            >
              Volver a incluir
            </Boton>
          )}
        </div>
        {error && (
          <div className="mt-3">
            <Aviso tono="error">{error.message}</Aviso>
          </div>
        )}
      </Tarjeta>
    );
  }

  return (
    <Tarjeta acento={r?.valor === 'NO' ? 'danger' : r ? 'teal' : 'naranja'} className="p-5 pt-6">
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Chip>{criterio.clave}</Chip>
            {criterio.adicional && <Chip variante="navy">Solo en esta auditoría</Chip>}
            {criterio.evidenciasPrevias > 0 && (
              <Chip icono={<History aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />}>
                {criterio.evidenciasPrevias} evidencias de auditorías anteriores
              </Chip>
            )}
          </div>
          <p className="text-lg font-bold leading-snug">{criterio.texto}</p>

          <RespuestaBotones
            valor={r?.valor ?? null}
            disabled={!enCurso || responder.isPending}
            onElegir={(valor) => responder.mutate(valor)}
            etiqueta={`Respuesta para ${criterio.clave}`}
          />

          {r?.hallazgo && (
            <Link
              href={`/hallazgos/${r.hallazgo.id}`}
              className="flex items-center gap-2 text-sm font-bold text-danger"
            >
              <TriangleAlert aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              Se creó el hallazgo {r.hallazgo.codigo}. Asígnale una acción desde la tabla de
              hallazgos.
            </Link>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Campo etiqueta="Responsable">
              {(props) => (
                <Entrada
                  {...props}
                  value={responsable}
                  disabled={!enCurso}
                  onChange={(e) => setResponsable(e.target.value)}
                  placeholder="Quién responde por el requisito"
                />
              )}
            </Campo>
            <Campo etiqueta="Observaciones" className="md:col-span-2">
              {(props) => (
                <AreaTexto
                  {...props}
                  value={observaciones}
                  disabled={!enCurso}
                  onChange={(e) => setObservaciones(e.target.value)}
                />
              )}
            </Campo>
          </div>
          {cambiosSinGuardar && enCurso && (
            <div>
              <Boton
                variante="secundario"
                cargando={responder.isPending}
                onClick={() => responder.mutate(r.valor)}
              >
                Guardar observaciones
              </Boton>
            </div>
          )}

          {r ? (
            <div>
              <p className="etiqueta mb-2 text-xs text-texto-secundario">Evidencias adjuntas</p>
              <Evidencias destino={{ respuestaId: r.id }} editable={enCurso} />
            </div>
          ) : (
            <p className="text-sm text-metadatos">
              Responde el requisito para poder adjuntar evidencias.
            </p>
          )}

          {puedeAjustar && !r && (
            <div className="border-t-[1.5px] border-linea pt-4">
              {criterio.adicional ? (
                <Boton
                  variante="fantasma"
                  cargando={quitar.isPending}
                  onClick={() => quitar.mutate(undefined)}
                >
                  Quitar criterio de esta auditoría
                </Boton>
              ) : excluyendo ? (
                <form
                  className="flex flex-col gap-3"
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    excluir.mutate(undefined);
                  }}
                >
                  <Campo etiqueta="¿Por qué no aplica en esta auditoría?">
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
                  <div className="flex gap-3">
                    <Boton type="submit" variante="secundario" cargando={excluir.isPending}>
                      Marcar como no aplica
                    </Boton>
                    <Boton type="button" variante="fantasma" onClick={() => setExcluyendo(false)}>
                      Cancelar
                    </Boton>
                  </div>
                </form>
              ) : (
                <Boton variante="fantasma" onClick={() => setExcluyendo(true)}>
                  No aplica en esta auditoría
                </Boton>
              )}
            </div>
          )}
          {error && <Aviso tono="error">{error.message}</Aviso>}
        </div>

        <aside className="flex flex-col gap-4 rounded-xl bg-papel p-4">
          <div>
            <p className="etiqueta flex items-center gap-1.5 text-xs text-texto-secundario">
              <FilePlus2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              Evidencias esperadas
            </p>
            <p className="mt-2 whitespace-pre-line text-sm text-ink">
              {criterio.evidenciasEsperadas ?? 'Sin evidencias definidas.'}
            </p>
          </div>
          {criterio.normas.length > 0 && (
            <div>
              <p className="etiqueta flex items-center gap-1.5 text-xs text-texto-secundario">
                <Scale aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                Marco legal
              </p>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {criterio.normas.map((n) => (
                  <li key={n.id} className="flex flex-wrap items-center gap-2">
                    <span>{n.nombre}</span>
                    {n.requiereValidacionJuridica && (
                      <span
                        className="text-xs font-bold text-naranja-profundo"
                        title={n.notaValidacion ?? undefined}
                      >
                        Por validar
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </Tarjeta>
  );
}

function AgregarCriterio({
  ejecucionId,
  bloque,
}: {
  ejecucionId: string;
  bloque: BloqueEjecucionDto;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [evidencias, setEvidencias] = useState('');
  const [normas, setNormas] = useState('');
  const agregar = useEjecucionMutation(ejecucionId, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/criterios`, {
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
          Agregar criterio a esta auditoría
        </Boton>
      </div>
    );
  }
  return (
    <Tarjeta acento="navy" className="p-5 pt-6">
      <p className="titular text-xl">Criterio solo para esta auditoría</p>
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
        <div className="flex gap-3">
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

function Finalizar({ ejecucion }: { ejecucion: EjecucionDetalleDto }) {
  const pendientes = ejecucion.progreso.total - ejecucion.progreso.respondidos;
  const finalizar = useEjecucionMutation(ejecucion.id, () =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucion.id}/finalizar`, {
      method: 'POST',
      body: {},
    }),
  );
  return (
    <Tarjeta acento="verde" className="flex flex-wrap items-center justify-between gap-4 p-5 pt-6">
      <div>
        <p className="titular text-xl">Finalizar auditoría</p>
        <p className="mt-1 text-texto-secundario">
          {pendientes > 0
            ? `Responde los ${pendientes} requisitos pendientes para poder finalizarla.`
            : 'Todos los requisitos están respondidos. Al finalizar ya no se podrán cambiar las respuestas.'}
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
        Finalizar auditoría
      </Boton>
    </Tarjeta>
  );
}
