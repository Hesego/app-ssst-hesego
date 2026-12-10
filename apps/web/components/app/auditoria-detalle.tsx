'use client';

import {
  puedeDiligenciarEjecucion,
  type CriterioEjecucionDto,
  type EjecucionDetalleDto,
  type RespuestaValor,
} from '@hesego/shared';
import { CheckCircle2, FilePlus2, History, Scale, TriangleAlert, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { BarraProgreso, CifraApoyo, CifraHeroe, NumeroSeccion } from '@/components/ui/figures';
import { AreaTexto, Aviso, Campo } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatoFecha, formatoPorcentaje } from '@/lib/format';
import { textoUbicacion } from '@/lib/ubicacion';
import {
  AgregarCriterio,
  EliminarEjecucion,
  Finalizar,
  FormularioNoAplica,
  useEjecucionMutation,
  useExclusion,
} from './ejecucion-comun';
import { Evidencias } from './evidencias';
import { NormaMarcoLegal } from './marco-legal';
import { RespuestaBotones } from './respuesta-botones';
import { SelectorResponsable } from './selector-responsable';

/** Legal audit, desktop layout: blocks with progress on the left, requirements with their expected evidence on the right. */
export function AuditoriaDetalle({ ejecucion }: { ejecucion: EjecucionDetalleDto }) {
  const { tieneRol, user } = useAuth();
  const [bloqueId, setBloqueId] = useState(ejecucion.bloques[0]?.id);
  const seccionRef = useRef<HTMLElement>(null);
  const elegirBloque = (id: string) => {
    setBloqueId(id);
    // Phones and tablets: the blocks sit above the content, so take the person to it.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      seccionRef.current?.scrollIntoView({ block: 'start' });
    }
  };
  const bloque = ejecucion.bloques.find((b) => b.id === bloqueId) ?? ejecucion.bloques[0];
  const finalizada = ejecucion.estado !== 'EN_CURSO';
  // The audited person sees the audit but does not fill it in.
  const puedeDiligenciar = Boolean(
    user && puedeDiligenciarEjecucion(user, { responsableId: ejecucion.responsable.id }),
  );
  /** Open and editable by this user. */
  const enCurso = !finalizada && puedeDiligenciar;
  const puedeAjustar = enCurso && tieneRol('ADMIN', 'AUDITOR');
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
            {textoUbicacion(ejecucion.sede, ejecucion.area)} · {formatoFecha(ejecucion.fecha)} ·{' '}
            Auditor: {ejecucion.responsable.nombre}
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
        <CifraApoyo valor={ejecucion.progreso.noCerrados} etiqueta="Hallazgos cerrados" />
      </div>

      {!finalizada && !puedeDiligenciar && (
        <Aviso titulo="Vista de consulta">
          {ejecucion.responsable.nombre} diligencia esta auditoría. Aquí ves cómo avanza; tus
          acciones y evidencias están en la{' '}
          <Link href="/hallazgos" className="font-bold text-teal-profundo underline">
            tabla de hallazgos
          </Link>
          .
        </Aviso>
      )}

      {finalizada && (
        <Aviso tono="exito" titulo="Auditoría finalizada">
          Los hallazgos siguen su ciclo en la{' '}
          <Link href="/hallazgos" className="font-bold text-teal-profundo underline">
            tabla de hallazgos
          </Link>
          .
        </Aviso>
      )}

      <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
        <nav
          aria-label="Bloques de la auditoría"
          className="-mx-4 min-w-0 overflow-x-auto px-4 pb-1 lg:sticky lg:top-6 lg:mx-0 lg:self-start lg:overflow-visible lg:px-0 lg:pb-0"
        >
          <ol className="flex gap-2 lg:flex-col">
            {ejecucion.bloques.map((b) => {
              const activo = b.id === bloque?.id;
              const completo = b.progreso.total > 0 && b.progreso.respondidos === b.progreso.total;
              return (
                <li key={b.id} className="w-64 shrink-0 lg:w-auto">
                  <button
                    type="button"
                    onClick={() => elegirBloque(b.id)}
                    aria-current={activo ? 'step' : undefined}
                    className={cn(
                      'flex h-full w-full items-start gap-3 rounded-xl border-[1.5px] p-3 text-left',
                      activo
                        ? 'border-teal-profundo bg-blanco'
                        : 'border-linea bg-blanco/60 hover:bg-blanco lg:border-transparent lg:bg-transparent',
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
          <section
            ref={seccionRef}
            aria-labelledby="bloque-actual"
            className="flex min-w-0 scroll-mt-4 flex-col gap-5"
          >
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
                ejecucion={ejecucion}
                criterio={c}
                enCurso={enCurso}
                puedeAjustar={puedeAjustar}
              />
            ))}
            {puedeAjustar && <AgregarCriterio ejecucion={ejecucion} bloque={bloque} />}
          </section>
        )}
      </div>

      {enCurso && <Finalizar ejecucion={ejecucion} />}

      {tieneRol('ADMIN') && <EliminarEjecucion ejecucion={ejecucion} />}
    </div>
  );
}

function CriterioAuditoria({
  ejecucion,
  criterio,
  enCurso,
  puedeAjustar,
}: {
  ejecucion: EjecucionDetalleDto;
  criterio: CriterioEjecucionDto;
  enCurso: boolean;
  puedeAjustar: boolean;
}) {
  const r = criterio.respuesta;
  const [observaciones, setObservaciones] = useState(r?.observaciones ?? '');
  const [responsableId, setResponsableId] = useState(r?.responsable?.id ?? '');
  const ejecucionId = ejecucion.id;

  const responder = useEjecucionMutation(ejecucionId, (valor: RespuestaValor) =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucionId}/respuestas/${criterio.id}`, {
      method: 'PUT',
      body: {
        valor,
        observaciones: observaciones || null,
        responsableId: responsableId || null,
        textoAbierto: null,
      },
    }),
  );
  const { excluir, incluir, quitar } = useExclusion(ejecucionId, criterio.id);

  const cambiosSinGuardar =
    r !== null &&
    (observaciones !== (r.observaciones ?? '') || responsableId !== (r.responsable?.id ?? ''));
  const error = responder.error ?? excluir.error ?? incluir.error ?? quitar.error;

  if (criterio.exclusion) {
    return (
      <Tarjeta acento="ninguno" className="border-dashed p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64">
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
            <div className="md:col-span-2">
              <SelectorResponsable
                value={responsableId}
                onChange={setResponsableId}
                editable={enCurso}
                guardado={r?.responsable ?? null}
                ubicacion={{ sedeId: ejecucion.sede.id, areaId: ejecucion.area?.id ?? '' }}
              />
            </div>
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
                Guardar cambios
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
              ) : (
                <FormularioNoAplica
                  tipo="AUDITORIA_LEGAL"
                  cargando={excluir.isPending}
                  onConfirmar={(motivo) => excluir.mutate(motivo)}
                />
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
              <ul className="mt-2 flex flex-col gap-3 text-sm">
                {criterio.normas.map((n) => (
                  <NormaMarcoLegal key={n.id} norma={n} />
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </Tarjeta>
  );
}
