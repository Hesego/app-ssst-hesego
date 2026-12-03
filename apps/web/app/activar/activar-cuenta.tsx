'use client';

import { activarCuentaSchema, PASSWORD_MIN_LENGTH, type InvitacionInfoDto } from '@hesego/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { Logo, MarcaDeAgua, ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Aviso, Campo, Entrada } from '@/components/ui/form';
import { Cargando } from '@/components/ui/states';
import { activarCuenta, api } from '@/lib/api';
import { formatoFechaHora } from '@/lib/format';
import { tokenDelEnlace } from '@/lib/invitacion';

// The token travels after "#" in the link, so it never reaches the server logs.
const sinSuscripcion = () => () => {};
const leerToken = () => tokenDelEnlace(window.location.hash);

export function ActivarCuenta() {
  // undefined while rendering on the server; null when the link has no token.
  const token = useSyncExternalStore(sinSuscripcion, leerToken, () => undefined);

  return (
    <main className="relative flex min-h-dvh justify-center overflow-hidden px-4 py-10 sm:px-8">
      <MarcaDeAgua className="-right-24 -bottom-28" />
      <div className="relative w-full max-w-md">
        <Logo alto={80} className="-m-5 mb-6" />
        <p className="etiqueta text-sm text-naranja-profundo">SST Hesego</p>
        <h1 className="titular mt-2 text-4xl">Crea tu contraseña</h1>
        <ReglaColor className="mt-4" ancho={120} />
        {token === undefined ? (
          <Cargando texto="Revisando tu enlace…" />
        ) : token === null ? (
          <EnlaceInvalido mensaje="Este enlace está incompleto. Ábrelo de nuevo desde el botón del correo." />
        ) : (
          <Formulario token={token} />
        )}
      </div>
    </main>
  );
}

function Formulario({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [errores, setErrores] = useState<{ password?: string; confirmacion?: string }>({});

  const info = useQuery({
    queryKey: ['invitacion', token],
    queryFn: () =>
      api<InvitacionInfoDto>('/auth/invitacion', { method: 'POST', body: { token } }, false),
    retry: false,
  });
  const activar = useMutation({
    mutationFn: () => activarCuenta(token, password),
    onSuccess: () => router.replace('/'),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = activarCuentaSchema.safeParse({ token, password });
    const nuevos: typeof errores = {};
    if (!parsed.success) {
      nuevos.password = parsed.error.issues.find((i) => i.path[0] === 'password')?.message;
    }
    if (password !== confirmacion) {
      nuevos.confirmacion = 'Las dos contraseñas no coinciden. Escríbela igual en ambos campos.';
    }
    setErrores(nuevos);
    if (nuevos.password || nuevos.confirmacion) return;
    activar.mutate();
  }

  if (info.isLoading) return <Cargando texto="Revisando tu enlace…" />;
  if (info.error) return <EnlaceInvalido mensaje={info.error.message} />;
  if (!info.data) return null;

  return (
    <>
      <p className="mt-5 text-texto-secundario">
        Hola, {info.data.nombre}. Crea una contraseña para entrar a SST Hesego con{' '}
        <strong className="text-ink">{info.data.email}</strong>. Ahí verás tus hallazgos y podrás
        registrar las evidencias de tus acciones.
      </p>
      <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-5">
        {activar.error && <Aviso tono="error">{activar.error.message}</Aviso>}
        {/* Lets password managers save the new password with the right account. */}
        <input type="hidden" name="username" autoComplete="username" value={info.data.email} />
        <Campo
          etiqueta="Nueva contraseña"
          ayuda={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres. Una frase que recuerdes funciona bien.`}
          error={errores.password}
        >
          {(props) => (
            <Entrada
              {...props}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Campo>
        <Campo etiqueta="Repite la contraseña" error={errores.confirmacion}>
          {(props) => (
            <Entrada
              {...props}
              type="password"
              autoComplete="new-password"
              value={confirmacion}
              onChange={(e) => setConfirmacion(e.target.value)}
            />
          )}
        </Campo>
        <Boton
          type="submit"
          cargando={activar.isPending}
          icono={<KeyRound aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        >
          Crear contraseña y entrar
        </Boton>
        <p className="text-sm text-metadatos">
          El enlace sirve una sola vez y vence el {formatoFechaHora(info.data.expiraAt)}.
        </p>
      </form>
    </>
  );
}

function EnlaceInvalido({ mensaje }: { mensaje: string }) {
  return (
    <Tarjeta acento="naranja" className="mt-8 flex flex-col gap-4 p-6 pt-7">
      <p className="text-ink">{mensaje}</p>
      <p className="text-sm text-metadatos">Si ya creaste tu contraseña, entra con tu correo.</p>
      <Link href="/login" className="font-bold text-teal-profundo underline underline-offset-4">
        Ir a iniciar sesión
      </Link>
    </Tarjeta>
  );
}
