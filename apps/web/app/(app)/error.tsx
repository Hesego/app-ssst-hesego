'use client';

import { Boton } from '@/components/ui/button';
import { PantallaVacia } from '@/components/ui/states';

/** Unexpected rendering error inside the app: says what happened and how to continue. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <PantallaVacia
      titulo="Algo salió mal en esta pantalla"
      accion={<Boton onClick={reset}>Intentar de nuevo</Boton>}
    >
      Tus datos guardados no se perdieron. Intenta de nuevo y, si se repite, avisa al administrador
      con la hora en que pasó.
    </PantallaVacia>
  );
}
