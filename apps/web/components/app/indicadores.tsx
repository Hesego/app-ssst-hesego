'use client';

import { tipoFormatoLabel, type PanelDto, type TipoFormato } from '@hesego/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ReglaColor } from '@/components/ui/brand';
import { Tarjeta } from '@/components/ui/card';
import { BarraProgreso, CifraApoyo } from '@/components/ui/figures';
import { formatoFecha, formatoPorcentaje } from '@/lib/format';
import { textoUbicacion } from '@/lib/ubicacion';

function Seccion({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="titular text-2xl">
        {titulo}
      </h2>
      <ReglaColor className="mt-3 mb-5" ancho={110} />
      {children}
    </section>
  );
}

/** One labelled compliance bar: name, % and the teal → orange bar. */
function FilaCumplimiento({
  nombre,
  detalle,
  cumplimiento,
}: {
  nombre: string;
  detalle: string;
  cumplimiento: number | null;
}) {
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-bold leading-snug">{nombre}</span>
        <span className="cifra shrink-0 text-2xl text-ink">
          {formatoPorcentaje(cumplimiento)}
          {cumplimiento !== null && <span className="text-base">%</span>}
        </span>
      </div>
      <BarraProgreso valor={cumplimiento ?? 0} etiqueta={`Cumplimiento de ${nombre}`} />
      <span className="text-sm text-metadatos">{detalle}</span>
    </li>
  );
}

/** Dashboard for SST: compliance by block, site and area, findings and overdue actions per person. */
export function Indicadores({ panel }: { panel: PanelDto }) {
  const { auditoriaLegal, areas, hallazgos, acciones } = panel;
  const tipos: TipoFormato[] = ['AUDITORIA_LEGAL', 'INSPECCION'];

  return (
    <div className="grid gap-10 xl:grid-cols-2">
      <Seccion id="cumplimiento-bloques" titulo="Cumplimiento legal por bloque">
        {auditoriaLegal ? (
          <Tarjeta className="p-5 pt-6">
            <p className="text-sm text-metadatos">
              <Link
                href={`/auditorias/${auditoriaLegal.ejecucion.id}`}
                className="font-bold text-teal-profundo underline"
              >
                {auditoriaLegal.ejecucion.codigo}
              </Link>{' '}
              · {formatoFecha(auditoriaLegal.ejecucion.fecha)} ·{' '}
              {auditoriaLegal.ejecucion.estado === 'EN_CURSO' ? 'En curso' : 'Finalizada'}
            </p>
            {auditoriaLegal.bloques.length === 0 ? (
              <p className="mt-4 text-texto-secundario">
                La auditoría todavía no tiene requisitos respondidos.
              </p>
            ) : (
              <ul className="mt-5 flex flex-col gap-5">
                {auditoriaLegal.bloques.map((b) => (
                  <FilaCumplimiento
                    key={b.clave}
                    nombre={b.titulo}
                    cumplimiento={b.cumplimiento}
                    detalle={`${b.si} SI · ${b.no} NO · ${b.na} N/A${
                      b.cumplimientoInicial !== b.cumplimiento
                        ? ` · al auditar: ${formatoPorcentaje(b.cumplimientoInicial)} %`
                        : ''
                    }`}
                  />
                ))}
              </ul>
            )}
          </Tarjeta>
        ) : (
          <p className="text-texto-secundario">
            Cuando inicies la primera auditoría legal verás aquí el cumplimiento de cada bloque.
          </p>
        )}
      </Seccion>

      <Seccion id="cumplimiento-areas" titulo="Cumplimiento por sede y área">
        {areas.length > 0 ? (
          <Tarjeta className="p-5 pt-6">
            <p className="text-sm text-metadatos">
              Inspecciones de los últimos {panel.diasInspecciones} días. Primero las sedes y áreas
              con menor cumplimiento.
            </p>
            <ul className="mt-5 flex flex-col gap-5">
              {areas.map((a) => (
                <FilaCumplimiento
                  key={`${a.sede.id}:${a.area?.id ?? ''}`}
                  nombre={
                    a.area ? textoUbicacion(a.sede, a.area) : `${a.sede.nombre} · Toda la sede`
                  }
                  cumplimiento={a.cumplimiento}
                  detalle={`${a.inspecciones} ${a.inspecciones === 1 ? 'inspección' : 'inspecciones'} · última el ${formatoFecha(a.ultimaFecha)} · ${a.no} NO`}
                />
              ))}
            </ul>
          </Tarjeta>
        ) : (
          <p className="text-texto-secundario">
            Aún no hay inspecciones en los últimos {panel.diasInspecciones} días.
          </p>
        )}
      </Seccion>

      <Seccion id="hallazgos-estado" titulo="Hallazgos abiertos y cerrados">
        <Tarjeta acento="naranja" className="flex flex-col gap-6 p-5 pt-6">
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <CifraApoyo valor={hallazgos.abiertos} etiqueta="Sin acción" />
            <CifraApoyo valor={hallazgos.enGestion} etiqueta="En gestión" />
            <CifraApoyo valor={hallazgos.cerrados} etiqueta="Cerrados" />
          </div>
          <ul className="flex flex-col gap-5">
            {tipos.map((t) => {
              const { sinCerrar, cerrados } = hallazgos.porTipo[t];
              const total = sinCerrar + cerrados;
              return (
                <FilaCumplimiento
                  key={t}
                  nombre={tipoFormatoLabel[t]}
                  cumplimiento={total ? Math.round((cerrados / total) * 1000) / 10 : null}
                  detalle={`${cerrados} cerrados de ${total} · ${sinCerrar} sin cerrar`}
                />
              );
            })}
          </ul>
          <Link href="/hallazgos" className="etiqueta text-sm text-teal-profundo underline">
            Ver la tabla de hallazgos
          </Link>
        </Tarjeta>
      </Seccion>

      <Seccion id="vencidas-responsable" titulo="Acciones vencidas por responsable">
        <Tarjeta acento="naranja" className="flex flex-col gap-5 p-5 pt-6">
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            <CifraApoyo valor={acciones.abiertas} etiqueta="Abiertas" />
            <CifraApoyo valor={acciones.porVencer} etiqueta="Por vencer" />
            <CifraApoyo valor={acciones.ejecutadasATiempo} etiqueta="Ejecutadas a tiempo" />
            <CifraApoyo valor={acciones.ejecutadasTarde} etiqueta="Fuera de plazo" />
          </div>
          {acciones.porResponsable.length === 0 ? (
            <p className="text-texto-secundario">No hay acciones abiertas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <caption className="sr-only">Acciones abiertas por responsable</caption>
                <thead>
                  <tr className="etiqueta border-b-[1.5px] border-linea text-xs text-texto-secundario">
                    <th scope="col" className="py-2 pr-4">
                      Responsable
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right">
                      Vencidas
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right">
                      Por vencer
                    </th>
                    <th scope="col" className="py-2 text-right">
                      Abiertas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {acciones.porResponsable.map((f) => (
                    <tr
                      key={f.responsable.id}
                      className="border-b-[1.5px] border-linea last:border-0"
                    >
                      <td className="py-3 pr-4">{f.responsable.nombre}</td>
                      <td
                        className={`cifra py-3 pr-4 text-right text-xl ${f.vencidas > 0 ? 'text-danger' : 'text-ink'}`}
                      >
                        {f.vencidas}
                      </td>
                      <td className="cifra py-3 pr-4 text-right text-xl text-ink">{f.porVencer}</td>
                      <td className="cifra py-3 text-right text-xl text-ink">{f.abiertas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      </Seccion>
    </div>
  );
}
