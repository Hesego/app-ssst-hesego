'use client';

import {
  accionEstadoLabel,
  ACCION_ESTADOS_ABIERTOS,
  type AccionDto,
  type EjecucionResumenDto,
  type PanelDto,
} from '@hesego/shared';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Indicadores } from '@/components/app/indicadores';
import { ReglaColor } from '@/components/ui/brand';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { CifraHeroe } from '@/components/ui/figures';
import { Aviso } from '@/components/ui/form';
import { CabeceraNavy } from '@/components/ui/navy-hero';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatoFecha, formatoPorcentaje } from '@/lib/format';

export default function PanelPage() {
  const { user, tieneRol } = useAuth();
  const acciones = useQuery({
    queryKey: ['acciones', 'mias'],
    queryFn: () => api<AccionDto[]>('/acciones/mias'),
  });
  const enCurso = useQuery({
    queryKey: ['ejecuciones', { estado: 'EN_CURSO' }],
    queryFn: () => api<EjecucionResumenDto[]>('/ejecuciones?estado=EN_CURSO'),
    enabled: tieneRol('ADMIN', 'PROFESIONAL_SST', 'INSPECTOR'),
  });
  const supervisa = tieneRol('ADMIN', 'PROFESIONAL_SST');
  const panel = useQuery({
    queryKey: ['panel'],
    queryFn: () => api<PanelDto>('/panel'),
    enabled: supervisa,
  });
  const resumen = panel.data;

  const abiertas = (acciones.data ?? []).filter((a) => ACCION_ESTADOS_ABIERTOS.includes(a.estado));
  const vencidas = abiertas.filter((a) => a.vencida);

  return (
    <div className="flex flex-col gap-8">
      <CabeceraNavy>
        <p className="etiqueta text-sm text-navy-kicker">Hola, {user?.nombre.split(' ')[0]}</p>
        <h1 className="titular mt-2 text-4xl text-navy-texto sm:text-5xl">
          {supervisa ? 'Panel jurídico' : 'Tus pendientes'}
        </h1>
        <ReglaColor className="mt-4" />
        {supervisa && resumen ? (
          <div className="mt-8 flex flex-wrap gap-x-14 gap-y-6">
            <CifraHeroe
              valor={formatoPorcentaje(resumen.auditoriaLegal?.cumplimiento ?? null)}
              sufijo={resumen.auditoriaLegal?.cumplimiento != null ? '%' : undefined}
              etiqueta="Cumplimiento legal"
              tono="navy-texto"
              etiquetaClassName="text-navy-texto-suave"
            />
            <CifraHeroe
              valor={resumen.hallazgos.abiertos + resumen.hallazgos.enGestion}
              etiqueta="Hallazgos sin cerrar"
              tono="navy-texto"
              etiquetaClassName="text-navy-texto-suave"
            />
            <CifraHeroe
              valor={resumen.acciones.vencidas}
              etiqueta="Acciones vencidas"
              tono="navy-cifra"
              etiquetaClassName="text-navy-texto-suave"
            />
          </div>
        ) : (
          <div className="mt-8 flex flex-wrap gap-x-14 gap-y-6">
            <CifraHeroe
              valor={abiertas.length}
              etiqueta="Acciones por hacer"
              tono="navy-texto"
              etiquetaClassName="text-navy-texto-suave"
            />
            <CifraHeroe
              valor={vencidas.length}
              etiqueta="Acciones vencidas"
              tono="navy-cifra"
              etiquetaClassName="text-navy-texto-suave"
            />
            {enCurso.data && (
              <CifraHeroe
                valor={enCurso.data.length}
                etiqueta="Auditorías e inspecciones en curso"
                tono="navy-texto"
                etiquetaClassName="text-navy-texto-suave"
              />
            )}
          </div>
        )}
      </CabeceraNavy>

      {supervisa && panel.isLoading && <Cargando texto="Cargando indicadores…" />}
      {panel.error && <Aviso tono="error">{panel.error.message}</Aviso>}
      {resumen && <Indicadores panel={resumen} />}

      <section aria-labelledby="mis-acciones">
        <h2 id="mis-acciones" className="titular text-2xl">
          Mis acciones
        </h2>
        <ReglaColor className="mt-3 mb-5" ancho={110} />
        {acciones.isLoading && <Cargando />}
        {acciones.error && <Aviso tono="error">{acciones.error.message}</Aviso>}
        {acciones.data && abiertas.length === 0 && (
          <PantallaVacia titulo="No tienes acciones pendientes">
            Cuando te asignen una acción de un hallazgo, aparecerá aquí con su fecha límite.
          </PantallaVacia>
        )}
        <ul className="grid gap-4">
          {abiertas.map((a) => (
            <li key={a.id}>
              <Tarjeta acento={a.vencida ? 'danger' : 'naranja'} className="p-5 pt-6">
                <Link
                  href={`/hallazgos/${a.hallazgoId}`}
                  className="flex flex-wrap items-center gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{a.descripcion}</p>
                    <p className="mt-1 flex items-center gap-2 text-sm text-metadatos">
                      <CalendarClock aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                      Fecha límite: {formatoFecha(a.fechaLimite)}
                    </p>
                  </div>
                  {a.vencida ? (
                    <Chip variante="danger">Vencida</Chip>
                  ) : (
                    <Chip variante="naranja">
                      {a.diasParaVencer === 0 ? 'Vence hoy' : `Faltan ${a.diasParaVencer} días`}
                    </Chip>
                  )}
                  <Chip>{accionEstadoLabel[a.estado]}</Chip>
                  <ChevronRight
                    aria-hidden="true"
                    className="h-5 w-5 text-metadatos"
                    strokeWidth={2}
                  />
                </Link>
              </Tarjeta>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
