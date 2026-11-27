'use client';

import type { EjecucionDetalleDto } from '@hesego/shared';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { AuditoriaDetalle } from '@/components/app/auditoria-detalle';
import { Aviso } from '@/components/ui/form';
import { Cargando } from '@/components/ui/states';
import { api } from '@/lib/api';

export default function AuditoriaPage() {
  const { id } = useParams<{ id: string }>();
  const query = useQuery({
    queryKey: ['ejecucion', id],
    queryFn: () => api<EjecucionDetalleDto>(`/ejecuciones/${id}`),
  });
  if (query.isLoading) return <Cargando texto="Cargando la auditoría…" />;
  if (query.error) return <Aviso tono="error">{query.error.message}</Aviso>;
  return query.data ? <AuditoriaDetalle ejecucion={query.data} /> : null;
}
