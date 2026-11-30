'use client';

import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/cn';

/**
 * Chart colors (brand tokens). Validated for color-vision deficiency in pairs:
 * naranja/verde, teal-vivo/naranja. Never put verde and teal-vivo in the same chart
 * (they are too close). Fills sit below 3:1 on white, so every chart has a data table
 * and values are always readable in the tooltip and the table.
 */
export const COLOR = {
  tealVivo: '#00AEC6',
  naranja: '#FF6B1A',
  verde: '#12A594',
  linea: '#E2EAED',
  metadatos: '#4E646E',
  blanco: '#FFFFFF',
} as const;

export interface Serie<T> {
  clave: keyof T & string;
  nombre: string;
  color: string;
}

const EJE = {
  stroke: COLOR.linea,
  tick: { fill: COLOR.metadatos, fontSize: 14 },
  tickLine: false,
} as const;

/** Legend: colored swatch + name in ink (text never takes the series color). */
export function Leyenda({ series }: { series: { nombre: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-texto-secundario">
      {series.map((s) => (
        <li key={s.nombre} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3 w-3 rounded-[3px]"
            style={{ background: s.color }}
          />
          {s.nombre}
        </li>
      ))}
    </ul>
  );
}

interface TooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: readonly { name?: string | number; value?: unknown; color?: string }[];
}

function CajaTooltip({
  active,
  label,
  payload,
  formato,
}: TooltipProps & { formato: (v: number | null) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border-[1.5px] border-linea bg-blanco px-3 py-2 shadow-[var(--shadow-tarjeta)]">
      <p className="font-bold text-ink">{label}</p>
      <ul className="mt-1 space-y-0.5 text-sm">
        {payload.map((p) => (
          <li key={String(p.name)} className="flex items-center gap-2 text-texto-secundario">
            <span
              aria-hidden="true"
              className="inline-block h-2.5 w-2.5 rounded-[3px]"
              style={{ background: p.color }}
            />
            {p.name}:{' '}
            <span className="font-bold text-ink">
              {formato(typeof p.value === 'number' ? p.value : null)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const entero = (v: number | null) => (v === null ? '—' : v.toLocaleString('es-CO'));
export const pct = (v: number | null) =>
  v === null ? 'Sin datos' : `${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;

/** Thin rounded bars, grouped or stacked, one axis. */
export function GraficaBarras<T extends { etiqueta: string }>({
  datos,
  series,
  apilada = false,
  titulo,
  alto = 280,
}: {
  datos: T[];
  series: Serie<T>[];
  apilada?: boolean;
  titulo: string;
  alto?: number;
}) {
  return (
    <figure aria-label={titulo} className="flex flex-col gap-3">
      <Leyenda series={series} />
      <div style={{ height: alto }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={datos}
            barGap={2}
            barCategoryGap="20%"
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke={COLOR.linea} />
            <XAxis dataKey="etiqueta" {...EJE} minTickGap={12} />
            <YAxis {...EJE} axisLine={false} allowDecimals={false} width={48} />
            <Tooltip
              cursor={{ fill: COLOR.linea, fillOpacity: 0.5 }}
              content={(p) => <CajaTooltip {...(p as TooltipProps)} formato={entero} />}
            />
            {series.map((s, i) => (
              <Bar
                key={s.clave}
                dataKey={String(s.clave)}
                name={s.nombre}
                fill={s.color}
                maxBarSize={28}
                stackId={apilada ? 'pila' : undefined}
                stroke={apilada ? COLOR.blanco : undefined}
                strokeWidth={apilada ? 2 : 0}
                radius={!apilada || i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Percentage over time: 2 px lines, 8 px markers with a white ring, fixed 0-100 axis. */
export function GraficaLineasPorcentaje<T extends { etiqueta: string }>({
  datos,
  series,
  titulo,
  alto = 280,
}: {
  datos: T[];
  series: Serie<T>[];
  titulo: string;
  alto?: number;
}) {
  return (
    <figure aria-label={titulo} className="flex flex-col gap-3">
      <Leyenda series={series} />
      <div style={{ height: alto }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={datos} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={COLOR.linea} />
            <XAxis dataKey="etiqueta" {...EJE} minTickGap={12} />
            <YAxis
              {...EJE}
              axisLine={false}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v: number) => `${v} %`}
              width={60}
            />
            <Tooltip
              cursor={{ stroke: COLOR.metadatos, strokeDasharray: '3 3' }}
              content={(p) => <CajaTooltip {...(p as TooltipProps)} formato={pct} />}
            />
            {series.map((s) => (
              <Line
                key={s.clave}
                dataKey={s.clave}
                name={s.nombre}
                stroke={s.color}
                strokeWidth={2}
                dot={{ r: 4, fill: s.color, stroke: COLOR.blanco, strokeWidth: 2 }}
                activeDot={{ r: 6, stroke: COLOR.blanco, strokeWidth: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Data table behind each chart (accessible alternative; also what the Excel contains). */
export function TablaDatos({
  titulo,
  columnas,
  filas,
  abierta = false,
}: {
  titulo: string;
  columnas: string[];
  filas: ReactNode[][];
  abierta?: boolean;
}) {
  return (
    <details open={abierta} className="group">
      <summary className="etiqueta inline-flex min-h-11 cursor-pointer items-center text-sm text-teal-profundo print:hidden">
        Ver datos en tabla
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <caption className="sr-only">{titulo}</caption>
          <thead>
            <tr className="border-b-[1.5px] border-linea">
              {columnas.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={cn(
                    'etiqueta py-2 pr-4 text-xs text-texto-secundario',
                    i > 0 && 'text-right',
                  )}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila, i) => (
              <tr key={i} className="border-b border-linea last:border-0">
                {fila.map((celda, j) => (
                  <td key={j} className={cn('py-2 pr-4', j > 0 && 'text-right tabular-nums')}>
                    {celda}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
