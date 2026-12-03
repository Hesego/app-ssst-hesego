import type { Metadata } from 'next';
import { InstalarApp } from './instalar-app';

export const metadata: Metadata = { title: 'Instala la app' };

/** Public page to share as a link: installs SST Hesego on the phone's home screen. */
export default function InstalarPage() {
  return <InstalarApp />;
}
