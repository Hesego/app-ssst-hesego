'use client';

import { Building2, Mail, Users } from 'lucide-react';
import { useState } from 'react';
import { AdminCorreo } from '@/components/app/admin-correo';
import { AdminSedes } from '@/components/app/admin-sedes';
import { AdminUsuarios } from '@/components/app/admin-usuarios';
import { TituloPagina } from '@/components/ui/brand';
import { PantallaVacia } from '@/components/ui/states';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';

const PESTANAS = [
  { id: 'usuarios', label: 'Usuarios', icon: Users },
  { id: 'sedes', label: 'Sedes y áreas', icon: Building2 },
  { id: 'correo', label: 'Correo', icon: Mail },
] as const;

export default function AdministracionPage() {
  const { tieneRol } = useAuth();
  const [pestana, setPestana] = useState<(typeof PESTANAS)[number]['id']>('usuarios');

  if (!tieneRol('ADMIN')) {
    return (
      <PantallaVacia titulo="Esta sección es del administrador">
        Si necesitas crear un usuario, una sede o un área, pídeselo al administrador de la app.
      </PantallaVacia>
    );
  }

  return (
    <>
      <TituloPagina kicker="Administración" titulo="Usuarios, sedes y correo">
        Gestiona quién ingresa a la app y las sedes y áreas donde se audita e inspecciona.
      </TituloPagina>
      <div
        role="tablist"
        aria-label="Secciones de administración"
        className="mb-6 flex flex-wrap gap-2"
      >
        {PESTANAS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={pestana === id}
            aria-controls={`panel-${id}`}
            onClick={() => setPestana(id)}
            className={cn(
              'etiqueta flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] px-4 text-sm',
              pestana === id
                ? 'border-teal-profundo bg-blanco text-teal-profundo'
                : 'border-linea bg-blanco/60 text-texto-secundario hover:text-ink',
            )}
          >
            <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`}>
        {pestana === 'usuarios' && <AdminUsuarios />}
        {pestana === 'sedes' && <AdminSedes />}
        {pestana === 'correo' && <AdminCorreo />}
      </div>
    </>
  );
}
