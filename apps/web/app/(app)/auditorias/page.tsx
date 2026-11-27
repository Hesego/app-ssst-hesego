'use client';

import { EjecucionesLista } from '@/components/app/ejecuciones-lista';
import { TituloPagina } from '@/components/ui/brand';
import { useAuth } from '@/lib/auth';

export default function AuditoriasPage() {
  const { tieneRol } = useAuth();
  return (
    <>
      <TituloPagina kicker="FO-GH-33" titulo="Auditoría legal">
        Revisa el cumplimiento de cada requisito legal, adjunta las evidencias documentales y deja
        que cada “NO” se convierta en un hallazgo con su plan de acción.
      </TituloPagina>
      <EjecucionesLista tipo="AUDITORIA_LEGAL" puedeCrear={tieneRol('ADMIN', 'PROFESIONAL_SST')} />
    </>
  );
}
