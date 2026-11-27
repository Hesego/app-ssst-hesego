'use client';

import {
  hallazgoEstadoLabel,
  tipoFormatoLabel,
  type AreaDto,
  type HallazgoEstado,
  type HallazgoListItem,
  type TipoFormato,
} from '@hesego/shared';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EstadoAccion, EstadoHallazgo, PlazoAccion } from '@/components/app/estados';
import { TituloPagina } from '@/components/ui/brand';
import { Tarjeta } from '@/components/ui/card';
import { CifraApoyo } from '@/components/ui/figures';
import { Aviso, Campo, Entrada, Selector } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatoFecha } from '@/lib/format';
import {
  FILTROS_INICIALES,
  filtrarHallazgos,
  queryHallazgos,
  type FiltrosHallazgos,
} from '@/lib/hallazgos';

const ESTADOS: (HallazgoEstado | '')[] = ['', 'ABIERTO', 'EN_GESTION', 'CERRADO'];

export default function HallazgosPage() {
  const { tieneRol } = useAuth();
  const [filtros, setFiltros] = useState<FiltrosHallazgos>(FILTROS_INICIALES);
  const set = <K extends keyof FiltrosHallazgos>(k: K, v: FiltrosHallazgos[K]) =>
    setFiltros((f) => ({ ...f, [k]: v }));

  const query = useQuery({
    queryKey: ['hallazgos', queryHallazgos(filtros)],
    queryFn: () => api<HallazgoListItem[]>(`/hallazgos${queryHallazgos(filtros)}`),
  });
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api<AreaDto[]>('/areas') });

  const lista = filtrarHallazgos(query.data ?? [], filtros);
  const abiertos = lista.filter((h) => h.estado !== 'CERRADO').length;
  const vencidos = lista.filter((h) => h.accionActual?.vencida).length;
  const sinAccion = lista.filter((h) => h.estado === 'ABIERTO').length;
  const hayFiltros = JSON.stringify(filtros) !== JSON.stringify(FILTROS_INICIALES);

  return (
    <>
      <TituloPagina kicker="Tabla unificada" titulo="Hallazgos">
        {tieneRol('RESPONSABLE')
          ? 'Aquí ves los hallazgos que tienen acciones a tu cargo.'
          : 'Cada “NO” de una auditoría legal o de una inspección aparece aquí con su plan de acción.'}
      </TituloPagina>

      <div className="flex flex-col gap-6">
        <div
          role="group"
          aria-label="Filtrar por estado"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {ESTADOS.map((e) => (
            <button
              key={e || 'todos'}
              type="button"
              aria-pressed={filtros.estado === e}
              onClick={() => set('estado', e)}
              className={cn(
                'etiqueta min-h-11 shrink-0 rounded-full border-[1.5px] px-4 text-sm',
                filtros.estado === e
                  ? 'border-teal-profundo bg-teal-profundo text-blanco'
                  : 'border-linea bg-blanco text-texto-secundario hover:border-teal-profundo',
              )}
            >
              {e ? hallazgoEstadoLabel[e] : 'Todos'}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end">
          <Campo etiqueta="Buscar">
            {(p) => (
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-metadatos"
                  strokeWidth={2}
                />
                <Entrada
                  {...p}
                  type="search"
                  className="pl-10"
                  placeholder="Código, requisito, área o responsable"
                  value={filtros.texto}
                  onChange={(e) => set('texto', e.target.value)}
                />
              </div>
            )}
          </Campo>
          <Campo etiqueta="Origen">
            {(p) => (
              <Selector
                {...p}
                value={filtros.tipoFormato}
                onChange={(e) => set('tipoFormato', e.target.value as TipoFormato | '')}
              >
                <option value="">Auditorías e inspecciones</option>
                <option value="AUDITORIA_LEGAL">{tipoFormatoLabel.AUDITORIA_LEGAL}</option>
                <option value="INSPECCION">{tipoFormatoLabel.INSPECCION}</option>
              </Selector>
            )}
          </Campo>
          <Campo etiqueta="Área o sede">
            {(p) => (
              <Selector
                {...p}
                value={filtros.areaId}
                onChange={(e) => set('areaId', e.target.value)}
              >
                <option value="">Todas</option>
                {areas.data?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-ink">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[var(--color-teal-profundo)]"
              checked={filtros.soloVencidos}
              onChange={(e) => set('soloVencidos', e.target.checked)}
            />
            Solo con acción vencida
          </label>
        </div>

        {query.data && (
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <CifraApoyo valor={lista.length} etiqueta="Hallazgos" />
            <CifraApoyo valor={abiertos} etiqueta="Sin cerrar" />
            <CifraApoyo valor={sinAccion} etiqueta="Sin acción asignada" />
            <CifraApoyo valor={vencidos} etiqueta="Con acción vencida" />
          </div>
        )}

        {query.isLoading && <Cargando texto="Cargando hallazgos…" />}
        {query.error && <Aviso tono="error">{query.error.message}</Aviso>}
        {query.data && lista.length === 0 && (
          <PantallaVacia
            titulo={hayFiltros ? 'Ningún hallazgo coincide' : 'Todavía no hay hallazgos'}
            accion={
              hayFiltros ? (
                <button
                  type="button"
                  className="etiqueta text-sm text-teal-profundo underline"
                  onClick={() => setFiltros(FILTROS_INICIALES)}
                >
                  Quitar filtros
                </button>
              ) : undefined
            }
          >
            {hayFiltros
              ? 'Prueba con otro estado, área o texto de búsqueda.'
              : 'Cuando respondas “NO” en una auditoría legal o en una inspección, el hallazgo aparecerá aquí.'}
          </PantallaVacia>
        )}

        {lista.length > 0 && (
          <>
            {/* Desktop: table */}
            <div className="hidden overflow-x-auto rounded-[var(--radius-tarjeta)] border-[1.5px] border-linea bg-blanco lg:block">
              <table className="w-full text-left">
                <caption className="sr-only">Hallazgos</caption>
                <thead className="border-b-[1.5px] border-linea bg-papel">
                  <tr className="etiqueta text-xs text-texto-secundario">
                    <th scope="col" className="px-4 py-3">
                      Hallazgo
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Requisito o condición
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Área
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Acción actual
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((h) => (
                    <tr
                      key={h.id}
                      className="border-b-[1.5px] border-linea align-top last:border-b-0 hover:bg-papel/60"
                    >
                      <td className="px-4 py-4">
                        <Link
                          href={`/hallazgos/${h.id}`}
                          className="cifra text-xl text-teal-profundo underline-offset-4 hover:underline"
                        >
                          {h.codigo}
                        </Link>
                        <p className="mt-1 text-sm text-metadatos">
                          {h.ejecucion.codigo} · {formatoFecha(h.ejecucion.fecha)}
                        </p>
                      </td>
                      <td className="max-w-md px-4 py-4">
                        <p className="etiqueta text-xs text-texto-secundario">{h.item.clave}</p>
                        <p className="mt-1 line-clamp-2">{h.descripcion}</p>
                      </td>
                      <td className="px-4 py-4 text-texto-secundario">
                        {h.area?.nombre ?? 'Toda la empresa'}
                      </td>
                      <td className="px-4 py-4">
                        {h.accionActual ? (
                          <div className="flex flex-col items-start gap-1.5">
                            <span className="text-sm">{h.accionActual.responsable.nombre}</span>
                            <span className="flex items-center gap-1.5 text-sm text-metadatos">
                              <CalendarClock
                                aria-hidden="true"
                                className="h-4 w-4"
                                strokeWidth={2}
                              />
                              {formatoFecha(h.accionActual.fechaLimite)}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <EstadoAccion estado={h.accionActual.estado} />
                              {h.estado !== 'CERRADO' && <PlazoAccion accion={h.accionActual} />}
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-metadatos">Sin acción asignada</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <EstadoHallazgo estado={h.estado} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phones and tablets: cards */}
            <ul className="grid gap-4 lg:hidden">
              {lista.map((h) => (
                <li key={h.id}>
                  <Tarjeta
                    acento={
                      h.accionActual?.vencida
                        ? 'danger'
                        : h.estado === 'CERRADO'
                          ? 'verde'
                          : h.estado === 'ABIERTO'
                            ? 'naranja'
                            : 'teal'
                    }
                    className="p-5 pt-6"
                  >
                    <Link href={`/hallazgos/${h.id}`} className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="cifra text-2xl text-teal-profundo">{h.codigo}</span>
                          <EstadoHallazgo estado={h.estado} />
                        </div>
                        <p className="mt-2 font-bold">{h.descripcion}</p>
                        <p className="mt-1 text-sm text-metadatos">
                          {h.item.clave} · {h.area?.nombre ?? 'Toda la empresa'} ·{' '}
                          {h.ejecucion.codigo}
                        </p>
                        {h.accionActual && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="text-sm">{h.accionActual.responsable.nombre}</span>
                            <EstadoAccion estado={h.accionActual.estado} />
                            {h.estado !== 'CERRADO' && <PlazoAccion accion={h.accionActual} />}
                          </div>
                        )}
                      </div>
                      <ChevronRight
                        aria-hidden="true"
                        className="mt-1 h-5 w-5 shrink-0 text-metadatos"
                        strokeWidth={2}
                      />
                    </Link>
                  </Tarjeta>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
