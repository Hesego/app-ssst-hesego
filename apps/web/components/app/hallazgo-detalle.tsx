'use client';

import {
  ACCION_ESTADOS_ABIERTOS,
  ACCION_ESTADOS_FINALES,
  accionEstadoLabel,
  hallazgoEstadoLabel,
  puedeAsignarAcciones,
  puedeGestionarAccion,
  puedeVerificarAccion,
  roleLabel,
  tipoFormatoLabel,
  type AccionDto,
  type AccionEstado,
  type HallazgoDetalle as HallazgoDetalleDto,
  type HallazgoEstado,
  type HistorialDto,
  type UserDto,
} from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, ClipboardCheck, MessageSquare, ShieldCheck, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { AreaTexto, Aviso, Campo, Entrada, Selector } from '@/components/ui/form';
import { api, errorDeCampo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatoFecha, formatoFechaHora, hoyColombia } from '@/lib/format';
import { textoUbicacion } from '@/lib/ubicacion';
import { EstadoAccion, EstadoHallazgo, PlazoAccion } from './estados';
import { Evidencias } from './evidencias';

/** Every action endpoint returns the action; the finding (state, history) is refetched. */
function useAccionMutation<TVars>(hallazgoId: string, request: (vars: TVars) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['hallazgo', hallazgoId] });
      void queryClient.invalidateQueries({ queryKey: ['hallazgos'] });
      void queryClient.invalidateQueries({ queryKey: ['acciones'] });
    },
  });
}

export function HallazgoDetalle({ hallazgo }: { hallazgo: HallazgoDetalleDto }) {
  const { user, tieneRol } = useAuth();
  const activa = hallazgo.acciones.find((a) => !ACCION_ESTADOS_FINALES.includes(a.estado));
  const anteriores = hallazgo.acciones.filter((a) => a !== activa).reverse();
  const puedeAsignar =
    user !== null &&
    puedeAsignarAcciones(user) &&
    hallazgo.estado !== 'CERRADO' &&
    activa === undefined;
  const rutaOrigen =
    hallazgo.tipoFormato === 'AUDITORIA_LEGAL'
      ? `/auditorias/${hallazgo.ejecucion.id}`
      : `/inspecciones/${hallazgo.ejecucion.id}`;

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="etiqueta text-sm text-naranja-profundo">
          {tipoFormatoLabel[hallazgo.tipoFormato]} · {hallazgo.item.clave}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-4">
          <h1 className="titular text-4xl sm:text-5xl">Hallazgo {hallazgo.codigo}</h1>
          <EstadoHallazgo estado={hallazgo.estado} />
        </div>
        <ReglaColor className="mt-4" />
        <p className="mt-4 text-texto-secundario">
          {textoUbicacion(hallazgo.sede, hallazgo.area)} · Detectado el{' '}
          {formatoFecha(hallazgo.createdAt)} en{' '}
          {tieneRol('RESPONSABLE') ? (
            hallazgo.ejecucion.codigo
          ) : (
            <Link href={rutaOrigen} className="font-bold text-teal-profundo underline">
              {hallazgo.ejecucion.codigo}
            </Link>
          )}
          {hallazgo.closedAt && <> · Cerrado el {formatoFecha(hallazgo.closedAt)}</>}
        </p>
      </header>

      <div className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Tarjeta acento="ninguno" className="flex flex-col gap-4 p-5">
            <div>
              <p className="etiqueta text-xs text-texto-secundario">Condición encontrada</p>
              <p className="mt-2 text-lg font-bold leading-snug">{hallazgo.descripcion}</p>
            </div>
            <div>
              <p className="etiqueta text-xs text-texto-secundario">
                {hallazgo.tipoFormato === 'AUDITORIA_LEGAL'
                  ? 'Requisito legal'
                  : 'Ítem inspeccionado'}
              </p>
              <p className="mt-1">{hallazgo.item.texto}</p>
            </div>
            {hallazgo.respuesta.observaciones &&
              hallazgo.respuesta.observaciones !== hallazgo.descripcion && (
                <div>
                  <p className="etiqueta text-xs text-texto-secundario">Observaciones</p>
                  <p className="mt-1 whitespace-pre-line">{hallazgo.respuesta.observaciones}</p>
                </div>
              )}
            <div>
              <p className="etiqueta mb-2 text-xs text-texto-secundario">Evidencia del hallazgo</p>
              <Evidencias destino={{ respuestaId: hallazgo.respuesta.id }} editable={false} />
            </div>
          </Tarjeta>

          <section aria-labelledby="plan-accion" className="flex flex-col gap-4">
            <h2 id="plan-accion" className="titular text-2xl">
              Plan de acción
            </h2>

            {hallazgo.estado === 'CERRADO' && (
              <Aviso tono="exito" titulo="Hallazgo cerrado">
                La acción se verificó como eficaz.
                {hallazgo.tipoFormato === 'AUDITORIA_LEGAL' &&
                  ` Su evidencia quedó vinculada al requisito ${hallazgo.item.clave} para la próxima auditoría.`}
              </Aviso>
            )}

            {activa && <AccionActiva hallazgoId={hallazgo.id} accion={activa} />}

            {puedeAsignar && (
              <AsignarAccion
                hallazgoId={hallazgo.id}
                titulo={anteriores.length > 0 ? 'Asignar nueva acción' : 'Asignar acción'}
              />
            )}
            {!activa && hallazgo.estado !== 'CERRADO' && !puedeAsignar && (
              <Aviso>Este hallazgo espera que un profesional SST le asigne una acción.</Aviso>
            )}

            {anteriores.length > 0 && (
              <div className="flex flex-col gap-3">
                <h3 className="etiqueta text-sm text-texto-secundario">Acciones anteriores</h3>
                {anteriores.map((a) => (
                  <AccionResumen key={a.id} accion={a} />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <Comentar hallazgoId={hallazgo.id} />
          <Historial eventos={hallazgo.historial} />
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Current action: what each person can do depends on the state and on who they are.
// ---------------------------------------------------------------------------

function AccionActiva({ hallazgoId, accion }: { hallazgoId: string; accion: AccionDto }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const abierta = ACCION_ESTADOS_ABIERTOS.includes(accion.estado);
  const gestiona =
    user !== null && puedeGestionarAccion(user, { responsableId: accion.responsable.id });
  const verifica =
    user !== null &&
    puedeVerificarAccion(user, {
      responsableId: accion.responsable.id,
      ejecutadaPorId: accion.ejecutadaPor?.id ?? null,
    });
  const esSstSinPermiso =
    user?.role === 'PROFESIONAL_SST' &&
    !verifica &&
    (accion.estado === 'EJECUTADA' || accion.estado === 'EN_VERIFICACION');

  const iniciar = useAccionMutation(hallazgoId, () =>
    api<AccionDto>(`/acciones/${accion.id}/iniciar-verificacion`, { method: 'POST' }),
  );

  return (
    <Tarjeta
      acento={accion.vencida ? 'danger' : 'naranja'}
      className="flex flex-col gap-5 p-5 pt-6"
    >
      <DatosAccion accion={accion} />

      {abierta && (
        <div className="flex flex-col gap-3">
          <p className="etiqueta text-xs text-texto-secundario">Evidencias de la acción</p>
          <Evidencias
            destino={{ accionId: accion.id }}
            editable={gestiona}
            onCambio={() =>
              void queryClient.invalidateQueries({ queryKey: ['hallazgo', hallazgoId] })
            }
          />
        </div>
      )}

      {abierta && gestiona && (
        <div className="grid gap-5 border-t-[1.5px] border-linea pt-5 lg:grid-cols-2">
          <RegistrarAvance hallazgoId={hallazgoId} accion={accion} />
          <MarcarEjecutada hallazgoId={hallazgoId} accion={accion} />
        </div>
      )}
      {abierta && !gestiona && (
        <p className="text-sm text-metadatos">
          {accion.responsable.nombre} está a cargo de esta acción.
        </p>
      )}

      {!abierta && (
        <div className="flex flex-col gap-3">
          <p className="etiqueta text-xs text-texto-secundario">Evidencias de la acción</p>
          <Evidencias destino={{ accionId: accion.id }} editable={false} />
        </div>
      )}

      {accion.estado === 'EJECUTADA' && verifica && (
        <div className="flex flex-col gap-3 border-t-[1.5px] border-linea pt-5">
          <p>Revisa la evidencia y toma la acción para verificar su eficacia.</p>
          {iniciar.error && <Aviso tono="error">{iniciar.error.message}</Aviso>}
          <div>
            <Boton
              cargando={iniciar.isPending}
              icono={<ShieldCheck aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              onClick={() => iniciar.mutate(undefined)}
            >
              Verificar eficacia
            </Boton>
          </div>
        </div>
      )}
      {accion.estado === 'EN_VERIFICACION' && verifica && (
        <VerificarEficacia hallazgoId={hallazgoId} accion={accion} />
      )}
      {esSstSinPermiso && (
        <Aviso>
          No puedes verificar una acción que tú ejecutaste o que tienes asignada. Pide a otro
          profesional SST que verifique su eficacia.
        </Aviso>
      )}
      {(accion.estado === 'EJECUTADA' || accion.estado === 'EN_VERIFICACION') &&
        user?.role !== 'PROFESIONAL_SST' && (
          <p className="text-sm text-metadatos">
            Un profesional SST verificará la eficacia de esta acción.
          </p>
        )}
    </Tarjeta>
  );
}

function DatosAccion({ accion }: { accion: AccionDto }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="etiqueta text-sm text-texto-secundario">Acción {accion.numero}</span>
        <EstadoAccion estado={accion.estado} />
        {!ACCION_ESTADOS_FINALES.includes(accion.estado) && <PlazoAccion accion={accion} />}
      </div>
      <p className="text-lg font-bold leading-snug">{accion.descripcion}</p>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <Dato icono={UserRound} etiqueta="Responsable">
          {accion.responsable.nombre}
        </Dato>
        <Dato icono={CalendarClock} etiqueta="Fecha límite">
          {formatoFecha(accion.fechaLimite)}
        </Dato>
        {accion.ejecutadaAt && (
          <Dato icono={ClipboardCheck} etiqueta="Ejecutada">
            {formatoFechaHora(accion.ejecutadaAt)}
            {accion.ejecutadaPor && ` · ${accion.ejecutadaPor.nombre}`}
          </Dato>
        )}
        {accion.verificadaPor && (
          <Dato icono={ShieldCheck} etiqueta="Verificador">
            {accion.verificadaPor.nombre}
            {accion.verificadaAt && ` · ${formatoFechaHora(accion.verificadaAt)}`}
          </Dato>
        )}
      </dl>
      {accion.avance && <TextoEtiquetado etiqueta="Último avance">{accion.avance}</TextoEtiquetado>}
      {accion.descripcionEjecucion && (
        <TextoEtiquetado etiqueta="Lo que se hizo">{accion.descripcionEjecucion}</TextoEtiquetado>
      )}
      {accion.comentarioVerificacion && (
        <TextoEtiquetado
          etiqueta={accion.eficaz ? 'Comentario de verificación' : 'Por qué no fue eficaz'}
        >
          {accion.comentarioVerificacion}
        </TextoEtiquetado>
      )}
    </div>
  );
}

function Dato({
  icono: Icon,
  etiqueta,
  children,
}: {
  icono: typeof UserRound;
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-metadatos" strokeWidth={2} />
      <div>
        <dt className="sr-only">{etiqueta}</dt>
        <dd>
          <span className="text-metadatos">{etiqueta}: </span>
          {children}
        </dd>
      </div>
    </div>
  );
}

function TextoEtiquetado({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-papel p-3">
      <p className="etiqueta text-xs text-texto-secundario">{etiqueta}</p>
      <p className="mt-1 whitespace-pre-line">{children}</p>
    </div>
  );
}

function AccionResumen({ accion }: { accion: AccionDto }) {
  return (
    <Tarjeta acento={accion.eficaz ? 'verde' : 'ninguno'} className="flex flex-col gap-4 p-5 pt-6">
      <DatosAccion accion={accion} />
      <Evidencias destino={{ accionId: accion.id }} editable={false} />
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

function CamposNuevaAccion({
  error,
  valores,
  onCambio,
}: {
  error: unknown;
  valores: { descripcion: string; responsableId: string; fechaLimite: string };
  onCambio: (campo: 'descripcion' | 'responsableId' | 'fechaLimite', valor: string) => void;
}) {
  const usuarios = useQuery({
    queryKey: ['users'],
    queryFn: () => api<UserDto[]>('/users'),
  });
  const activos = (usuarios.data ?? []).filter((u) => u.activo);
  const campo = (nombre: string) =>
    errorDeCampo(error, nombre) ?? errorDeCampo(error, `nuevaAccion.${nombre}`);

  return (
    <>
      <Campo etiqueta="Acción a realizar" error={campo('descripcion')}>
        {(p) => (
          <AreaTexto
            {...p}
            value={valores.descripcion}
            onChange={(e) => onCambio('descripcion', e.target.value)}
            placeholder="Qué se debe hacer para corregir la condición"
            required
            minLength={5}
          />
        )}
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Responsable" error={campo('responsableId')}>
          {(p) => (
            <Selector
              {...p}
              value={valores.responsableId}
              onChange={(e) => onCambio('responsableId', e.target.value)}
              required
            >
              <option value="">
                {usuarios.isLoading ? 'Cargando colaboradores…' : 'Elige el responsable'}
              </option>
              {activos.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} · {u.cargo ?? roleLabel[u.role]}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <Campo etiqueta="Fecha límite" error={campo('fechaLimite')}>
          {(p) => (
            <Entrada
              {...p}
              type="date"
              min={hoyColombia()}
              value={valores.fechaLimite}
              onChange={(e) => onCambio('fechaLimite', e.target.value)}
              required
            />
          )}
        </Campo>
      </div>
      {usuarios.error && <Aviso tono="error">{usuarios.error.message}</Aviso>}
    </>
  );
}

const ACCION_VACIA = { descripcion: '', responsableId: '', fechaLimite: '' };

function AsignarAccion({ hallazgoId, titulo }: { hallazgoId: string; titulo: string }) {
  const [valores, setValores] = useState(ACCION_VACIA);
  const asignar = useAccionMutation(hallazgoId, () =>
    api<AccionDto>(`/hallazgos/${hallazgoId}/acciones`, { method: 'POST', body: valores }),
  );
  return (
    <Tarjeta acento="naranja" className="p-5 pt-6">
      <p className="titular text-xl">{titulo}</p>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          asignar.mutate(undefined, { onSuccess: () => setValores(ACCION_VACIA) });
        }}
      >
        <CamposNuevaAccion
          error={asignar.error}
          valores={valores}
          onCambio={(campo, valor) => setValores((v) => ({ ...v, [campo]: valor }))}
        />
        {asignar.error && !errorDeCampo(asignar.error, 'descripcion') && (
          <Aviso tono="error">{asignar.error.message}</Aviso>
        )}
        <div>
          <Boton type="submit" cargando={asignar.isPending}>
            Asignar acción
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function RegistrarAvance({ hallazgoId, accion }: { hallazgoId: string; accion: AccionDto }) {
  const [avance, setAvance] = useState('');
  const registrar = useAccionMutation(hallazgoId, () =>
    api<AccionDto>(`/acciones/${accion.id}/avance`, { method: 'POST', body: { avance } }),
  );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        registrar.mutate(undefined, { onSuccess: () => setAvance('') });
      }}
    >
      <Campo
        etiqueta="Avance"
        ayuda={
          accion.estado === 'PENDIENTE'
            ? 'Al registrar el primer avance, la acción pasa a “En proceso”.'
            : undefined
        }
        error={errorDeCampo(registrar.error, 'avance')}
      >
        {(p) => (
          <AreaTexto
            {...p}
            value={avance}
            onChange={(e) => setAvance(e.target.value)}
            required
            minLength={3}
          />
        )}
      </Campo>
      {registrar.error && !errorDeCampo(registrar.error, 'avance') && (
        <Aviso tono="error">{registrar.error.message}</Aviso>
      )}
      <div>
        <Boton type="submit" variante="secundario" cargando={registrar.isPending}>
          Registrar avance
        </Boton>
      </div>
    </form>
  );
}

function MarcarEjecutada({ hallazgoId, accion }: { hallazgoId: string; accion: AccionDto }) {
  const [descripcion, setDescripcion] = useState('');
  const ejecutar = useAccionMutation(hallazgoId, () =>
    api<AccionDto>(`/acciones/${accion.id}/ejecutar`, {
      method: 'POST',
      body: { descripcionEjecucion: descripcion },
    }),
  );
  const sinEvidencia = accion.evidencias === 0;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        ejecutar.mutate(undefined);
      }}
    >
      <Campo
        etiqueta="Lo que hiciste"
        ayuda="Describe lo realizado. Necesitas al menos una evidencia adjunta."
        error={errorDeCampo(ejecutar.error, 'descripcionEjecucion')}
      >
        {(p) => (
          <AreaTexto
            {...p}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            required
            minLength={5}
          />
        )}
      </Campo>
      {sinEvidencia && (
        <p className="text-sm text-naranja-profundo">
          Usa “Registrar evidencia” para adjuntar una foto o un documento antes de marcarla como
          ejecutada.
        </p>
      )}
      {ejecutar.error && !errorDeCampo(ejecutar.error, 'descripcionEjecucion') && (
        <Aviso tono="error">{ejecutar.error.message}</Aviso>
      )}
      <div>
        <Boton type="submit" disabled={sinEvidencia} cargando={ejecutar.isPending}>
          Marcar como ejecutada
        </Boton>
      </div>
    </form>
  );
}

function VerificarEficacia({ hallazgoId, accion }: { hallazgoId: string; accion: AccionDto }) {
  const [eficaz, setEficaz] = useState<boolean | null>(null);
  const [comentario, setComentario] = useState('');
  const [conNueva, setConNueva] = useState(true);
  const [nueva, setNueva] = useState(ACCION_VACIA);
  const verificar = useAccionMutation(hallazgoId, () =>
    api<AccionDto>(`/acciones/${accion.id}/verificar`, {
      method: 'POST',
      body: {
        eficaz,
        comentario: comentario || undefined,
        nuevaAccion: eficaz === false && conNueva ? nueva : undefined,
      },
    }),
  );

  return (
    <form
      className="flex flex-col gap-4 border-t-[1.5px] border-linea pt-5"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        verificar.mutate(undefined);
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="titular mb-3 text-xl">Verificar eficacia</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            {
              valor: true,
              texto: 'Eficaz',
              ayuda: 'La condición se corrigió. Cierra el hallazgo.',
            },
            {
              valor: false,
              texto: 'No eficaz',
              ayuda: 'La condición persiste. El hallazgo vuelve a quedar abierto.',
            },
          ].map((op) => (
            <label
              key={op.texto}
              className={cn(
                'flex cursor-pointer flex-col gap-1 rounded-xl border-[1.5px] p-4',
                eficaz === op.valor
                  ? op.valor
                    ? 'border-teal-profundo bg-blanco'
                    : 'border-danger bg-blanco'
                  : 'border-linea bg-blanco hover:border-teal-profundo',
              )}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`eficaz-${accion.id}`}
                  className="h-5 w-5 accent-[var(--color-teal-profundo)]"
                  checked={eficaz === op.valor}
                  onChange={() => setEficaz(op.valor)}
                  required
                />
                <span className="etiqueta text-base">{op.texto}</span>
              </span>
              <span className="text-sm text-texto-secundario">{op.ayuda}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Campo
        etiqueta={eficaz === false ? 'Por qué no fue eficaz' : 'Comentario (opcional)'}
        error={errorDeCampo(verificar.error, 'comentario')}
      >
        {(p) => (
          <AreaTexto
            {...p}
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
            required={eficaz === false}
          />
        )}
      </Campo>

      {eficaz === false && (
        <div className="flex flex-col gap-4 rounded-xl bg-papel p-4">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[var(--color-teal-profundo)]"
              checked={conNueva}
              onChange={(e) => setConNueva(e.target.checked)}
            />
            Asignar la nueva acción ahora
          </label>
          {conNueva && (
            <CamposNuevaAccion
              error={verificar.error}
              valores={nueva}
              onCambio={(campo, valor) => setNueva((v) => ({ ...v, [campo]: valor }))}
            />
          )}
        </div>
      )}

      {verificar.error && !errorDeCampo(verificar.error, 'comentario') && (
        <Aviso tono="error">{verificar.error.message}</Aviso>
      )}
      <div>
        <Boton
          type="submit"
          variante={eficaz === false ? 'peligro' : 'primario'}
          disabled={eficaz === null}
          cargando={verificar.isPending}
        >
          {eficaz === false ? 'Registrar como no eficaz' : 'Cerrar hallazgo'}
        </Boton>
      </div>
    </form>
  );
}

function Comentar({ hallazgoId }: { hallazgoId: string }) {
  const [comentario, setComentario] = useState('');
  const comentar = useAccionMutation(hallazgoId, () =>
    api<void>(`/hallazgos/${hallazgoId}/comentarios`, { method: 'POST', body: { comentario } }),
  );
  return (
    <Tarjeta acento="teal" className="p-5 pt-6">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          comentar.mutate(undefined, { onSuccess: () => setComentario('') });
        }}
      >
        <Campo etiqueta="Agregar comentario">
          {(p) => (
            <AreaTexto
              {...p}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              required
              className="min-h-20"
            />
          )}
        </Campo>
        {comentar.error && <Aviso tono="error">{comentar.error.message}</Aviso>}
        <div>
          <Boton
            type="submit"
            variante="secundario"
            cargando={comentar.isPending}
            icono={<MessageSquare aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
          >
            Comentar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------------
// History (append-only): who did what and when.
// ---------------------------------------------------------------------------

const TIPO_EVENTO: Record<string, string> = {
  CREADO: 'Hallazgo creado',
  ACCION_ASIGNADA: 'Acción asignada',
  AVANCE_REGISTRADO: 'Avance registrado',
  ACCION_EJECUTADA: 'Acción ejecutada',
  VERIFICACION_INICIADA: 'Verificación iniciada',
  EFICACIA_VERIFICADA: 'Eficacia verificada',
  ESTADO_CAMBIADO: 'Cambio de estado',
  COMENTARIO: 'Comentario',
  EVIDENCIA_AGREGADA: 'Evidencia registrada',
  EVIDENCIA_ELIMINADA: 'Evidencia retirada',
  HALLAZGO_ANULADO: 'Hallazgo anulado',
  HALLAZGO_RESTAURADO: 'Hallazgo restaurado',
};

function etiquetaEstado(entidad: string, estado: string): string {
  if (entidad === 'ACCION') return accionEstadoLabel[estado as AccionEstado] ?? estado;
  return hallazgoEstadoLabel[estado as HallazgoEstado] ?? estado;
}

export function Historial({ eventos }: { eventos: HistorialDto[] }) {
  const recientes = [...eventos].reverse();
  return (
    <section aria-labelledby="historial">
      <h2 id="historial" className="titular text-2xl">
        Historial
      </h2>
      <ReglaColor className="mt-3 mb-5" ancho={110} />
      {recientes.length === 0 ? (
        <p className="text-metadatos">Sin eventos todavía.</p>
      ) : (
        <ol className="relative flex flex-col gap-5 border-l-[1.5px] border-linea pl-5">
          {recientes.map((e) => (
            <li key={e.id} className="relative">
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-1.5 -left-[27px] h-3 w-3 rounded-full border-2 border-blanco',
                  e.tipo === 'COMENTARIO' ? 'bg-teal-profundo' : 'bg-naranja',
                )}
              />
              <p className="etiqueta text-sm text-ink">{TIPO_EVENTO[e.tipo] ?? e.tipo}</p>
              {e.estadoNuevo && (
                <p className="text-sm text-texto-secundario">
                  {e.estadoAnterior && `${etiquetaEstado(e.entidad, e.estadoAnterior)} → `}
                  {etiquetaEstado(e.entidad, e.estadoNuevo)}
                </p>
              )}
              {e.comentario && <p className="mt-1 whitespace-pre-line">{e.comentario}</p>}
              <p className="mt-1 text-sm text-metadatos">
                {e.user?.nombre ?? 'Sistema'} · {formatoFechaHora(e.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
