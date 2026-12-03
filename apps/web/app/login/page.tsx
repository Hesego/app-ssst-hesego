'use client';

import { loginSchema } from '@hesego/shared';
import { LogIn, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Logo, MarcaDeAgua, ReglaColor } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Aviso, Campo, Entrada } from '@/components/ui/form';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const { login, estado } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (estado === 'autenticado') router.replace('/');
  }, [estado, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorGeneral(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrores(
        Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])),
      );
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      await login(parsed.data.email, parsed.data.password);
      router.replace('/');
    } catch (error) {
      setErrorGeneral(
        error instanceof ApiError ? error.message : 'No pudimos iniciar sesión. Intenta de nuevo.',
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Space for a real photo provided by Hesego, with a 55% navy veil because it carries text. */}
      <section className="relative hidden overflow-hidden bg-navy lg:flex lg:flex-col lg:justify-between lg:p-12">
        {/* TODO: foto real del equipo en campo (sin fotos de banco ni IA). Colócala en /public/brand/login.jpg */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: 'rgb(14 74 87 / 0.55)' }}
        />
        <div className="relative">
          <Logo variante="blanco" alto={96} className="-m-6" />
        </div>
        <div className="relative max-w-lg">
          <p className="etiqueta text-sm text-navy-kicker">Seguridad y salud en el trabajo</p>
          <h1 className="titular mt-3 text-5xl text-navy-texto xl:text-6xl">
            Cada condición segura cuenta
          </h1>
          <ReglaColor className="mt-5" ancho={180} />
          <p className="mt-5 text-lg text-navy-texto-suave">
            Auditorías legales, inspecciones en campo y planes de acción de toda la cuadrilla en un
            solo lugar.
          </p>
        </div>
      </section>

      <section className="relative flex items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
        <MarcaDeAgua className="-right-24 -bottom-28" />
        <div className="relative w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo alto={80} className="-m-5" />
          </div>
          <p className="etiqueta text-sm text-naranja-profundo">SST Hesego</p>
          <h2 className="titular mt-2 text-4xl">Ingresa a tu cuenta</h2>
          <ReglaColor className="mt-4" ancho={120} />

          <form onSubmit={onSubmit} noValidate className="mt-8 flex flex-col gap-5">
            {errorGeneral && <Aviso tono="error">{errorGeneral}</Aviso>}
            <Campo etiqueta="Correo" error={errores.email}>
              {(props) => (
                <Entrada
                  {...props}
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@hesegoingenieria.com"
                />
              )}
            </Campo>
            <Campo etiqueta="Contraseña" error={errores.password}>
              {(props) => (
                <Entrada
                  {...props}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Campo>
            <Boton
              type="submit"
              cargando={enviando}
              icono={<LogIn aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            >
              Ingresar
            </Boton>
            <p className="text-sm text-metadatos">
              ¿Olvidaste tu contraseña? Pide al administrador que la restablezca.
            </p>
            <Link
              href="/instalar"
              className="flex items-center gap-2 text-sm font-bold text-teal-profundo underline underline-offset-4"
            >
              <Smartphone aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
              Instala la app en tu celular
            </Link>
          </form>
        </div>
      </section>
    </main>
  );
}
