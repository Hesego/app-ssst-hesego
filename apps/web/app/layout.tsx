import type { Metadata, Viewport } from 'next';
import { Anton, Rajdhani, Saira_Condensed } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from './providers';
import './globals.css';

const anton = Anton({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-anton',
  display: 'swap',
});
const rajdhani = Rajdhani({
  subsets: ['latin'],
  weight: '700',
  variable: '--font-rajdhani',
  display: 'swap',
});
const saira = Saira_Condensed({
  subsets: ['latin'],
  weight: '800',
  variable: '--font-saira',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'SST Hesego', template: '%s · SST Hesego' },
  description: 'Auditoría legal, inspecciones de seguridad y hallazgos SST de Hesego Ingeniería',
};

export const viewport: Viewport = {
  themeColor: '#0E4A57',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" className={`${anton.variable} ${rajdhani.variable} ${saira.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
