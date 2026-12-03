import type { MetadataRoute } from 'next';

/** Web app manifest: lets phones install the app from the browser (home screen icon, full screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'SST Hesego',
    short_name: 'SST Hesego',
    description: 'Auditoría legal, inspecciones de seguridad y hallazgos SST de Hesego Ingeniería',
    lang: 'es-CO',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F1F5F7',
    theme_color: '#0E4A57',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
