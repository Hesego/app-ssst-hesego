'use client';

import { roleLabel, type Role } from '@hesego/shared';
import {
  ChartColumn,
  ClipboardCheck,
  HardHat,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Settings,
  TriangleAlert,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from '@/components/ui/brand';
import { AlertasMenu } from './alertas-menu';
import { Cargando } from '@/components/ui/states';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Role[];
}

const NAV: NavItem[] = [
  { href: '/', label: 'Panel', icon: LayoutDashboard },
  {
    href: '/auditorias',
    label: 'Auditorías',
    icon: ClipboardCheck,
    // Audited users see only the ones where they are the audited person (the API filters).
  },
  {
    href: '/inspecciones',
    label: 'Inspecciones',
    icon: HardHat,
    // Audited users see only the ones where they are the audited person (the API filters).
  },
  { href: '/hallazgos', label: 'Hallazgos', icon: TriangleAlert },
  { href: '/reportes', label: 'Reportes', icon: ChartColumn, roles: ['ADMIN', 'AUDITOR'] },
  {
    href: '/catalogo',
    label: 'Listas de chequeo',
    icon: ListChecks,
    roles: ['ADMIN', 'AUDITOR'],
  },
  { href: '/administracion', label: 'Administración', icon: Settings, roles: ['ADMIN'] },
];

/** Authenticated layout: header with the logo (top-left), navigation and the user menu. */
export function AppShell({ children }: { children: ReactNode }) {
  const { estado, user, logout, tieneRol } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuAbierto, setMenuAbierto] = useState(false);

  useEffect(() => {
    if (estado === 'anonimo') router.replace('/login');
  }, [estado, router]);

  if (estado !== 'autenticado' || !user) {
    return (
      <div className="mx-auto max-w-6xl px-4">
        <Cargando texto="Verificando tu sesión…" />
      </div>
    );
  }

  const items = NAV.filter((i) => !i.roles || tieneRol(...i.roles));
  const activo = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <div className="min-h-dvh">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-blanco focus:px-4 focus:py-2"
      >
        Saltar al contenido
      </a>
      <header className="border-b-[1.5px] border-linea bg-blanco print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4">
          <Link href="/" aria-label="Ir al panel" className="-my-2 -ml-5">
            <Logo alto={80} />
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <AlertasMenu />
          </div>
          <div className="hidden items-center gap-1 lg:flex">
            <Link
              href="/cuenta"
              title="Mi cuenta"
              className="max-w-64 rounded-xl px-2 py-1 text-right hover:bg-papel"
            >
              <span className="block truncate font-bold leading-tight">{user.nombre}</span>
              <span className="block truncate text-sm text-metadatos">{roleLabel[user.role]}</span>
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-texto-secundario hover:bg-papel hover:text-ink"
            >
              <LogOut aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>
          <button
            type="button"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl lg:hidden"
            aria-expanded={menuAbierto}
            aria-controls="menu-movil"
            aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setMenuAbierto((v) => !v)}
          >
            {menuAbierto ? (
              <X className="h-6 w-6" strokeWidth={2} />
            ) : (
              <Menu className="h-6 w-6" strokeWidth={2} />
            )}
          </button>
        </div>
        {/* Desktop navigation: its own row under the logo bar, so items never crowd the user menu. */}
        <nav aria-label="Principal" className="hidden border-t-[1.5px] border-linea lg:block">
          <div className="mx-auto flex max-w-7xl items-center gap-0.5 overflow-x-auto px-2 py-1.5 xl:gap-1 xl:px-4">
            {items.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={activo(href) ? 'page' : undefined}
                className={cn(
                  'etiqueta flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-2 text-sm xl:px-3',
                  activo(href)
                    ? 'bg-papel text-teal-profundo'
                    : 'text-texto-secundario hover:bg-papel/60 hover:text-ink',
                )}
              >
                <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                {label}
              </Link>
            ))}
          </div>
        </nav>
        {menuAbierto && (
          <nav
            id="menu-movil"
            aria-label="Principal"
            className="border-t-[1.5px] border-linea px-4 py-3 lg:hidden"
          >
            {items.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuAbierto(false)}
                aria-current={activo(href) ? 'page' : undefined}
                className={cn(
                  'etiqueta flex min-h-12 items-center gap-3 rounded-xl px-3 text-base',
                  activo(href) ? 'bg-papel text-teal-profundo' : 'text-texto-secundario',
                )}
              >
                <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
                {label}
              </Link>
            ))}
            <div className="mt-3 flex items-center justify-between border-t-[1.5px] border-linea pt-3">
              <Link href="/cuenta" onClick={() => setMenuAbierto(false)}>
                <span className="block font-bold">{user.nombre}</span>
                <span className="block text-sm text-metadatos">
                  {roleLabel[user.role]} · Mi cuenta
                </span>
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="etiqueta flex min-h-11 items-center gap-2 px-3 text-sm text-texto-secundario"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                Cerrar sesión
              </button>
            </div>
          </nav>
        )}
      </header>
      <main
        id="contenido"
        className="mx-auto max-w-7xl px-4 py-8 sm:py-10 print:max-w-none print:p-0"
      >
        {children}
      </main>
    </div>
  );
}
