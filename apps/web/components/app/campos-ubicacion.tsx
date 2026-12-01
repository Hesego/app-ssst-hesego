'use client';

import type { AreaDto, SedeDto } from '@hesego/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Campo, Selector } from '@/components/ui/form';
import { api } from '@/lib/api';

export interface Ubicacion {
  sedeId: string;
  areaId: string;
}

interface Props extends Ubicacion {
  onChange: (u: Ubicacion) => void;
  /** Form mode: the site is required. Filter mode: both can be "all". */
  modo: 'formulario' | 'filtro';
  areaRequerida?: boolean;
  etiquetaSede?: string;
  etiquetaArea?: string;
  errorSede?: string;
  errorArea?: string;
  className?: string;
}

/**
 * Site, then an area of that site. Choosing another site clears the area, so a record can never
 * pair an area with a site it does not belong to (the API and the database check it too).
 */
export function CamposUbicacion({
  sedeId,
  areaId,
  onChange,
  modo,
  areaRequerida = false,
  etiquetaSede = 'Sede',
  etiquetaArea,
  errorSede,
  errorArea,
  className,
}: Props) {
  const sedes = useQuery({ queryKey: ['sedes'], queryFn: () => api<SedeDto[]>('/sedes') });
  const areas = useQuery({
    queryKey: ['areas', 'sede', sedeId],
    queryFn: () => api<AreaDto[]>(`/areas?sedeId=${encodeURIComponent(sedeId)}`),
    enabled: Boolean(sedeId),
  });

  // With a single site there is nothing to choose: preselect it in forms.
  const unica = modo === 'formulario' && sedes.data?.length === 1 ? sedes.data[0] : undefined;
  useEffect(() => {
    if (unica && !sedeId) onChange({ sedeId: unica.id, areaId: '' });
  }, [unica, sedeId, onChange]);

  const filtro = modo === 'filtro';
  const textoArea = etiquetaArea ?? (areaRequerida || filtro ? 'Área' : 'Área (opcional)');

  return (
    <>
      <Campo
        etiqueta={etiquetaSede}
        error={errorSede ?? sedes.error?.message}
        className={className}
      >
        {(props) => (
          <Selector
            {...props}
            value={sedeId}
            required={!filtro}
            onChange={(e) => onChange({ sedeId: e.target.value, areaId: '' })}
          >
            <option value="">{filtro ? 'Todas las sedes' : 'Elige la sede'}</option>
            {sedes.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </Selector>
        )}
      </Campo>
      <Campo
        etiqueta={textoArea}
        ayuda={!sedeId && !filtro ? 'Elige primero la sede.' : undefined}
        error={errorArea ?? areas.error?.message}
        className={className}
      >
        {(props) => (
          <Selector
            {...props}
            value={areaId}
            required={areaRequerida}
            disabled={!sedeId}
            onChange={(e) => onChange({ sedeId, areaId: e.target.value })}
          >
            <option value="">
              {filtro
                ? 'Todas las áreas'
                : areaRequerida
                  ? 'Elige el área'
                  : 'Toda la sede (sin área específica)'}
            </option>
            {areas.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </Selector>
        )}
      </Campo>
    </>
  );
}
