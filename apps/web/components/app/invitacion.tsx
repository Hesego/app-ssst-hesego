'use client';

import type { InvitacionResultadoDto } from '@hesego/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Send } from 'lucide-react';
import { useState } from 'react';
import { Boton } from '@/components/ui/button';
import { Aviso, Entrada } from '@/components/ui/form';
import { api } from '@/lib/api';
import { formatoFechaHora } from '@/lib/format';

/**
 * What happened with an invitation: the email went out, or (mail off or failed) the link to
 * share another way, for example by WhatsApp.
 */
export function ResultadoInvitacion({ resultado }: { resultado: InvitacionResultadoDto }) {
  const vence = formatoFechaHora(resultado.expiraAt);
  if (resultado.correoEnviado || !resultado.enlace) {
    return (
      <Aviso tono="exito" titulo="Invitación enviada">
        Le enviamos a {resultado.user.nombre} un correo a <strong>{resultado.user.email}</strong>{' '}
        para que cree su contraseña. El enlace vence el {vence}.
      </Aviso>
    );
  }
  return (
    <Aviso titulo="El correo aún no sale: lo seguimos intentando">
      <p>
        {resultado.user.nombre} quedó registrado. El correo a{' '}
        <strong>{resultado.user.email}</strong> quedó en cola y el sistema lo reintenta solo cada
        pocos minutos hasta que el servidor de correo lo acepte. Si lo necesitas ya, copia este
        enlace y envíaselo por otro medio, por ejemplo por WhatsApp. Sirve una sola vez y vence el{' '}
        {vence}.
      </p>
      {resultado.errorCorreo && (
        <p className="mt-2 text-base">
          <strong>Motivo:</strong> {resultado.errorCorreo}
        </p>
      )}
      <CopiarEnlace enlace={resultado.enlace} />
    </Aviso>
  );
}

function CopiarEnlace({ enlace }: { enlace: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
    } catch {
      // Without clipboard access the link stays selectable in the field.
      setCopiado(false);
    }
  }
  return (
    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
      <Entrada
        readOnly
        value={enlace}
        aria-label="Enlace para crear la contraseña"
        onFocus={(e) => e.currentTarget.select()}
        className="text-sm"
      />
      <Boton
        type="button"
        variante="secundario"
        onClick={() => void copiar()}
        icono={
          copiado ? (
            <Check aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          ) : (
            <Copy aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
          )
        }
      >
        {copiado ? 'Enlace copiado' : 'Copiar enlace'}
      </Boton>
    </div>
  );
}

/** "Reenviar invitación": a new link by email; the previous ones stop working. */
export function ReenviarInvitacion({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const reenviar = useMutation({
    mutationFn: () =>
      api<InvitacionResultadoDto>(`/users/${userId}/invitacion`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Boton
          type="button"
          variante="secundario"
          cargando={reenviar.isPending}
          onClick={() => reenviar.mutate()}
          icono={<Send aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        >
          Reenviar invitación
        </Boton>
      </div>
      {reenviar.data && <ResultadoInvitacion resultado={reenviar.data} />}
      {reenviar.error && <Aviso tono="error">{reenviar.error.message}</Aviso>}
    </div>
  );
}
