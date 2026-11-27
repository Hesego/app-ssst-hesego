const fecha = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Bogota',
});
const fechaHora = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/Bogota',
});

/** Formats an ISO instant, or a YYYY-MM-DD calendar date, in Colombia time. */
export function formatoFecha(value: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00-05:00`)
    : new Date(value);
  return fecha.format(date);
}

export function formatoFechaHora(value: string): string {
  return fechaHora.format(new Date(value));
}

export function formatoPorcentaje(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('es-CO', { maximumFractionDigits: 1 })}`;
}

const isoColombia = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'America/Bogota',
});

/** Today's calendar date in Colombia as YYYY-MM-DD (for date inputs). */
export function hoyColombia(now = new Date()): string {
  return isoColombia.format(now);
}
