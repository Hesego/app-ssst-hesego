'use client';

import { EjecucionesLista } from '@/components/app/ejecuciones-lista';
import { TituloPagina } from '@/components/ui/brand';
import { useAuth } from '@/lib/auth';

export default function InspeccionesPage() {
  const { tieneRol } = useAuth();
  return (
    <>
      <TituloPagina kicker="Inspección en campo" titulo="Inspecciones de seguridad">
        Verifica las condiciones locativas, mecánicas y eléctricas de cada sede y sus áreas. Cada
        “NO” se convierte en un hallazgo con su plan de acción.
      </TituloPagina>
      <EjecucionesLista
        tipo="INSPECCION"
        puedeCrear={tieneRol('ADMIN', 'PROFESIONAL_SST', 'INSPECTOR')}
      />
    </>
  );
}
