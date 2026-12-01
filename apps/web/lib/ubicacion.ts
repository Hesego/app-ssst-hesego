interface Ref {
  nombre: string;
}

/** "Jamundí · Almacén", or just the site when the record covers the whole site. */
export function textoUbicacion(sede: Ref | null | undefined, area: Ref | null | undefined): string {
  if (!sede) return area?.nombre ?? 'Sin sede';
  return area ? `${sede.nombre} · ${area.nombre}` : sede.nombre;
}
