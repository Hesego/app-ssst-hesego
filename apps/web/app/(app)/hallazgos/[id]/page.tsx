'use client';

import type { HallazgoDetalle as HallazgoDetalleDto } from '@hesego/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { HallazgoDetalle } from '@/components/app/hallazgo-detalle';
import { Aviso } from '@/components/ui/form';
import { Cargando } from '@/components/ui/states';
import { api } from '@/lib/api';

export default function HallazgoPage() {
  const { id } = useParams<{ id: string }>();
  const query = useQuery({
    queryKey: ['hallazgo', id],
    queryFn: () => api<HallazgoDetalleDto>(`/hallazgos/${id}`),
  });
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/hallazgos"
        className="etiqueta inline-flex items-center gap-2 self-start text-sm text-teal-profundo"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
        Volver a hallazgos
      </Link>
      {query.isLoading && <Cargando texto="Cargando el hallazgo…" />}
      {query.error && <Aviso tono="error">{query.error.message}</Aviso>}
      {query.data && <HallazgoDetalle hallazgo={query.data} />}
    </div>
  );
}
