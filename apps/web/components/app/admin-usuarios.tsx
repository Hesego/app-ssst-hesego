'use client';

import { PASSWORD_MIN_LENGTH, Role, roleLabel, type AreaDto, type UserDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Trash2, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Aviso, Campo, Entrada, Selector } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api, errorDeCampo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatoFechaHora } from '@/lib/format';

const ROLES = Object.values(Role);

function useInvalidarUsuarios() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ['users'] });
}

export function AdminUsuarios() {
  const [creando, setCreando] = useState(false);
  const usuarios = useQuery({
    queryKey: ['users', 'todos'],
    queryFn: () => api<UserDto[]>('/users?incluirInactivos=true'),
  });
  const areas = useQuery({ queryKey: ['areas'], queryFn: () => api<AreaDto[]>('/areas') });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-texto-secundario">
          Crea las cuentas de los colaboradores y define qué puede hacer cada uno.
        </p>
        {!creando && (
          <Boton
            icono={<UserPlus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => setCreando(true)}
          >
            Crear usuario
          </Boton>
        )}
      </div>
      {creando && <CrearUsuario areas={areas.data ?? []} onCerrar={() => setCreando(false)} />}
      {usuarios.isLoading && <Cargando texto="Cargando usuarios…" />}
      {usuarios.error && <Aviso tono="error">{usuarios.error.message}</Aviso>}
      {usuarios.data?.length === 0 && (
        <PantallaVacia titulo="Aún no hay usuarios">
          Crea la primera cuenta con el botón “Crear usuario”.
        </PantallaVacia>
      )}
      <ul className="grid gap-3">
        {usuarios.data?.map((u) => (
          <FilaUsuario key={`${u.id}-${u.activo}-${u.role}`} usuario={u} areas={areas.data ?? []} />
        ))}
      </ul>
    </div>
  );
}

function CrearUsuario({ areas, onCerrar }: { areas: AreaDto[]; onCerrar: () => void }) {
  const invalidar = useInvalidarUsuarios();
  const [v, setV] = useState({
    email: '',
    nombre: '',
    cargo: '',
    role: 'RESPONSABLE' as Role,
    areaId: '',
    password: '',
  });
  const crear = useMutation({
    mutationFn: () =>
      api<UserDto>('/users', {
        method: 'POST',
        body: { ...v, cargo: v.cargo || null, areaId: v.areaId || null },
      }),
    onSuccess: () => {
      invalidar();
      onCerrar();
    },
  });
  const set = (k: keyof typeof v, value: string) => setV((s) => ({ ...s, [k]: value }));
  const err = (campo: string) => errorDeCampo(crear.error, campo);

  return (
    <Tarjeta acento="naranja" className="p-5 pt-6">
      <p className="titular text-xl">Nuevo usuario</p>
      <form
        className="mt-4 grid gap-4 md:grid-cols-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          crear.mutate();
        }}
      >
        <Campo etiqueta="Nombre completo" error={err('nombre')}>
          {(p) => (
            <Entrada
              {...p}
              value={v.nombre}
              onChange={(e) => set('nombre', e.target.value)}
              required
            />
          )}
        </Campo>
        <Campo etiqueta="Correo" error={err('email')}>
          {(p) => (
            <Entrada
              {...p}
              type="email"
              autoComplete="off"
              value={v.email}
              onChange={(e) => set('email', e.target.value)}
              required
            />
          )}
        </Campo>
        <Campo etiqueta="Cargo (opcional)" error={err('cargo')}>
          {(p) => <Entrada {...p} value={v.cargo} onChange={(e) => set('cargo', e.target.value)} />}
        </Campo>
        <CamposRolArea
          role={v.role}
          areaId={v.areaId}
          areas={areas}
          onRole={(r) => set('role', r)}
          onArea={(a) => set('areaId', a)}
        />
        <Campo
          etiqueta="Contraseña temporal"
          ayuda={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres. Compártela por un canal privado; el colaborador puede cambiarla en “Mi cuenta”.`}
          error={err('password')}
        >
          {(p) => (
            <Entrada
              {...p}
              type="password"
              autoComplete="new-password"
              value={v.password}
              onChange={(e) => set('password', e.target.value)}
              minLength={PASSWORD_MIN_LENGTH}
              required
            />
          )}
        </Campo>
        {crear.error && !Object.keys(v).some((k) => err(k)) && (
          <div className="md:col-span-2">
            <Aviso tono="error">{crear.error.message}</Aviso>
          </div>
        )}
        <div className="flex flex-wrap gap-3 md:col-span-2">
          <Boton type="submit" cargando={crear.isPending}>
            Crear usuario
          </Boton>
          <Boton type="button" variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function CamposRolArea({
  role,
  areaId,
  areas,
  onRole,
  onArea,
}: {
  role: Role;
  areaId: string;
  areas: AreaDto[];
  onRole: (r: Role) => void;
  onArea: (a: string) => void;
}) {
  return (
    <>
      <Campo etiqueta="Rol">
        {(p) => (
          <Selector {...p} value={role} onChange={(e) => onRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roleLabel[r]}
              </option>
            ))}
          </Selector>
        )}
      </Campo>
      <Campo etiqueta="Área o sede (opcional)">
        {(p) => (
          <Selector {...p} value={areaId} onChange={(e) => onArea(e.target.value)}>
            <option value="">Sin área</option>
            {areas
              .filter((a) => a.activo || a.id === areaId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
          </Selector>
        )}
      </Campo>
    </>
  );
}

type Modo = 'ver' | 'editar' | 'contrasena' | 'eliminar';

function FilaUsuario({ usuario, areas }: { usuario: UserDto; areas: AreaDto[] }) {
  const { user } = useAuth();
  const invalidar = useInvalidarUsuarios();
  const [modo, setModo] = useState<Modo>('ver');
  const [v, setV] = useState({
    nombre: usuario.nombre,
    cargo: usuario.cargo ?? '',
    role: usuario.role,
    areaId: usuario.areaId ?? '',
  });
  const [password, setPassword] = useState('');
  const yoMismo = user?.id === usuario.id;

  const actualizar = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<UserDto>(`/users/${usuario.id}`, { method: 'PATCH', body }),
    onSuccess: () => {
      invalidar();
      setModo('ver');
    },
  });
  const restablecer = useMutation({
    mutationFn: () =>
      api<void>(`/users/${usuario.id}/reset-password`, { method: 'POST', body: { password } }),
    onSuccess: () => {
      setPassword('');
      setModo('ver');
    },
  });
  const eliminar = useMutation({
    mutationFn: () => api<void>(`/users/${usuario.id}`, { method: 'DELETE' }),
    onSuccess: invalidar,
  });
  const error = actualizar.error ?? restablecer.error ?? eliminar.error;

  return (
    <li>
      <Tarjeta acento={usuario.activo ? 'teal' : 'ninguno'} className="p-5 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold">{usuario.nombre}</p>
              <Chip variante={usuario.role === 'ADMIN' ? 'navy' : 'neutro'}>
                {roleLabel[usuario.role]}
              </Chip>
              {!usuario.activo && <Chip variante="naranja">Inactivo</Chip>}
            </div>
            <p className="mt-1 text-sm text-metadatos">
              {usuario.email}
              {usuario.cargo && ` · ${usuario.cargo}`}
              {usuario.area && ` · ${usuario.area.nombre}`}
            </p>
            <p className="text-sm text-metadatos">
              {usuario.lastLoginAt
                ? `Último ingreso: ${formatoFechaHora(usuario.lastLoginAt)}`
                : 'Aún no ha ingresado'}
            </p>
          </div>
          {modo === 'ver' && (
            <div className="flex flex-wrap gap-2">
              <Boton
                variante="secundario"
                icono={<Pencil aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                onClick={() => setModo('editar')}
              >
                Editar
              </Boton>
              <Boton
                variante="fantasma"
                icono={<KeyRound aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                onClick={() => setModo('contrasena')}
              >
                Restablecer contraseña
              </Boton>
              {!yoMismo && (
                <Boton
                  variante="fantasma"
                  cargando={actualizar.isPending}
                  onClick={() => actualizar.mutate({ activo: !usuario.activo })}
                >
                  {usuario.activo ? 'Desactivar' : 'Activar'}
                </Boton>
              )}
              {!yoMismo && (
                <Boton
                  variante="fantasma"
                  icono={<Trash2 aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                  onClick={() => setModo('eliminar')}
                >
                  Eliminar
                </Boton>
              )}
            </div>
          )}
        </div>

        {modo === 'editar' && (
          <form
            className="mt-4 grid gap-4 border-t-[1.5px] border-linea pt-4 md:grid-cols-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              actualizar.mutate({
                nombre: v.nombre,
                cargo: v.cargo || null,
                role: v.role,
                areaId: v.areaId || null,
              });
            }}
          >
            <Campo etiqueta="Nombre completo" error={errorDeCampo(actualizar.error, 'nombre')}>
              {(p) => (
                <Entrada
                  {...p}
                  value={v.nombre}
                  onChange={(e) => setV((s) => ({ ...s, nombre: e.target.value }))}
                  required
                />
              )}
            </Campo>
            <Campo etiqueta="Cargo (opcional)">
              {(p) => (
                <Entrada
                  {...p}
                  value={v.cargo}
                  onChange={(e) => setV((s) => ({ ...s, cargo: e.target.value }))}
                />
              )}
            </Campo>
            <CamposRolArea
              role={v.role}
              areaId={v.areaId}
              areas={areas}
              onRole={(role) => setV((s) => ({ ...s, role }))}
              onArea={(areaId) => setV((s) => ({ ...s, areaId }))}
            />
            <div className="flex flex-wrap gap-3 md:col-span-2">
              <Boton type="submit" cargando={actualizar.isPending}>
                Guardar cambios
              </Boton>
              <Boton type="button" variante="fantasma" onClick={() => setModo('ver')}>
                Cancelar
              </Boton>
            </div>
          </form>
        )}

        {modo === 'contrasena' && (
          <form
            className="mt-4 flex flex-col gap-3 border-t-[1.5px] border-linea pt-4"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              restablecer.mutate();
            }}
          >
            <Campo
              etiqueta="Nueva contraseña temporal"
              ayuda="Se cierran todas las sesiones del usuario."
              error={errorDeCampo(restablecer.error, 'password')}
            >
              {(p) => (
                <Entrada
                  {...p}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                />
              )}
            </Campo>
            <div className="flex flex-wrap gap-3">
              <Boton type="submit" cargando={restablecer.isPending}>
                Restablecer contraseña
              </Boton>
              <Boton type="button" variante="fantasma" onClick={() => setModo('ver')}>
                Cancelar
              </Boton>
            </div>
          </form>
        )}

        {modo === 'eliminar' && (
          <div className="mt-4 flex flex-col gap-3 border-t-[1.5px] border-linea pt-4">
            <p>
              ¿Eliminar a {usuario.nombre}? No podrá ingresar y dejará de aparecer en las listas. Su
              historial y sus registros se conservan.
            </p>
            <div className="flex flex-wrap gap-3">
              <Boton
                variante="peligro"
                cargando={eliminar.isPending}
                onClick={() => eliminar.mutate()}
              >
                Eliminar usuario
              </Boton>
              <Boton variante="fantasma" onClick={() => setModo('ver')}>
                Cancelar
              </Boton>
            </div>
          </div>
        )}

        {restablecer.isSuccess && modo === 'ver' && (
          <div className="mt-3">
            <Aviso tono="exito">Contraseña restablecida. Compártela por un canal privado.</Aviso>
          </div>
        )}
        {error && (
          <div className="mt-3">
            <Aviso tono="error">{error.message}</Aviso>
          </div>
        )}
      </Tarjeta>
    </li>
  );
}
