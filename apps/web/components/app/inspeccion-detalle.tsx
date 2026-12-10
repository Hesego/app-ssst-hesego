'use client';

import {
  puedeDiligenciarEjecucion,
  type CriterioEjecucionDto,
  type EjecucionDetalleDto,
  type RespuestaValor,
} from '@hesego/shared';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  TriangleAlert,
  Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { BarraProgreso, CifraHeroe } from '@/components/ui/figures';
import { AreaTexto, Aviso, Campo } from '@/components/ui/form';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatoFecha, formatoPorcentaje } from '@/lib/format';
import {
  AgregarCriterio,
  EliminarEjecucion,
  Finalizar,
  FormularioNoAplica,
  useEjecucionMutation,
  useExclusion,
} from './ejecucion-comun';
import { Evidencias } from './evidencias';
import {
  esPendiente as pendiente,
  posicionInicial,
  siguientePendiente,
  type Posicion,
} from '@/lib/navegacion';
import { textoUbicacion } from '@/lib/ubicacion';
import { RespuestaBotones } from './respuesta-botones';

/** Field inspection, mobile first: one item at a time, thumb-sized answers, camera capture. */
export function InspeccionDetalle({ ejecucion }: { ejecucion: EjecucionDetalleDto }) {
  const { tieneRol, user } = useAuth();
  const [posicion, setPosicion] = useState<Posicion>(() => posicionInicial(ejecucion));
  const tarjetaRef = useRef<HTMLDivElement>(null);

  const bloque = ejecucion.bloques.find((b) => b.id === posicion.bloqueId) ?? ejecucion.bloques[0];
  const total = bloque?.criterios.length ?? 0;
  const indice = Math.min(posicion.indice, Math.max(total - 1, 0));
  const criterio = bloque?.criterios[indice];
  const bloqueIdx = bloque ? ejecucion.bloques.indexOf(bloque) : -1;

  const finalizada = ejecucion.estado !== 'EN_CURSO';
  // The audited person sees the inspection but does not fill it in.
  const puedeDiligenciar = Boolean(
    user && puedeDiligenciarEjecucion(user, { responsableId: ejecucion.responsable.id }),
  );
  /** Open and editable by this user. */
  const enCurso = !finalizada && puedeDiligenciar;
  const puedeAjustar = enCurso && tieneRol('ADMIN', 'AUDITOR');
  const pendientes = ejecucion.progreso.total - ejecucion.progreso.respondidos;

  const ir = (destino: Posicion) => {
    setPosicion(destino);
    tarjetaRef.current?.scrollIntoView({ block: 'start' });
  };

  const anterior = () => {
    if (!bloque) return;
    if (indice > 0) return ir({ bloqueId: bloque.id, indice: indice - 1 });
    const previo = ejecucion.bloques[bloqueIdx - 1];
    if (previo) ir({ bloqueId: previo.id, indice: Math.max(previo.criterios.length - 1, 0) });
  };
  const siguiente = () => {
    if (!bloque) return;
    if (indice < total - 1) return ir({ bloqueId: bloque.id, indice: indice + 1 });
    const proximo = ejecucion.bloques[bloqueIdx + 1];
    if (proximo) ir({ bloqueId: proximo.id, indice: 0 });
  };
  const hayAnterior = indice > 0 || bloqueIdx > 0;
  const haySiguiente = indice < total - 1 || bloqueIdx < ejecucion.bloques.length - 1;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-5">
        <div>
          <p className="etiqueta text-sm text-naranja-profundo">
            {ejecucion.codigo} · {ejecucion.formato.codigo} versión {ejecucion.version.version}
          </p>
          <h1 className="titular mt-2 text-4xl sm:text-5xl">
            {textoUbicacion(ejecucion.sede, ejecucion.area)}
          </h1>
          <ReglaColor className="mt-4" />
          <p className="mt-4 text-texto-secundario">
            Inspección de seguridad · {formatoFecha(ejecucion.fecha)} · Inspector:{' '}
            {ejecucion.responsable.nombre}
          </p>
        </div>
        <div className="flex flex-wrap gap-x-10 gap-y-4">
          <CifraHeroe
            valor={formatoPorcentaje(ejecucion.progreso.cumplimiento)}
            sufijo={ejecucion.progreso.cumplimiento !== null ? '%' : undefined}
            etiqueta="Cumplimiento"
            tono="teal"
          />
          <CifraHeroe valor={pendientes} etiqueta="Ítems por responder" tono="naranja" />
        </div>
        <BarraProgreso
          valor={
            ejecucion.progreso.total
              ? (ejecucion.progreso.respondidos / ejecucion.progreso.total) * 100
              : 0
          }
          etiqueta="Avance de la inspección"
        />
        <p className="text-sm text-metadatos">
          {ejecucion.progreso.si} SI · {ejecucion.progreso.no} NO · {ejecucion.progreso.na} N/A ·{' '}
          {ejecucion.hallazgos} {ejecucion.hallazgos === 1 ? 'hallazgo' : 'hallazgos'} (
          {ejecucion.progreso.noCerrados}{' '}
          {ejecucion.progreso.noCerrados === 1 ? 'cerrado' : 'cerrados'})
        </p>
      </header>

      {!finalizada && !puedeDiligenciar && (
        <Aviso titulo="Vista de consulta">
          {ejecucion.responsable.nombre} diligencia esta inspección. Aquí ves cómo avanza; tus
          acciones y evidencias están en la{' '}
          <Link href="/hallazgos" className="font-bold text-teal-profundo underline">
            tabla de hallazgos
          </Link>
          .
        </Aviso>
      )}

      {finalizada && (
        <Aviso tono="exito" titulo="Inspección finalizada">
          Los hallazgos siguen su ciclo en la{' '}
          <Link href="/hallazgos" className="font-bold text-teal-profundo underline">
            tabla de hallazgos
          </Link>
          .
        </Aviso>
      )}

      <nav
        aria-label="Grupos de la inspección"
        className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
      >
        <ol className="flex gap-2 sm:flex-wrap">
          {ejecucion.bloques.map((b) => {
            const activo = b.id === bloque?.id;
            const completo = b.progreso.total > 0 && b.progreso.respondidos === b.progreso.total;
            return (
              <li key={b.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const primero = b.criterios.findIndex(pendiente);
                    ir({ bloqueId: b.id, indice: Math.max(primero, 0) });
                  }}
                  aria-current={activo ? 'step' : undefined}
                  className={cn(
                    'flex min-h-14 min-w-40 flex-col justify-center rounded-xl border-[1.5px] px-4 py-2 text-left',
                    activo ? 'border-teal-profundo bg-blanco' : 'border-linea bg-blanco/60',
                  )}
                >
                  <span className="etiqueta text-sm text-ink">{b.titulo}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-sm text-metadatos">
                    {completo && (
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-4 w-4 text-teal-profundo"
                        strokeWidth={2}
                      />
                    )}
                    {b.progreso.respondidos} de {b.progreso.total}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {bloque && (
        <section aria-labelledby="grupo-actual" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="grupo-actual" className="titular text-2xl">
              {bloque.titulo}
            </h2>
            {total > 0 && (
              <p className="etiqueta text-sm text-texto-secundario" aria-live="polite">
                Ítem {indice + 1} de {total}
              </p>
            )}
          </div>

          <ol aria-label={`Ítems de ${bloque.titulo}`} className="flex flex-wrap gap-1.5">
            {bloque.criterios.map((c, i) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => ir({ bloqueId: bloque.id, indice: i })}
                  aria-current={i === indice ? 'step' : undefined}
                  aria-label={`Ítem ${i + 1}: ${
                    c.exclusion ? 'no aplica' : c.respuesta ? c.respuesta.valor : 'sin responder'
                  }`}
                  className={cn(
                    'cifra flex h-10 w-10 items-center justify-center rounded-lg border-[1.5px] text-base',
                    c.exclusion
                      ? 'border-dashed border-linea bg-papel text-metadatos'
                      : c.respuesta?.valor === 'NO'
                        ? 'border-danger bg-danger text-blanco'
                        : c.respuesta
                          ? 'border-teal-profundo bg-teal-profundo text-blanco'
                          : 'border-linea bg-blanco text-ink',
                    i === indice && 'ring-2 ring-naranja ring-offset-2',
                  )}
                >
                  {i + 1}
                </button>
              </li>
            ))}
          </ol>

          <div ref={tarjetaRef} className="scroll-mt-4">
            {criterio ? (
              <CriterioInspeccion
                // Remounts when the saved answer changes, so the inputs show the stored values.
                key={`${criterio.id}-${criterio.respuesta?.updatedAt ?? 'nueva'}-${criterio.exclusion?.id ?? ''}`}
                ejecucion={ejecucion}
                criterio={criterio}
                enCurso={enCurso}
                puedeAjustar={puedeAjustar}
                onRespondido={(valor, detalle) => {
                  // A NO stays on screen so the auditor can take the photo of the condition.
                  if (valor === 'NO') return;
                  const destino = siguientePendiente(detalle, { bloqueId: bloque.id, indice });
                  if (destino) ir(destino);
                }}
              />
            ) : (
              <Aviso tono="info">Este grupo no tiene ítems.</Aviso>
            )}
          </div>

          {puedeAjustar && <AgregarCriterio ejecucion={ejecucion} bloque={bloque} />}
        </section>
      )}

      {enCurso && <Finalizar ejecucion={ejecucion} />}

      {tieneRol('ADMIN') && <EliminarEjecucion ejecucion={ejecucion} />}

      <div className="sticky bottom-0 z-10 -mx-4 mt-2 border-t-[1.5px] border-linea bg-blanco px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:mx-0 sm:rounded-t-xl sm:border-x-[1.5px]">
        <div className="flex items-center justify-between gap-3">
          <Boton
            variante="secundario"
            disabled={!hayAnterior}
            onClick={anterior}
            icono={<ChevronLeft aria-hidden="true" className="h-5 w-5" strokeWidth={2} />}
            className="min-h-12"
          >
            Anterior
          </Boton>
          <span className="etiqueta text-center text-sm text-texto-secundario">
            {ejecucion.progreso.respondidos} de {ejecucion.progreso.total}
          </span>
          <Boton
            variante="secundario"
            disabled={!haySiguiente}
            onClick={siguiente}
            className="min-h-12 flex-row-reverse"
            icono={<ChevronRight aria-hidden="true" className="h-5 w-5" strokeWidth={2} />}
          >
            Siguiente
          </Boton>
        </div>
      </div>
    </div>
  );
}

function CriterioInspeccion({
  ejecucion,
  criterio,
  enCurso,
  puedeAjustar,
  onRespondido,
}: {
  ejecucion: EjecucionDetalleDto;
  criterio: CriterioEjecucionDto;
  enCurso: boolean;
  puedeAjustar: boolean;
  onRespondido: (valor: RespuestaValor, detalle: EjecucionDetalleDto) => void;
}) {
  const r = criterio.respuesta;
  const [observaciones, setObservaciones] = useState(r?.observaciones ?? '');
  const [textoAbierto, setTextoAbierto] = useState(r?.textoAbierto ?? '');
  const [faltaTexto, setFaltaTexto] = useState(false);
  const textoRef = useRef<HTMLTextAreaElement>(null);

  const responder = useEjecucionMutation(ejecucion.id, (valor: RespuestaValor) =>
    api<EjecucionDetalleDto>(`/ejecuciones/${ejecucion.id}/respuestas/${criterio.id}`, {
      method: 'PUT',
      body: {
        valor,
        observaciones: observaciones || null,
        textoAbierto: criterio.esAbierto ? textoAbierto || null : null,
        // Inspections have no responsible column: keep whatever is stored.
        responsableId: r?.responsable?.id ?? null,
      },
    }),
  );
  const { excluir, incluir, quitar } = useExclusion(ejecucion.id, criterio.id);

  const elegir = (valor: RespuestaValor) => {
    if (criterio.esAbierto && valor === 'NO' && !textoAbierto.trim()) {
      setFaltaTexto(true);
      textoRef.current?.focus();
      return;
    }
    setFaltaTexto(false);
    responder.mutate(valor, { onSuccess: (detalle) => onRespondido(valor, detalle) });
  };

  const cambiosSinGuardar =
    r !== null &&
    (observaciones !== (r.observaciones ?? '') || textoAbierto !== (r.textoAbierto ?? ''));
  const error = responder.error ?? excluir.error ?? incluir.error ?? quitar.error;

  if (criterio.exclusion) {
    return (
      <Tarjeta acento="ninguno" className="border-dashed p-5">
        <Chip>No aplica en esta inspección</Chip>
        <p className="mt-3 text-lg text-texto-secundario line-through decoration-linea">
          {criterio.texto}
        </p>
        <p className="mt-2 text-sm text-metadatos">
          Motivo: {criterio.exclusion.motivo} · {criterio.exclusion.user.nombre}
        </p>
        {puedeAjustar && (
          <Boton
            variante="secundario"
            className="mt-4"
            cargando={incluir.isPending}
            icono={<Undo2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => incluir.mutate(criterio.exclusion!.id)}
          >
            Volver a incluir
          </Boton>
        )}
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
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>{criterio.clave}</Chip>
          {criterio.adicional && <Chip variante="navy">Solo en esta inspección</Chip>}
        </div>
        <p className="text-xl font-bold leading-snug">{criterio.texto}</p>

        {criterio.esAbierto && (
          <Campo
            etiqueta="Describe la condición encontrada"
            ayuda="Obligatorio si marcas NO."
            error={faltaTexto ? 'Describe la condición antes de marcarla como NO.' : undefined}
          >
            {(props) => (
              <AreaTexto
                {...props}
                ref={textoRef}
                value={textoAbierto}
                disabled={!enCurso}
                onChange={(e) => setTextoAbierto(e.target.value)}
              />
            )}
          </Campo>
        )}

        <RespuestaBotones
          grande
          valor={r?.valor ?? null}
          disabled={!enCurso || responder.isPending}
          onElegir={elegir}
          etiqueta={`Respuesta para ${criterio.clave}`}
        />

        {r?.hallazgo && (
          <Link
            href={`/hallazgos/${r.hallazgo.id}`}
            className="flex items-start gap-2 font-bold text-danger"
          >
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2} />
            Se creó el hallazgo {r.hallazgo.codigo}. Toma una foto de la condición encontrada.
          </Link>
        )}

        {r ? (
          <div>
            <p className="etiqueta mb-2 flex items-center gap-1.5 text-xs text-texto-secundario">
              <Camera aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              Fotos del ítem
            </p>
            <Evidencias destino={{ respuestaId: r.id }} editable={enCurso} />
            <p className="mt-2 text-sm text-metadatos">
              La fecha, la hora y el área se guardan solas con cada foto.
            </p>
          </div>
        ) : (
          <p className="text-sm text-metadatos">Responde el ítem para poder tomar fotos.</p>
        )}

        <Campo etiqueta="Observaciones (opcional)">
          {(props) => (
            <AreaTexto
              {...props}
              value={observaciones}
              disabled={!enCurso}
              onChange={(e) => setObservaciones(e.target.value)}
            />
          )}
        </Campo>
        {cambiosSinGuardar && enCurso && (
          <div>
            <Boton
              variante="secundario"
              cargando={responder.isPending}
              onClick={() => elegir(r.valor)}
            >
              Guardar cambios
            </Boton>
          </div>
        )}

        {puedeAjustar && !r && (
          <div className="border-t-[1.5px] border-linea pt-4">
            {criterio.adicional ? (
              <Boton
                variante="fantasma"
                cargando={quitar.isPending}
                onClick={() => quitar.mutate(undefined)}
              >
                Quitar criterio de esta inspección
              </Boton>
            ) : (
              <FormularioNoAplica
                tipo="INSPECCION"
                cargando={excluir.isPending}
                onConfirmar={(motivo) => excluir.mutate(motivo)}
              />
            )}
          </div>
        )}
        {error && <Aviso tono="error">{error.message}</Aviso>}
      </div>
    </Tarjeta>
  );
}
