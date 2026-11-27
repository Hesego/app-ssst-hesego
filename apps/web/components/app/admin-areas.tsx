'use client';

import type { AreaDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { AreaTexto, Aviso, Campo, Entrada } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api, errorDeCampo } from '@/lib/api';

interface ValoresArea {
  nombre: string;
  sede: string;
  descripcion: string;
}

function useInvalidarAreas() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ['areas'] });
}

const cuerpo = (v: ValoresArea) => ({
  nombre: v.nombre,
  sede: v.sede || null,
  descripcion: v.descripcion || null,
});

export function AdminAreas() {
  const [creando, setCreando] = useState(false);
  const invalidar = useInvalidarAreas();
  const areas = useQuery({
    queryKey: ['areas', 'todas'],
    queryFn: () => api<AreaDto[]>('/areas?incluirInactivos=true'),
  });
  const crear = useMutation({
    mutationFn: (v: ValoresArea) => api<AreaDto>('/areas', { method: 'POST', body: cuerpo(v) }),
    onSuccess: () => {
      invalidar();
      setCreando(false);
    },
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-secundario">
          Las áreas y sedes organizan las inspecciones, los hallazgos y las fotos.
        </p>
        {!creando && (
          <Boton
            icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => setCreando(true)}
          >
            Crear área o sede
          </Boton>
        )}
      </div>
      {creando && (
        <Tarjeta acento="naranja" className="p-5 pt-6">
          <p className="titular text-xl">Nueva área o sede</p>
          <FormularioArea
            inicial={{ nombre: '', sede: '', descripcion: '' }}
            error={crear.error}
            cargando={crear.isPending}
            textoBoton="Crear área o sede"
            onGuardar={(v) => crear.mutate(v)}
            onCancelar={() => setCreando(false)}
          />
        </Tarjeta>
      )}
      {areas.isLoading && <Cargando texto="Cargando áreas…" />}
      {areas.error && <Aviso tono="error">{areas.error.message}</Aviso>}
      {areas.data?.length === 0 && !creando && (
        <PantallaVacia titulo="Aún no hay áreas ni sedes">
          Crea la primera para poder iniciar inspecciones en campo.
        </PantallaVacia>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {areas.data?.map((a) => (
          <FilaArea key={`${a.id}-${a.activo}`} area={a} />
        ))}
      </ul>
    </div>
  );
}

function FormularioArea({
  inicial,
  error,
  cargando,
  textoBoton,
  onGuardar,
  onCancelar,
}: {
  inicial: ValoresArea;
  error: unknown;
  cargando: boolean;
  textoBoton: string;
  onGuardar: (v: ValoresArea) => void;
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
      <Campo etiqueta="Sede (opcional)" error={err('sede')}>
        {(p) => (
          <Entrada
            {...p}
            value={v.sede}
            onChange={(e) => setV((s) => ({ ...s, sede: e.target.value }))}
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
      {error instanceof Error && !err('nombre') && !err('sede') && !err('descripcion') && (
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

function FilaArea({ area }: { area: AreaDto }) {
  const invalidar = useInvalidarAreas();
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
    <li>
      <Tarjeta acento={area.activo ? 'teal' : 'ninguno'} className="h-full p-5 pt-6">
        {modo === 'editar' ? (
          <FormularioArea
            inicial={{
              nombre: area.nombre,
              sede: area.sede ?? '',
              descripcion: area.descripcion ?? '',
            }}
            error={actualizar.error}
            cargando={actualizar.isPending}
            textoBoton="Guardar cambios"
            onGuardar={(v) => actualizar.mutate(cuerpo(v))}
            onCancelar={() => setModo('ver')}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <MapPin aria-hidden="true" className="h-4 w-4 text-teal-profundo" strokeWidth={2} />
              <p className="font-bold">{area.nombre}</p>
              {!area.activo && <Chip variante="naranja">Inactiva</Chip>}
            </div>
            {area.sede && <p className="mt-1 text-sm text-metadatos">Sede: {area.sede}</p>}
            {area.descripcion && <p className="mt-2 text-texto-secundario">{area.descripcion}</p>}
            {modo === 'eliminar' ? (
              <div className="mt-4 flex flex-col gap-3 border-t-[1.5px] border-linea pt-4">
                <p>
                  ¿Eliminar {area.nombre}? Deja de aparecer en las listas; sus inspecciones y
                  hallazgos se conservan.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Boton
                    variante="peligro"
                    cargando={eliminar.isPending}
                    onClick={() => eliminar.mutate()}
                  >
                    Eliminar área
                  </Boton>
                  <Boton variante="fantasma" onClick={() => setModo('ver')}>
                    Cancelar
                  </Boton>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <Boton
                  variante="secundario"
                  icono={<Pencil aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                  onClick={() => setModo('editar')}
                >
                  Editar
                </Boton>
                <Boton
                  variante="fantasma"
                  cargando={actualizar.isPending}
                  onClick={() => actualizar.mutate({ activo: !area.activo })}
                >
                  {area.activo ? 'Desactivar' : 'Activar'}
                </Boton>
                <Boton
                  variante="fantasma"
                  icono={<Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                  onClick={() => setModo('eliminar')}
                >
                  Eliminar
                </Boton>
              </div>
            )}
          </>
        )}
        {(actualizar.error || eliminar.error) && modo !== 'editar' && (
          <div className="mt-3">
            <Aviso tono="error">{(actualizar.error ?? eliminar.error)?.message}</Aviso>
          </div>
        )}
      </Tarjeta>
    </li>
  );
}
