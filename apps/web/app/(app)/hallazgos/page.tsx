'use client';

import { TituloPagina } from '@/components/ui/brand';
import { PantallaVacia } from '@/components/ui/states';

// TODO(paso 10): tabla unificada de hallazgos con filtros, detalle, acciones e historial.
export default function HallazgosPage() {
  return (
    <>
      <TituloPagina kicker="Tabla unificada" titulo="Hallazgos">
        Cada “NO” de una auditoría legal o de una inspección aparece aquí con su plan de acción.
      </TituloPagina>
      <PantallaVacia titulo="La tabla de hallazgos está en construcción">
        Los hallazgos ya se crean y se gestionan en el sistema; su pantalla llega en la siguiente
        entrega.
      </PantallaVacia>
    </>
  );
}
