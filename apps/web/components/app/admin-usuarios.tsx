'use client';

import {
  estadoCuentaLabel,
  PASSWORD_MIN_LENGTH,
  Role,
  roleLabel,
  type InvitacionResultadoDto,
  type UserDto,
} from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Scale, Trash2, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Aviso, Campo, Entrada, Selector } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api, errorDeCampo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatoFechaHora } from '@/lib/format';
import { textoUbicacion } from '@/lib/ubicacion';
import { CamposUbicacion } from './campos-ubicacion';
import { ReenviarInvitacion, ResultadoInvitacion } from './invitacion';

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
      {creando && <CrearUsuario onCerrar={() => setCreando(false)} />}
      {usuarios.isLoading && <Cargando texto="Cargando usuarios…" />}
      {usuarios.error && <Aviso tono="error">{usuarios.error.message}</Aviso>}
      {usuarios.data?.length === 0 && (
        <PantallaVacia titulo="Aún no hay usuarios">
          Crea la primera cuenta con el botón “Crear usuario”.
        </PantallaVacia>
      )}
      <ul className="grid gap-3">
        {usuarios.data?.map((u) => (
          <FilaUsuario
            key={`${u.id}-${u.activo}-${u.role}-${u.puedeValidarNormas}-${u.estadoCuenta}`}
            usuario={u}
          />
        ))}
      </ul>
    </div>
  );
}

function CrearUsuario({ onCerrar }: { onCerrar: () => void }) {
  const invalidar = useInvalidarUsuarios();
  const [v, setV] = useState({
    email: '',
    nombre: '',
    cargo: '',
    role: 'AUDITADO' as Role,
    puedeValidarNormas: false,
    sedeId: '',
    areaId: '',
    password: '',
  });
  // By invitation the person sets their own password: nobody else ever knows it.
  const [metodo, setMetodo] = useState<'invitacion' | 'contrasena'>('invitacion');
  const [invitado, setInvitado] = useState<InvitacionResultadoDto | null>(null);
  const crear = useMutation({
    mutationFn: async () => {
      const datos = {
        email: v.email,
        nombre: v.nombre,
        cargo: v.cargo || null,
        role: v.role,
        puedeValidarNormas: v.role === 'AUDITOR' && v.puedeValidarNormas,
        sedeId: v.sedeId,
        areaId: v.areaId,
      };
      if (metodo === 'invitacion') {
        return api<InvitacionResultadoDto>('/users/invitaciones', { method: 'POST', body: datos });
      }
      await api<UserDto>('/users', { method: 'POST', body: { ...datos, password: v.password } });
      return null;
    },
    onSuccess: (resultado) => {
      invalidar();
      if (resultado) setInvitado(resultado);
      else onCerrar();
    },
  });
  const set = (k: Exclude<keyof typeof v, 'puedeValidarNormas'>, value: string) =>
    setV((s) => ({ ...s, [k]: value }));
  const err = (campo: string) => errorDeCampo(crear.error, campo);

  if (invitado) {
    return (
      <Tarjeta acento="verde" className="flex flex-col gap-4 p-5 pt-6">
        <p className="titular text-xl">Usuario registrado</p>
        <ResultadoInvitacion resultado={invitado} />
        <div>
          <Boton type="button" variante="secundario" onClick={onCerrar}>
            Listo
          </Boton>
        </div>
      </Tarjeta>
    );
  }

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
        <div className="flex flex-col gap-2">
          <CampoRol role={v.role} onRole={(role) => setV((s) => ({ ...s, role }))} />
          {v.role === 'AUDITOR' && (
            <CasillaValidarNormas
              checked={v.puedeValidarNormas}
              onChange={(puedeValidarNormas) => setV((s) => ({ ...s, puedeValidarNormas }))}
            />
          )}
        </div>
        <CamposUbicacion
          modo="formulario"
          areaRequerida
          sedeId={v.sedeId}
          areaId={v.areaId}
          onChange={(u) => setV((s) => ({ ...s, ...u }))}
          errorSede={err('sedeId')}
          errorArea={err('areaId')}
        />
        <fieldset className="flex flex-col gap-2 md:col-span-2">
          <legend className="etiqueta mb-1 text-xs text-texto-secundario">Contraseña</legend>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="metodo"
              className="mt-1.5 h-4 w-4 accent-teal-profundo"
              checked={metodo === 'invitacion'}
              onChange={() => setMetodo('invitacion')}
            />
            <span>
              Enviar invitación por correo{' '}
              <span className="text-metadatos">
                (recomendado: la persona crea su propia contraseña)
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name="metodo"
              className="mt-1.5 h-4 w-4 accent-teal-profundo"
              checked={metodo === 'contrasena'}
              onChange={() => setMetodo('contrasena')}
            />
            <span>Definir una contraseña temporal</span>
          </label>
        </fieldset>
        {metodo === 'contrasena' && (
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
        )}
        {crear.error && !Object.keys(v).some((k) => err(k)) && (
          <div className="md:col-span-2">
            <Aviso tono="error">{crear.error.message}</Aviso>
          </div>
        )}
        <div className="flex flex-wrap gap-3 md:col-span-2">
          <Boton type="submit" cargando={crear.isPending}>
            {metodo === 'invitacion' ? 'Crear y enviar invitación' : 'Crear usuario'}
          </Boton>
          <Boton type="button" variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function CampoRol({
  role,
  onRole,
  className,
}: {
  role: Role;
  onRole: (r: Role) => void;
  className?: string;
}) {
  return (
    <Campo etiqueta="Rol" className={className}>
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
  );
}

/** Privilege an administrator grants to some auditors: confirm norms pending legal validation. */
function CasillaValidarNormas({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-2 text-ink">
      <input
        type="checkbox"
        className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-teal-profundo)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        Puede validar normas
        <span className="block text-sm text-metadatos">
          Marca como validadas las normas que aparecen “Por validar” en el marco legal, o les quita
          la validación.
        </span>
      </span>
    </label>
  );
}

type Modo = 'ver' | 'editar' | 'contrasena' | 'eliminar';

function FilaUsuario({ usuario }: { usuario: UserDto }) {
  const { user } = useAuth();
  const invalidar = useInvalidarUsuarios();
  const [modo, setModo] = useState<Modo>('ver');
  const [v, setV] = useState({
    nombre: usuario.nombre,
    cargo: usuario.cargo ?? '',
    role: usuario.role,
    puedeValidarNormas: usuario.puedeValidarNormas,
    sedeId: usuario.sedeId ?? '',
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
              {usuario.role === 'AUDITOR' && usuario.puedeValidarNormas && (
                <Chip
                  variante="teal"
                  icono={<Scale aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />}
                >
                  Valida normas
                </Chip>
              )}
              {!usuario.activo && <Chip variante="naranja">Inactivo</Chip>}
              {usuario.estadoCuenta === 'INVITADO' && (
                <Chip variante="naranja">{estadoCuentaLabel.INVITADO}</Chip>
              )}
            </div>
            <p className="mt-1 text-sm text-metadatos">
              {usuario.email}
              {usuario.cargo && ` · ${usuario.cargo}`}
              {' · '}
              {usuario.sede ? textoUbicacion(usuario.sede, usuario.area) : 'Sin sede asignada'}
            </p>
            <p className="text-sm text-metadatos">
              {usuario.estadoCuenta === 'INVITADO'
                ? 'Aún no crea su contraseña con el enlace del correo'
                : usuario.lastLoginAt
                  ? `Último ingreso: ${formatoFechaHora(usuario.lastLoginAt)}`
                  : 'Aún no ha ingresado'}
            </p>
            {modo === 'ver' && usuario.estadoCuenta === 'INVITADO' && usuario.activo && (
              <div className="mt-3">
                <ReenviarInvitacion userId={usuario.id} />
              </div>
            )}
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
                puedeValidarNormas: v.role === 'AUDITOR' && v.puedeValidarNormas,
                // Site and area travel together; the area must belong to the site.
                ...(v.sedeId ? { sedeId: v.sedeId, areaId: v.areaId } : {}),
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
            <div className="flex flex-col gap-2 md:col-span-2">
              <CampoRol role={v.role} onRole={(role) => setV((s) => ({ ...s, role }))} />
              {v.role === 'AUDITOR' && (
                <CasillaValidarNormas
                  checked={v.puedeValidarNormas}
                  onChange={(puedeValidarNormas) => setV((s) => ({ ...s, puedeValidarNormas }))}
                />
              )}
            </div>
            <CamposUbicacion
              modo="formulario"
              areaRequerida
              sedeId={v.sedeId}
              areaId={v.areaId}
              onChange={(u) => setV((s) => ({ ...s, ...u }))}
              errorSede={errorDeCampo(actualizar.error, 'sedeId')}
              errorArea={errorDeCampo(actualizar.error, 'areaId')}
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
