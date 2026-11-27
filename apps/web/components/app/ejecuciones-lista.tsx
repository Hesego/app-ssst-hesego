'use client';

import {
  ejecucionEstadoLabel,
  type AreaDto,
  type EjecucionDetalleDto,
  type EjecucionResumenDto,
  type FormatoDto,
  type TipoFormato,
} from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { BarraProgreso } from '@/components/ui/figures';
import { AreaTexto, Aviso, Campo, Selector } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api, ApiError, errorDeCampo } from '@/lib/api';
import { formatoFecha, formatoPorcentaje } from '@/lib/format';

const TEXTOS: Record<
  TipoFormato,
  { crear: string; vacio: string; vacioTexto: string; ruta: string; requiereArea: boolean }
> = {
  AUDITORIA_LEGAL: {
    crear: 'Crear auditoría',
    vacio: 'Aún no hay auditorías legales',
    vacioTexto:
      'Crea la primera para revisar el cumplimiento de los requisitos legales del SG-SST.',
    ruta: '/auditorias',
    requiereArea: false,
  },
  INSPECCION: {
    crear: 'Crear inspección',
    vacio: 'Aún no hay inspecciones',
    vacioTexto: 'Crea la primera para tu área.',
    ruta: '/inspecciones',
    requiereArea: true,
  },
};

/** List of executions of one type, with the form to start a new one. */
export function EjecucionesLista({ tipo, puedeCrear }: { tipo: TipoFormato; puedeCrear: boolean }) {
  const textos = TEXTOS[tipo];
  const [creando, setCreando] = useState(false);
  const lista = useQuery({
    queryKey: ['ejecuciones', { tipo }],
    queryFn: () => api<EjecucionResumenDto[]>(`/ejecuciones?tipo=${tipo}`),
  });

  return (
    <div className="flex flex-col gap-6">
      {puedeCrear && !creando && (
        <div>
          <Boton
            icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => setCreando(true)}
          >
            {textos.crear}
          </Boton>
        </div>
      )}
      {creando && <FormularioCrear tipo={tipo} onCancelar={() => setCreando(false)} />}

      {lista.isLoading && <Cargando />}
      {lista.error && <Aviso tono="error">{lista.error.message}</Aviso>}
      {lista.data?.length === 0 && !creando && (
        <PantallaVacia
          titulo={textos.vacio}
          accion={
            puedeCrear && (
              <Boton
                icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                onClick={() => setCreando(true)}
              >
                {textos.crear}
              </Boton>
            )
          }
        >
          {textos.vacioTexto}
        </PantallaVacia>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {lista.data?.map((e) => {
          const avance =
            e.progreso.total === 0 ? 0 : (e.progreso.respondidos / e.progreso.total) * 100;
          return (
            <li key={e.id}>
              <Link
                href={`${textos.ruta}/${e.id}`}
                className="block h-full rounded-[var(--radius-tarjeta)]"
              >
                <Tarjeta
                  acento={e.estado === 'FINALIZADA' ? 'verde' : 'teal'}
                  className="flex h-full flex-col gap-4 p-5 pt-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="etiqueta text-xs text-metadatos">
                        {e.codigo} · {formatoFecha(e.fecha)}
                      </p>
                      <p className="mt-1 font-bold">{e.area?.nombre ?? e.formato.nombre}</p>
                      <p className="text-sm text-metadatos">
                        {e.formato.codigo} · versión {e.version.version} · {e.responsable.nombre}
                      </p>
                    </div>
                    <Chip variante={e.estado === 'FINALIZADA' ? 'verde' : 'neutro'}>
                      {ejecucionEstadoLabel[e.estado]}
                    </Chip>
                  </div>
                  <div className="mt-auto">
                    <div className="mb-2 flex justify-between text-sm text-texto-secundario">
                      <span>
                        {e.progreso.respondidos} de {e.progreso.total} criterios
                      </span>
                      <span>
                        Cumplimiento {formatoPorcentaje(e.progreso.cumplimiento)}
                        {e.progreso.cumplimiento !== null && ' %'}
                      </span>
                    </div>
                    <BarraProgreso valor={avance} etiqueta={`Avance de ${e.codigo}`} />
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className={e.hallazgos > 0 ? 'font-bold text-danger' : 'text-metadatos'}>
                      {e.hallazgos === 1 ? '1 hallazgo' : `${e.hallazgos} hallazgos`}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="h-5 w-5 text-metadatos"
                      strokeWidth={2}
                    />
                  </div>
                </Tarjeta>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FormularioCrear({ tipo, onCancelar }: { tipo: TipoFormato; onCancelar: () => void }) {
  const textos = TEXTOS[tipo];
  const router = useRouter();
  const queryClient = useQueryClient();
  const formatos = useQuery({
    queryKey: ['catalogo', 'formatos'],
    queryFn: () => api<FormatoDto[]>('/catalogo/formatos'),
  });
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api<AreaDto[]>('/areas') });
  const disponibles = (formatos.data ?? []).filter(
    (f) => f.tipo === tipo && f.versiones.some((v) => v.estado === 'VIGENTE'),
  );

  const [formatoId, setFormatoId] = useState('');
  const [areaId, setAreaId] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const formatoElegido = formatoId || disponibles[0]?.id || '';

  const crear = useMutation({
    mutationFn: () =>
      api<EjecucionDetalleDto>('/ejecuciones', {
        method: 'POST',
        body: {
          formatoId: formatoElegido,
          areaId: areaId || null,
          observaciones: observaciones || null,
        },
      }),
    onSuccess: (ejecucion) => {
      void queryClient.invalidateQueries({ queryKey: ['ejecuciones'] });
      router.push(`${textos.ruta}/${ejecucion.id}`);
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    crear.mutate();
  }

  return (
    <Tarjeta acento="naranja" className="p-5 pt-7 sm:p-7">
      <h2 className="titular text-2xl">{textos.crear}</h2>
      <form onSubmit={onSubmit} className="mt-5 grid gap-5 md:grid-cols-2">
        {formatos.isLoading && <Cargando />}
        {formatos.data && disponibles.length === 0 && (
          <div className="md:col-span-2">
            <Aviso tono="error">
              No hay una versión vigente de esta lista de chequeo. Publica una desde “Listas de
              chequeo” antes de empezar.
            </Aviso>
          </div>
        )}
        {disponibles.length > 1 && (
          <Campo etiqueta="Formato">
            {(props) => (
              <Selector
                {...props}
                value={formatoElegido}
                onChange={(e) => setFormatoId(e.target.value)}
              >
                {disponibles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.codigo} · {f.nombre}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
        )}
        <Campo
          etiqueta={textos.requiereArea ? 'Área o sede a inspeccionar' : 'Área o sede (opcional)'}
          error={
            errorDeCampo(crear.error, 'areaId') ??
            (crear.error instanceof ApiError && crear.error.status === 400
              ? crear.error.message
              : undefined)
          }
        >
          {(props) => (
            <Selector
              {...props}
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              required={textos.requiereArea}
            >
              <option value="">
                {textos.requiereArea ? 'Elige el área o sede' : 'Toda la empresa'}
              </option>
              {areas.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                  {a.sede ? ` · ${a.sede}` : ''}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        <Campo etiqueta="Observaciones (opcional)" className="md:col-span-2">
          {(props) => (
            <AreaTexto
              {...props}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
            />
          )}
        </Campo>
        {crear.error && !(crear.error instanceof ApiError && crear.error.status === 400) && (
          <div className="md:col-span-2">
            <Aviso tono="error">{crear.error.message}</Aviso>
          </div>
        )}
        <div className="flex flex-wrap gap-3 md:col-span-2">
          <Boton type="submit" cargando={crear.isPending} disabled={!formatoElegido}>
            {textos.crear}
          </Boton>
          <Boton type="button" variante="fantasma" onClick={onCancelar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
