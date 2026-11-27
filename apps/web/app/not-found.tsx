import { BotonEnlace } from '@/components/ui/button';
import { PantallaVacia } from '@/components/ui/states';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <PantallaVacia
        titulo="No encontramos esta página"
        accion={<BotonEnlace href="/">Ir al panel</BotonEnlace>}
      >
        Puede que el enlace esté incompleto o que el registro ya no exista. Vuelve al panel y
        búscalo desde el menú.
      </PantallaVacia>
    </main>
  );
}
