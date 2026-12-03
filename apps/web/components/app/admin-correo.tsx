'use client';

import type { CorreoEstadoDto, CorreoPruebaDto, CorreoSalienteDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailCheck, RefreshCw, Send } from 'lucide-react';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Aviso } from '@/components/ui/form';
import { Cargando } from '@/components/ui/states';
import { api } from '@/lib/api';
import { formatoFechaHora } from '@/lib/format';

const QUERY_CORREO = ['correo', 'estado'] as const;

const TIPO: Record<string, string> = {
  INVITACION: 'Invitación',
  ACCION_VENCIDA: 'Acción vencida',
  PRUEBA: 'Prueba',
};

/** Mail health: the exact error when it fails, the queue and a test email. */
export function AdminCorreo() {
  const queryClient = useQueryClient();
  const estado = useQuery({
    queryKey: QUERY_CORREO,
    queryFn: () => api<CorreoEstadoDto>('/correo/estado'),
    refetchInterval: 60_000,
  });
  const prueba = useMutation({
    mutationFn: () => api<CorreoPruebaDto>('/correo/prueba', { method: 'POST' }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: QUERY_CORREO }),
  });
  const reintentar = useMutation({
    mutationFn: () => api<CorreoEstadoDto>('/correo/reintentar', { method: 'POST' }),
    onSuccess: (data) => queryClient.setQueryData(QUERY_CORREO, data),
  });

  if (estado.isPending)
    return <Cargando texto="Revisando la conexión con el servidor de correo…" />;
  if (estado.error) return <Aviso tono="error">{estado.error.message}</Aviso>;
  const e = estado.data;

  return (
    <div className="flex flex-col gap-6">
      <Tarjeta acento={e.conexion.ok ? 'verde' : 'danger'} className="flex flex-col gap-4 p-5 pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-bold">Servidor de correo</h2>
          {e.conexion.ok ? (
            <Chip variante="verde">Conectado</Chip>
          ) : (
            <Chip variante="danger">Sin conexión</Chip>
          )}
          {e.pendientes > 0 && (
            <Chip variante="naranja">
              {e.pendientes === 1 ? '1 correo en cola' : `${e.pendientes} correos en cola`}
            </Chip>
          )}
        </div>
        <p className="text-texto-secundario">
          {e.servidor} · usuario {e.usuario ?? 'sin definir'} · remitente {e.remitente}
        </p>
        {!e.conexion.ok && e.conexion.error && (
          <Aviso tono="error" titulo="Qué pasa y cómo resolverlo">
            {e.conexion.error}
          </Aviso>
        )}
        <p className="text-texto-secundario">
          Si un correo no sale, queda en cola y se reintenta solo cada pocos minutos hasta que el
          servidor lo acepte. Ningún correo se pierde por una falla momentánea.
        </p>
        <div className="flex flex-wrap gap-3">
          <Boton
            type="button"
            cargando={prueba.isPending}
            onClick={() => prueba.mutate()}
            icono={<Send aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
          >
            Enviar correo de prueba
          </Boton>
          {e.pendientes > 0 && (
            <Boton
              type="button"
              variante="secundario"
              cargando={reintentar.isPending}
              onClick={() => reintentar.mutate()}
              icono={<RefreshCw aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            >
              Reintentar ahora
            </Boton>
          )}
        </div>
        {prueba.data &&
          (prueba.data.enviado ? (
            <Aviso tono="exito" titulo="Correo de prueba enviado">
              Revisa la bandeja de <strong>{prueba.data.para}</strong> (y la carpeta de spam).
            </Aviso>
          ) : (
            <Aviso tono="error" titulo="El correo de prueba no salió">
              {prueba.data.error} Quedó en cola y se reintenta solo.
            </Aviso>
          ))}
        {(prueba.error ?? reintentar.error) && (
          <Aviso tono="error">{(prueba.error ?? reintentar.error)?.message}</Aviso>
        )}
      </Tarjeta>

      <section aria-labelledby="correos-recientes">
        <h2 id="correos-recientes" className="etiqueta mb-3 text-sm text-texto-secundario">
          Últimos correos
        </h2>
        {e.recientes.length === 0 ? (
          <p className="text-texto-secundario">
            Aún no se ha enviado ningún correo. Invita a un usuario o envía un correo de prueba.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {e.recientes.map((c) => (
              <FilaCorreo key={c.id} correo={c} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function FilaCorreo({ correo: c }: { correo: CorreoSalienteDto }) {
  const estado = c.enviadoAt ? (
    <Chip
      variante="verde"
      icono={<MailCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />}
    >
      Enviado
    </Chip>
  ) : c.abandonadoAt ? (
    <Chip>Descartado</Chip>
  ) : (
    <Chip variante="naranja">En cola</Chip>
  );
  return (
    <li className="rounded-xl border-[1.5px] border-linea bg-blanco px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {estado}
        <span className="font-bold">{TIPO[c.tipo] ?? c.tipo}</span>
        <span className="text-texto-secundario">para {c.para}</span>
      </div>
      <p className="mt-1 text-sm text-metadatos">
        {c.enviadoAt
          ? `Enviado el ${formatoFechaHora(c.enviadoAt)}`
          : c.abandonadoAt
            ? `Descartado el ${formatoFechaHora(c.abandonadoAt)}: el enlace ya no servía o pasaron 72 horas`
            : `Próximo intento: ${formatoFechaHora(c.proximoIntentoAt)}`}
        {` · ${c.intentos} ${c.intentos === 1 ? 'intento' : 'intentos'}`}
      </p>
      {!c.enviadoAt && c.ultimoError && (
        <p className="mt-1 text-sm text-ink">
          <strong>Último error:</strong> {c.ultimoError}
        </p>
      )}
    </li>
  );
}
