import type { Metadata } from 'next';
import { ActivarCuenta } from './activar-cuenta';

export const metadata: Metadata = { title: 'Crea tu contraseña' };

/** Public page opened from the invitation email: the invited person sets their password. */
export default function ActivarPage() {
  return <ActivarCuenta />;
}
