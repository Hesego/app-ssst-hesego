'use client';

import {
  ArrowRight,
  CircleCheck,
  Download,
  EllipsisVertical,
  Share,
  SquarePlus,
} from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Logo, MarcaDeAgua, ReglaColor } from '@/components/ui/brand';
import { Boton, BotonEnlace } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Aviso } from '@/components/ui/form';
import {
  detectarPlataforma,
  esNavegadorIosSinInstalacion,
  type Plataforma,
} from '@/lib/instalacion';

/** Chromium's install prompt event (not yet in the DOM typings). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const ICONO = 'inline h-4 w-4 align-[-2px]';

interface Entorno {
  plataforma: Plataforma;
  iosSinSafari: boolean;
  /** Already running as the installed app. */
  standalone: boolean;
}

// The browser environment does not change while the page is open: read it once.
let entornoCache: Entorno | null = null;
function leerEntorno(): Entorno {
  if (!entornoCache) {
    const ua = navigator.userAgent;
    entornoCache = {
      plataforma: detectarPlataforma(ua, navigator.maxTouchPoints),
      iosSinSafari: esNavegadorIosSinInstalacion(ua),
      standalone:
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    };
  }
  return entornoCache;
}
const sinSuscripcion = () => () => {};

export function InstalarApp() {
  // null while rendering on the server, so the first paint matches and nothing flickers wrongly.
  const entorno = useSyncExternalStore(sinSuscripcion, leerEntorno, () => null);
  const plataforma = entorno?.plataforma ?? null;
  const iosSinSafari = entorno?.iosSinSafari ?? false;
  const [recienInstalada, setInstalada] = useState(false);
  const instalada = recienInstalada || (entorno?.standalone ?? false);
  const [aviso, setAviso] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const alOfrecer = (event: Event) => {
      event.preventDefault();
      setAviso(event as BeforeInstallPromptEvent);
    };
    const alInstalar = () => {
      setInstalada(true);
      setAviso(null);
    };
    window.addEventListener('beforeinstallprompt', alOfrecer);
    window.addEventListener('appinstalled', alInstalar);
    return () => {
      window.removeEventListener('beforeinstallprompt', alOfrecer);
      window.removeEventListener('appinstalled', alInstalar);
    };
  }, []);

  async function instalar() {
    if (!aviso) return;
    await aviso.prompt();
    const { outcome } = await aviso.userChoice;
    if (outcome === 'accepted') setInstalada(true);
    setAviso(null);
  }

  return (
    <main className="relative flex min-h-dvh justify-center overflow-hidden px-4 py-10 sm:px-8">
      <MarcaDeAgua className="-right-24 -bottom-28" />
      <div className="relative w-full max-w-lg">
        <Logo alto={80} className="-m-5 mb-6" />
        <p className="etiqueta text-sm text-naranja-profundo">SST Hesego en tu celular</p>
        <h1 className="titular mt-2 text-4xl sm:text-5xl">Instala la app</h1>
        <ReglaColor className="mt-4" ancho={140} />
        <p className="mt-5 text-texto-secundario">
          Tenla en la pantalla de inicio para abrir inspecciones, hallazgos y acciones con un toque,
          a pantalla completa. No ocupa espacio como una app de tienda y siempre está actualizada.
        </p>

        <Tarjeta acento={instalada ? 'verde' : 'naranja'} className="mt-8 p-6 pt-7">
          {instalada ? (
            <div className="flex flex-col gap-4">
              <p className="flex items-center gap-2 font-bold text-ink">
                <CircleCheck aria-hidden="true" className="h-5 w-5 text-verde" strokeWidth={2} />
                La app ya está instalada en este dispositivo.
              </p>
              <BotonEnlace
                href="/"
                icono={<ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              >
                Abrir la app
              </BotonEnlace>
            </div>
          ) : aviso ? (
            <div className="flex flex-col gap-4">
              <p className="text-ink">Tu navegador permite instalarla con un solo toque.</p>
              <Boton
                onClick={instalar}
                icono={<Download aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              >
                Instalar la app
              </Boton>
            </div>
          ) : plataforma === 'ios' ? (
            iosSinSafari ? (
              <Aviso titulo="Abre este enlace en Safari">
                En iPhone y iPad solo Safari puede instalar la app. Copia este enlace, ábrelo en
                Safari y sigue los pasos que aparecen ahí.
              </Aviso>
            ) : (
              <Pasos
                titulo="En iPhone o iPad (Safari)"
                pasos={[
                  <>
                    Toca <strong>Compartir</strong> <Share aria-hidden="true" className={ICONO} />{' '}
                    en la barra de Safari.
                  </>,
                  <>
                    Elige <strong>Agregar a inicio</strong>{' '}
                    <SquarePlus aria-hidden="true" className={ICONO} />. Si no aparece, desliza la
                    lista hacia abajo.
                  </>,
                  <>
                    Toca <strong>Agregar</strong>. El ícono de SST Hesego queda en tu pantalla de
                    inicio.
                  </>,
                ]}
              />
            )
          ) : plataforma === 'android' ? (
            <Pasos
              titulo="En Android (Chrome)"
              pasos={[
                <>
                  Toca el menú <EllipsisVertical aria-hidden="true" className={ICONO} /> arriba a la
                  derecha.
                </>,
                <>
                  Elige <strong>Instalar aplicación</strong> o{' '}
                  <strong>Agregar a la pantalla principal</strong>.
                </>,
                <>
                  Confirma con <strong>Instalar</strong>. La app queda junto a tus otras
                  aplicaciones.
                </>,
              ]}
            />
          ) : plataforma === 'escritorio' ? (
            <Pasos
              titulo="En el computador (Chrome o Edge)"
              pasos={[
                <>
                  Busca el ícono <Download aria-hidden="true" className={ICONO} /> de instalar al
                  final de la barra de direcciones.
                </>,
                <>
                  Haz clic en <strong>Instalar</strong>. La app se abre en su propia ventana.
                </>,
              ]}
            />
          ) : (
            <p className="text-metadatos">Revisando tu navegador…</p>
          )}
        </Tarjeta>

        {!instalada && (
          <p className="mt-6 text-sm text-metadatos">
            Para instalarla en el celular, abre este mismo enlace desde el navegador del teléfono.
            Necesitas conexión a internet para usar la app.
          </p>
        )}
        <p className="mt-4">
          <a href="/login" className="font-bold text-teal-profundo underline underline-offset-4">
            Ir a iniciar sesión
          </a>
        </p>
      </div>
    </main>
  );
}

function Pasos({ titulo, pasos }: { titulo: string; pasos: ReactNode[] }) {
  return (
    <div>
      <h2 className="etiqueta text-sm text-teal-profundo">{titulo}</h2>
      <ol className="mt-4 flex flex-col gap-4">
        {pasos.map((paso, i) => (
          <li key={i} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy font-bold text-blanco"
            >
              {i + 1}
            </span>
            <span className="pt-1 text-ink">{paso}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
