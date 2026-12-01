'use client';

import {
  AGRUPACIONES,
  agrupacionLabel,
  etiquetaPeriodo,
  tipoFormatoLabel,
  type AreaDto,
  type SedeDto,
  type ReporteDto,
  type ReporteFiltros,
  type TipoFormato,
  type UserDto,
} from '@hesego/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { CamposUbicacion } from '@/components/app/campos-ubicacion';
import {
  COLOR,
  GraficaBarras,
  GraficaLineasPorcentaje,
  pct,
  TablaDatos,
  type Serie,
} from '@/components/app/graficas';
import { Logo, ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { BarraProgreso, CifraApoyo, CifraHeroe } from '@/components/ui/figures';
import { Aviso, Campo, Entrada, Selector } from '@/components/ui/form';
import { CabeceraNavy } from '@/components/ui/navy-hero';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api, descargar } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatoFecha, formatoFechaHora, formatoPorcentaje, hoyColombia } from '@/lib/format';
import { queryReporte, rangoRapido, RANGOS_RAPIDOS, type RangoRapido } from '@/lib/reportes';
import { textoUbicacion } from '@/lib/ubicacion';

function Seccion({
  id,
  titulo,
  descripcion,
  children,
}: {
  id: string;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="break-inside-avoid">
      <h2 id={id} className="titular text-2xl">
        {titulo}
      </h2>
      <ReglaColor className="mt-3 mb-3" ancho={110} />
      {descripcion && <p className="mb-4 text-texto-secundario">{descripcion}</p>}
      <Tarjeta className="flex flex-col gap-4 p-5 pt-6">{children}</Tarjeta>
    </section>
  );
}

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

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export default function ReportesPage() {
  const { tieneRol } = useAuth();
  const supervisa = tieneRol('ADMIN', 'PROFESIONAL_SST');

  const [rango, setRango] = useState<RangoRapido | null>('ESTE_ANIO');
  const [filtros, setFiltros] = useState<ReporteFiltros>(() =>
    rangoRapido('ESTE_ANIO', hoyColombia()),
  );
  const [descargando, setDescargando] = useState(false);
  const [errorDescarga, setErrorDescarga] = useState<string | null>(null);

  const fechasValidas = Boolean(filtros.desde && filtros.hasta && filtros.desde <= filtros.hasta);
  const query = queryReporte(filtros);

  const reporte = useQuery({
    queryKey: ['reporte', query],
    queryFn: () => api<ReporteDto>(`/reportes?${query}`),
    enabled: supervisa && fechasValidas,
    placeholderData: keepPreviousData,
  });
  const sedes = useQuery({
    queryKey: ['sedes'],
    queryFn: () => api<SedeDto[]>('/sedes'),
    enabled: supervisa,
  });
  const areas = useQuery({
    queryKey: ['areas', 'sede', filtros.sedeId ?? ''],
    queryFn: () => api<AreaDto[]>(`/areas?sedeId=${encodeURIComponent(filtros.sedeId ?? '')}`),
    enabled: supervisa && Boolean(filtros.sedeId),
  });
  const usuarios = useQuery({
    queryKey: ['usuarios'],
    queryFn: () => api<UserDto[]>('/users'),
    enabled: supervisa,
  });

  const cambiar = (cambio: Partial<ReporteFiltros>) => {
    setFiltros((f) => ({ ...f, ...cambio }));
  };
  const elegirRango = (r: RangoRapido) => {
    setRango(r);
    cambiar(rangoRapido(r, hoyColombia()));
  };

  const r = reporte.data;
  const datos = useMemo(
    () =>
      (r?.series ?? []).map((s) => ({
        ...s,
        etiqueta: etiquetaPeriodo(s.periodo, r!.filtros.agrupacion),
      })),
    [r],
  );
  type Fila = (typeof datos)[number];

  const nombreSede = sedes.data?.find((s) => s.id === filtros.sedeId)?.nombre;
  const nombreArea = areas.data?.find((a) => a.id === filtros.areaId)?.nombre;
  const nombreResponsable = usuarios.data?.find((u) => u.id === filtros.responsableId)?.nombre;

  if (!supervisa) {
    return (
      <PantallaVacia titulo="Reportes solo para SST">
        Los reportes los consultan el administrador y los profesionales SST. Si necesitas uno,
        pídeselo a tu profesional SST.
      </PantallaVacia>
    );
  }

  const descargarExcel = async () => {
    setErrorDescarga(null);
    setDescargando(true);
    try {
      await descargar(
        `/reportes/excel?${query}`,
        `reporte-sst_${filtros.desde}_${filtros.hasta}.xlsx`,
      );
    } catch (e) {
      setErrorDescarga(e instanceof Error ? e.message : 'No pudimos descargar el Excel.');
    } finally {
      setDescargando(false);
    }
  };

  const tipos: TipoFormato[] = filtros.tipoFormato
    ? [filtros.tipoFormato]
    : ['AUDITORIA_LEGAL', 'INSPECCION'];
  const seriesCumplimiento: Serie<Fila>[] = [
    ...(tipos.includes('AUDITORIA_LEGAL')
      ? [
          {
            clave: 'cumplimientoAuditoria' as const,
            nombre: 'Auditoría legal',
            color: COLOR.tealVivo,
          },
        ]
      : []),
    ...(tipos.includes('INSPECCION')
      ? [{ clave: 'cumplimientoInspeccion' as const, nombre: 'Inspecciones', color: COLOR.naranja }]
      : []),
  ];
  const sinDatos =
    r &&
    r.resumen.auditorias +
      r.resumen.inspecciones +
      r.resumen.hallazgosCreados +
      r.resumen.hallazgosCerrados +
      r.resumen.accionesEjecutadas +
      r.resumen.accionesVencidas ===
      0;

  const resumenFiltros = [
    `${formatoFecha(filtros.desde)} a ${formatoFecha(filtros.hasta)}`,
    agrupacionLabel[filtros.agrupacion],
    nombreSede ?? 'Todas las sedes',
    nombreArea ?? 'Todas las áreas',
    filtros.tipoFormato ? tipoFormatoLabel[filtros.tipoFormato] : 'Auditorías e inspecciones',
    nombreResponsable ?? 'Todos los responsables',
  ].join(' · ');

  return (
    <div className="flex flex-col gap-8">
      {/* Print-only header (PDF): logo, title and the filters used. */}
      <div className="hidden items-center gap-4 print:flex">
        <Logo alto={80} />
        <div>
          <p className="titular text-3xl">Reporte SST</p>
          <p className="text-sm text-texto-secundario">{resumenFiltros}</p>
          {r && (
            <p className="text-sm text-metadatos">Generado el {formatoFechaHora(r.generadoAt)}</p>
          )}
        </div>
      </div>

      <CabeceraNavy className="print:hidden">
        <p className="etiqueta text-sm text-navy-kicker">Reportes</p>
        <h1 className="titular mt-2 text-4xl text-navy-texto sm:text-5xl">Indicadores SST</h1>
        <ReglaColor className="mt-4" />
        <p className="mt-4 max-w-4xl text-navy-texto-suave">{resumenFiltros}</p>
        {r && (
          <div className="mt-8 flex flex-wrap gap-x-14 gap-y-6">
            <CifraHeroe
              valor={formatoPorcentaje(r.resumen.cumplimiento)}
              sufijo={r.resumen.cumplimiento !== null ? '%' : undefined}
              etiqueta="Cumplimiento del periodo"
              tono="navy-texto"
              etiquetaClassName="text-navy-texto-suave"
            />
            <CifraHeroe
              valor={`${r.resumen.hallazgosCerrados}/${r.resumen.hallazgosCreados}`}
              etiqueta="Hallazgos cerrados / creados"
              tono="navy-texto"
              etiquetaClassName="text-navy-texto-suave"
            />
            <CifraHeroe
              valor={formatoPorcentaje(r.resumen.porcentajeATiempo)}
              sufijo={r.resumen.porcentajeATiempo !== null ? '%' : undefined}
              etiqueta="Acciones a tiempo"
              tono="navy-cifra"
              etiquetaClassName="text-navy-texto-suave"
            />
          </div>
        )}
      </CabeceraNavy>

      {/* Filters: one row of quick ranges, then dates, grouping and dimensions. */}
      <Tarjeta acento="naranja" className="flex flex-col gap-5 p-5 pt-6 print:hidden">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Rangos rápidos">
          {RANGOS_RAPIDOS.map((op) => (
            <button
              key={op.valor}
              type="button"
              aria-pressed={rango === op.valor}
              onClick={() => elegirRango(op.valor)}
              className={cn(
                'etiqueta min-h-11 rounded-full border-[1.5px] px-4 text-xs',
                rango === op.valor
                  ? 'border-teal-profundo bg-teal-profundo text-blanco'
                  : 'border-linea bg-blanco text-texto-secundario hover:border-teal-profundo',
              )}
            >
              {op.etiqueta}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Campo etiqueta="Desde">
            {(p) => (
              <Entrada
                {...p}
                type="date"
                value={filtros.desde}
                max={filtros.hasta}
                onChange={(e) => {
                  setRango(null);
                  cambiar({ desde: e.target.value });
                }}
              />
            )}
          </Campo>
          <Campo
            etiqueta="Hasta"
            error={
              filtros.desde && filtros.hasta && filtros.desde > filtros.hasta
                ? 'Debe ser igual o posterior a la fecha inicial.'
                : undefined
            }
          >
            {(p) => (
              <Entrada
                {...p}
                type="date"
                value={filtros.hasta}
                min={filtros.desde}
                onChange={(e) => {
                  setRango(null);
                  cambiar({ hasta: e.target.value });
                }}
              />
            )}
          </Campo>
          <div className="flex flex-col gap-1.5">
            <span className="etiqueta text-xs text-texto-secundario" id="agrupar">
              Agrupar
            </span>
            <div
              role="group"
              aria-labelledby="agrupar"
              className="grid min-h-11 grid-cols-3 overflow-hidden rounded-xl border-[1.5px] border-linea bg-blanco"
            >
              {AGRUPACIONES.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={filtros.agrupacion === a}
                  onClick={() => cambiar({ agrupacion: a })}
                  className={cn(
                    'etiqueta text-xs',
                    filtros.agrupacion === a
                      ? 'bg-teal-profundo text-blanco'
                      : 'text-texto-secundario hover:bg-papel',
                  )}
                >
                  {{ DIA: 'Día', MES: 'Mes', ANIO: 'Año' }[a]}
                </button>
              ))}
            </div>
          </div>
          <CamposUbicacion
            modo="filtro"
            sedeId={filtros.sedeId ?? ''}
            areaId={filtros.areaId ?? ''}
            onChange={(u) =>
              cambiar({ sedeId: u.sedeId || undefined, areaId: u.areaId || undefined })
            }
          />
          <Campo etiqueta="Tipo de formato">
            {(p) => (
              <Selector
                {...p}
                value={filtros.tipoFormato ?? ''}
                onChange={(e) =>
                  cambiar({ tipoFormato: (e.target.value || undefined) as TipoFormato | undefined })
                }
              >
                <option value="">Todos</option>
                <option value="AUDITORIA_LEGAL">{tipoFormatoLabel.AUDITORIA_LEGAL}</option>
                <option value="INSPECCION">{tipoFormatoLabel.INSPECCION}</option>
              </Selector>
            )}
          </Campo>
          <Campo etiqueta="Responsable">
            {(p) => (
              <Selector
                {...p}
                value={filtros.responsableId ?? ''}
                onChange={(e) => cambiar({ responsableId: e.target.value || undefined })}
              >
                <option value="">Todos</option>
                {usuarios.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombre}
                  </option>
                ))}
              </Selector>
            )}
          </Campo>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t-[1.5px] border-linea pt-4">
          <Boton
            variante="secundario"
            icono={<FileSpreadsheet aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            cargando={descargando}
            disabled={!r || !fechasValidas}
            onClick={() => void descargarExcel()}
          >
            Descargar Excel
          </Boton>
          <Boton
            variante="secundario"
            icono={<Printer aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            disabled={!r}
            onClick={() => window.print()}
          >
            Descargar PDF
          </Boton>
          <p className="text-sm text-metadatos">
            Para el PDF, elige «Guardar como PDF» en la ventana de impresión.
          </p>
        </div>
        {errorDescarga && <Aviso tono="error">{errorDescarga}</Aviso>}
      </Tarjeta>

      {reporte.isLoading && <Cargando texto="Calculando indicadores…" />}
      {reporte.error && <Aviso tono="error">{reporte.error.message}</Aviso>}

      {r && sinDatos && (
        <PantallaVacia titulo="Sin registros en este periodo">
          No hay auditorías, inspecciones, hallazgos ni acciones con estos filtros. Amplía el rango
          de fechas o quita algún filtro.
        </PantallaVacia>
      )}

      {r && !sinDatos && (
        <div className={cn('flex flex-col gap-10', reporte.isFetching && 'opacity-70')}>
          {/* Secondary figures (hero figures are in the header). */}
          <Tarjeta acento="ninguno" className="flex flex-wrap gap-x-10 gap-y-5 p-5">
            <CifraApoyo valor={r.resumen.auditorias} etiqueta="Auditorías legales" />
            <CifraApoyo valor={r.resumen.inspecciones} etiqueta="Inspecciones" />
            <CifraApoyo valor={r.resumen.hallazgosCreados} etiqueta="Hallazgos creados" />
            <CifraApoyo
              valor={r.resumen.diasPromedioCierre?.toLocaleString('es-CO') ?? '—'}
              etiqueta="Días promedio para cerrar"
            />
            <CifraApoyo valor={r.resumen.accionesEjecutadas} etiqueta="Acciones ejecutadas" />
            <CifraApoyo valor={r.resumen.accionesVencidas} etiqueta="Acciones vencidas" />
            {/* Print shows the hero figures here, since the navy header is hidden. */}
            <CifraApoyo
              className="hidden print:flex"
              valor={pct(r.resumen.cumplimiento)}
              etiqueta="Cumplimiento"
            />
            <CifraApoyo
              className="hidden print:flex"
              valor={pct(r.resumen.porcentajeATiempo)}
              etiqueta="Acciones a tiempo"
            />
          </Tarjeta>

          <div className="grid gap-10 xl:grid-cols-2">
            <Seccion
              id="rep-hallazgos"
              titulo="Hallazgos en el tiempo"
              descripcion="Hallazgos creados por cada «NO» y hallazgos cerrados con acción eficaz."
            >
              <GraficaBarras
                titulo="Hallazgos creados y cerrados por periodo"
                datos={datos}
                series={[
                  { clave: 'hallazgosCreados', nombre: 'Creados', color: COLOR.naranja },
                  { clave: 'hallazgosCerrados', nombre: 'Cerrados', color: COLOR.verde },
                ]}
              />
              <TablaDatos
                titulo="Hallazgos por periodo"
                columnas={['Periodo', 'Creados', 'Cerrados']}
                filas={datos.map((d) => [d.etiqueta, d.hallazgosCreados, d.hallazgosCerrados])}
              />
            </Seccion>

            <Seccion
              id="rep-cumplimiento"
              titulo="Cumplimiento en el tiempo"
              descripcion="Porcentaje de criterios que cumplen (SI, y los NO ya cerrados) sobre los aplicables."
            >
              <GraficaLineasPorcentaje
                titulo="Cumplimiento por periodo"
                datos={datos}
                series={seriesCumplimiento}
              />
              <TablaDatos
                titulo="Cumplimiento por periodo"
                columnas={[
                  'Periodo',
                  'Auditorías',
                  'Auditoría legal',
                  'Inspecciones',
                  'Cumplimiento',
                ]}
                filas={datos.map((d) => [
                  d.etiqueta,
                  d.auditorias,
                  pct(d.cumplimientoAuditoria),
                  d.inspecciones,
                  pct(d.cumplimientoInspeccion),
                ])}
              />
            </Seccion>
          </div>

          <Seccion
            id="rep-acciones"
            titulo="Oportunidad de las acciones"
            descripcion="Acciones ejecutadas antes o después de su fecha límite, y vencidas sin ejecutar por responsable."
          >
            <GraficaBarras
              titulo="Acciones ejecutadas a tiempo y tarde por periodo"
              apilada
              datos={datos}
              series={[
                { clave: 'accionesATiempo', nombre: 'A tiempo', color: COLOR.verde },
                { clave: 'accionesTarde', nombre: 'Tarde', color: COLOR.naranja },
              ]}
            />
            {r.responsables.length > 0 ? (
              <TablaDatos
                abierta
                titulo="Oportunidad por responsable"
                columnas={[
                  'Responsable',
                  'Asignadas',
                  'A tiempo',
                  'Tarde',
                  'Vencidas',
                  '% a tiempo',
                ]}
                filas={r.responsables.map((p) => [
                  p.responsable.nombre,
                  p.asignadas,
                  p.ejecutadasATiempo,
                  p.ejecutadasTarde,
                  p.vencidas,
                  pct(p.porcentajeATiempo),
                ])}
              />
            ) : (
              <p className="text-texto-secundario">
                No hay acciones asignadas ni ejecutadas en este periodo.
              </p>
            )}
          </Seccion>

          <div className="grid gap-10 xl:grid-cols-2">
            <Seccion
              id="rep-areas"
              titulo="Actividad por sede y área"
              descripcion="Las sedes y áreas con menor cumplimiento aparecen primero."
            >
              {r.areas.length === 0 ? (
                <p className="text-texto-secundario">
                  Sin auditorías, inspecciones ni hallazgos por sede o área.
                </p>
              ) : (
                <ul className="flex flex-col gap-5">
                  {r.areas.map((a) => (
                    <FilaCumplimiento
                      key={`${a.sede.id}:${a.area?.id ?? ''}`}
                      nombre={
                        a.area ? textoUbicacion(a.sede, a.area) : `${a.sede.nombre} · Toda la sede`
                      }
                      cumplimiento={a.cumplimiento}
                      detalle={[
                        plural(a.inspecciones, 'inspección', 'inspecciones'),
                        plural(a.auditorias, 'auditoría', 'auditorías'),
                        `${plural(a.hallazgosCreados, 'hallazgo', 'hallazgos')} (${a.hallazgosCerrados} cerrados)`,
                      ].join(' · ')}
                    />
                  ))}
                </ul>
              )}
            </Seccion>

            <Seccion
              id="rep-bloques"
              titulo="Cumplimiento legal por bloque"
              descripcion="Auditorías legales del periodo. Los NO cerrados con acción eficaz suman al cumplimiento."
            >
              {r.bloques.length === 0 ? (
                <p className="text-texto-secundario">No hay auditorías legales en este periodo.</p>
              ) : (
                <ul className="flex flex-col gap-5">
                  {r.bloques.map((b) => (
                    <FilaCumplimiento
                      key={b.clave}
                      nombre={b.titulo}
                      cumplimiento={b.cumplimiento}
                      detalle={`SI ${b.si} · NO ${b.no} · N/A ${b.na} · al diligenciar ${pct(b.cumplimientoInicial)}`}
                    />
                  ))}
                </ul>
              )}
            </Seccion>
          </div>
        </div>
      )}
    </div>
  );
}
