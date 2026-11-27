'use client';

import { PASSWORD_MIN_LENGTH, roleLabel } from '@hesego/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { TituloPagina } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Aviso, Campo, Entrada } from '@/components/ui/form';
import { api, errorDeCampo } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function CuentaPage() {
  const { user, logout } = useAuth();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const cambiar = useMutation({
    mutationFn: () =>
      api<void>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword: actual, newPassword: nueva },
      }),
  });
  const noCoincide = confirmacion.length > 0 && confirmacion !== nueva;

  return (
    <>
      <TituloPagina kicker="Mi cuenta" titulo={user?.nombre ?? 'Mi cuenta'}>
        {user && `${user.email} · ${roleLabel[user.role]}`}
      </TituloPagina>
      <Tarjeta acento="teal" className="max-w-xl p-5 pt-6">
        <p className="titular text-xl">Cambiar contraseña</p>
        {cambiar.isSuccess ? (
          <div className="mt-4 flex flex-col gap-4">
            <Aviso tono="exito" titulo="Contraseña cambiada">
              Por seguridad cerramos tus sesiones. Ingresa de nuevo con la nueva contraseña.
            </Aviso>
            <div>
              <Boton onClick={() => void logout()}>Ingresar de nuevo</Boton>
            </div>
          </div>
        ) : (
          <form
            className="mt-4 flex flex-col gap-4"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!noCoincide) cambiar.mutate();
            }}
          >
            <Campo
              etiqueta="Contraseña actual"
              error={errorDeCampo(cambiar.error, 'currentPassword')}
            >
              {(p) => (
                <Entrada
                  {...p}
                  type="password"
                  autoComplete="current-password"
                  value={actual}
                  onChange={(e) => setActual(e.target.value)}
                  required
                />
              )}
            </Campo>
            <Campo
              etiqueta="Nueva contraseña"
              ayuda={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres.`}
              error={errorDeCampo(cambiar.error, 'newPassword')}
            >
              {(p) => (
                <Entrada
                  {...p}
                  type="password"
                  autoComplete="new-password"
                  value={nueva}
                  onChange={(e) => setNueva(e.target.value)}
                  minLength={PASSWORD_MIN_LENGTH}
                  required
                />
              )}
            </Campo>
            <Campo
              etiqueta="Confirma la nueva contraseña"
              error={noCoincide ? 'Las contraseñas no coinciden. Escríbela de nuevo.' : undefined}
            >
              {(p) => (
                <Entrada
                  {...p}
                  type="password"
                  autoComplete="new-password"
                  value={confirmacion}
                  onChange={(e) => setConfirmacion(e.target.value)}
                  required
                />
              )}
            </Campo>
            {cambiar.error &&
              !errorDeCampo(cambiar.error, 'currentPassword') &&
              !errorDeCampo(cambiar.error, 'newPassword') && (
                <Aviso tono="error">{cambiar.error.message}</Aviso>
              )}
            <div>
              <Boton type="submit" disabled={noCoincide} cargando={cambiar.isPending}>
                Cambiar contraseña
              </Boton>
            </div>
          </form>
        )}
      </Tarjeta>
    </>
  );
}
