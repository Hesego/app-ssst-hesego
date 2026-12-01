'use client';

import type { AreaDto, SedeDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { AreaTexto, Aviso, Campo, Entrada } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api, errorDeCampo } from '@/lib/api';

interface Valores {
  nombre: string;
  descripcion: string;
}

const cuerpo = (v: Valores) => ({ nombre: v.nombre, descripcion: v.descripcion || null });

function useInvalidar() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['sedes'] });
    void queryClient.invalidateQueries({ queryKey: ['areas'] });
  };
}

/** Sites with their areas. An area is created inside its site and never moves to another. */
export function AdminSedes() {
  const [creando, setCreando] = useState(false);
  const invalidar = useInvalidar();
  const sedes = useQuery({
    queryKey: ['sedes', 'todas'],
    queryFn: () => api<SedeDto[]>('/sedes?incluirInactivos=true'),
  });
  const areas = useQuery({
    queryKey: ['areas', 'todas'],
    queryFn: () => api<AreaDto[]>('/areas?incluirInactivos=true'),
  });
  const crear = useMutation({
    mutationFn: (v: Valores) => api<SedeDto>('/sedes', { method: 'POST', body: cuerpo(v) }),
    onSuccess: () => {
      invalidar();
      setCreando(false);
    },
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-texto-secundario">
          Cada sede tiene una o varias áreas. Las auditorías, inspecciones, hallazgos y usuarios se
          registran en una sede y, si aplica, en un área de esa sede.
        </p>
        {!creando && (
          <Boton
            icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => setCreando(true)}
          >
            Crear sede
          </Boton>
        )}
      </div>
      {creando && (
        <Tarjeta acento="naranja" className="p-5 pt-6">
          <p className="titular text-xl">Nueva sede</p>
          <Formulario
            inicial={{ nombre: '', descripcion: '' }}
            error={crear.error}
            cargando={crear.isPending}
            textoBoton="Crear sede"
            onGuardar={(v) => crear.mutate(v)}
            onCancelar={() => setCreando(false)}
          />
        </Tarjeta>
      )}
      {(sedes.isLoading || areas.isLoading) && <Cargando texto="Cargando sedes y áreas…" />}
      {(sedes.error ?? areas.error) && (
        <Aviso tono="error">{(sedes.error ?? areas.error)?.message}</Aviso>
      )}
      {sedes.data?.length === 0 && !creando && (
        <PantallaVacia titulo="Aún no hay sedes">
          Crea la primera sede y luego sus áreas para poder iniciar auditorías e inspecciones.
        </PantallaVacia>
      )}
      <ul className="flex flex-col gap-5">
        {sedes.data?.map((s) => (
          <FilaSede
            key={`${s.id}-${s.activo}`}
            sede={s}
            areas={(areas.data ?? []).filter((a) => a.sede.id === s.id)}
          />
        ))}
      </ul>
    </div>
  );
}

function Formulario({
  inicial,
  error,
  cargando,
  textoBoton,
  onGuardar,
  onCancelar,
}: {
  inicial: Valores;
  error: unknown;
  cargando: boolean;
  textoBoton: string;
  onGuardar: (v: Valores) => void;
  onCancelar: () => void;
}) {
  const [v, setV] = useState(inicial);
  const err = (c: string) => errorDeCampo(error, c);
  return (
    <form
      className="mt-4 flex flex-col gap-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onGuardar(v);
      }}
    >
      <Campo etiqueta="Nombre" error={err('nombre')}>
        {(p) => (
          <Entrada
            {...p}
            value={v.nombre}
            onChange={(e) => setV((s) => ({ ...s, nombre: e.target.value }))}
            required
          />
        )}
      </Campo>
      <Campo etiqueta="Descripción (opcional)" error={err('descripcion')}>
        {(p) => (
          <AreaTexto
            {...p}
            value={v.descripcion}
            onChange={(e) => setV((s) => ({ ...s, descripcion: e.target.value }))}
          />
        )}
      </Campo>
      {error instanceof Error && !err('nombre') && !err('descripcion') && (
        <Aviso tono="error">{error.message}</Aviso>
      )}
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={cargando}>
          {textoBoton}
        </Boton>
        <Boton type="button" variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

/** Edit, (de)activate and delete buttons shared by sites and areas. */
function Acciones({
  activo,
  cargando,
  onEditar,
  onActivo,
  onEliminar,
}: {
  activo: boolean;
  cargando: boolean;
  onEditar: () => void;
  onActivo: () => void;
  onEliminar: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Boton
        variante="secundario"
        icono={<Pencil aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        onClick={onEditar}
      >
        Editar
      </Boton>
      <Boton variante="fantasma" cargando={cargando} onClick={onActivo}>
        {activo ? 'Desactivar' : 'Activar'}
      </Boton>
      <Boton
        variante="fantasma"
        icono={<Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        onClick={onEliminar}
      >
        Eliminar
      </Boton>
    </div>
  );
}

function ConfirmarEliminar({
  texto,
  boton,
  cargando,
  onConfirmar,
  onCancelar,
}: {
  texto: string;
  boton: string;
  cargando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 border-t-[1.5px] border-linea pt-4">
      <p>{texto}</p>
      <div className="flex flex-wrap gap-3">
        <Boton variante="peligro" cargando={cargando} onClick={onConfirmar}>
          {boton}
        </Boton>
        <Boton variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}

function FilaSede({ sede, areas }: { sede: SedeDto; areas: AreaDto[] }) {
  const invalidar = useInvalidar();
  const [modo, setModo] = useState<'ver' | 'editar' | 'eliminar'>('ver');
  const [creandoArea, setCreandoArea] = useState(false);
  const actualizar = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<SedeDto>(`/sedes/${sede.id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      invalidar();
      setModo('ver');
    },
  });
  const eliminar = useMutation({
    mutationFn: () => api<void>(`/sedes/${sede.id}`, { method: 'DELETE' }),
    onSuccess: invalidar,
  });
  const crearArea = useMutation({
    mutationFn: (v: Valores) =>
      api<AreaDto>('/areas', { method: 'POST', body: { sedeId: sede.id, ...cuerpo(v) } }),
    onSuccess: () => {
      invalidar();
      setCreandoArea(false);
    },
  });

  return (
    <li>
      <Tarjeta acento={sede.activo ? 'teal' : 'ninguno'} className="p-5 pt-6 sm:p-6 sm:pt-7">
        {modo === 'editar' ? (
          <Formulario
            inicial={{ nombre: sede.nombre, descripcion: sede.descripcion ?? '' }}
            error={actualizar.error}
            cargando={actualizar.isPending}
            textoBoton="Guardar cambios"
            onGuardar={(v) => actualizar.mutate(cuerpo(v))}
            onCancelar={() => setModo('ver')}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Building2
                    aria-hidden="true"
                    className="h-5 w-5 text-teal-profundo"
                    strokeWidth={2}
                  />
                  <h3 className="titular text-2xl">{sede.nombre}</h3>
                  {!sede.activo && <Chip variante="naranja">Inactiva</Chip>}
                </div>
                {sede.descripcion && (
                  <p className="mt-1 text-texto-secundario">{sede.descripcion}</p>
                )}
                <p className="mt-1 text-sm text-metadatos">
                  {sede.areas === 1 ? '1 área activa' : `${sede.areas} áreas activas`}
                </p>
              </div>
              {modo === 'ver' && (
                <Acciones
                  activo={sede.activo}
                  cargando={actualizar.isPending}
                  onEditar={() => setModo('editar')}
                  onActivo={() => actualizar.mutate({ activo: !sede.activo })}
                  onEliminar={() => setModo('eliminar')}
                />
              )}
            </div>
            {modo === 'eliminar' && (
              <ConfirmarEliminar
                texto={`¿Eliminar la sede ${sede.nombre}? Deja de aparecer en las listas; sus auditorías, inspecciones y hallazgos se conservan. Solo se puede eliminar si no tiene áreas activas.`}
                boton="Eliminar sede"
                cargando={eliminar.isPending}
                onConfirmar={() => eliminar.mutate()}
                onCancelar={() => setModo('ver')}
              />
            )}
          </div>
        )}
        {(actualizar.error || eliminar.error) && modo !== 'editar' && (
          <div className="mt-3">
            <Aviso tono="error">{(actualizar.error ?? eliminar.error)?.message}</Aviso>
          </div>
        )}

        <div className="mt-5 border-t-[1.5px] border-linea pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="etiqueta text-xs text-texto-secundario">Áreas de la sede</p>
            {!creandoArea && sede.activo && (
              <Boton
                variante="secundario"
                icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                onClick={() => setCreandoArea(true)}
              >
                Agregar área
              </Boton>
            )}
          </div>
          {creandoArea && (
            <div className="mt-3 rounded-xl bg-papel p-4">
              <p className="font-bold">Nueva área en {sede.nombre}</p>
              <Formulario
                inicial={{ nombre: '', descripcion: '' }}
                error={crearArea.error}
                cargando={crearArea.isPending}
                textoBoton="Agregar área"
                onGuardar={(v) => crearArea.mutate(v)}
                onCancelar={() => setCreandoArea(false)}
              />
            </div>
          )}
          {areas.length === 0 && !creandoArea ? (
            <p className="mt-3 text-texto-secundario">
              {sede.activo
                ? 'Esta sede aún no tiene áreas. Agrega la primera si quieres registrar por área.'
                : 'Esta sede no tiene áreas.'}
            </p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y-[1.5px] divide-linea">
              {areas.map((a) => (
                <FilaArea key={`${a.id}-${a.activo}`} area={a} />
              ))}
            </ul>
          )}
        </div>
      </Tarjeta>
    </li>
  );
}

function FilaArea({ area }: { area: AreaDto }) {
  const invalidar = useInvalidar();
  const [modo, setModo] = useState<'ver' | 'editar' | 'eliminar'>('ver');
  const actualizar = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<AreaDto>(`/areas/${area.id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      invalidar();
      setModo('ver');
    },
  });
  const eliminar = useMutation({
    mutationFn: () => api<void>(`/areas/${area.id}`, { method: 'DELETE' }),
    onSuccess: invalidar,
  });

  return (
    <li className="py-3">
      {modo === 'editar' ? (
        <Formulario
          inicial={{ nombre: area.nombre, descripcion: area.descripcion ?? '' }}
          error={actualizar.error}
          cargando={actualizar.isPending}
          textoBoton="Guardar cambios"
          onGuardar={(v) => actualizar.mutate(cuerpo(v))}
          onCancelar={() => setModo('ver')}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <MapPin aria-hidden="true" className="h-4 w-4 text-teal-profundo" strokeWidth={2} />
                <p className="font-bold">{area.nombre}</p>
                {!area.activo && <Chip variante="naranja">Inactiva</Chip>}
              </div>
              {area.descripcion && <p className="mt-1 text-texto-secundario">{area.descripcion}</p>}
            </div>
            {modo === 'ver' && (
              <Acciones
                activo={area.activo}
                cargando={actualizar.isPending}
                onEditar={() => setModo('editar')}
                onActivo={() => actualizar.mutate({ activo: !area.activo })}
                onEliminar={() => setModo('eliminar')}
              />
            )}
          </div>
          {modo === 'eliminar' && (
            <ConfirmarEliminar
              texto={`¿Eliminar el área ${area.nombre}? Deja de aparecer en las listas; sus inspecciones y hallazgos se conservan.`}
              boton="Eliminar área"
              cargando={eliminar.isPending}
              onConfirmar={() => eliminar.mutate()}
              onCancelar={() => setModo('ver')}
            />
          )}
        </div>
      )}
      {(actualizar.error || eliminar.error) && modo !== 'editar' && (
        <div className="mt-3">
          <Aviso tono="error">{(actualizar.error ?? eliminar.error)?.message}</Aviso>
        </div>
      )}
    </li>
  );
}
