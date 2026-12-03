'use client';

import {
  roleLabel,
  type InvitacionResultadoDto,
  type InvitarUsuarioInput,
  type UserDto,
} from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useId, useState } from 'react';
import { Boton } from '@/components/ui/button';
import { Aviso, Campo, Entrada, Selector } from '@/components/ui/form';
import { api, ApiError, errorDeCampo } from '@/lib/api';
import { CamposUbicacion, type Ubicacion } from './campos-ubicacion';
import { ResultadoInvitacion } from './invitacion';

export const QUERY_AUDITADOS = ['users', { role: 'AUDITADO' }] as const;

/** "Ana Gómez · Supervisora": the job title tells apart two people with the same name. */
const opcion = (u: UserDto) =>
  `${u.nombre}${u.cargo ? ` · ${u.cargo}` : ''}${u.estadoCuenta === 'INVITADO' ? ' (invitación pendiente)' : ''}`;

/**
 * "Responsable" of a legal requirement: a registered person with role AUDITADO. An audit has one
 * auditor and one or many responsibles, so each requirement picks its own. When the person is not
 * in the platform yet, "Registrar responsable" opens a short form right here: they get an email
 * to set their password and are selected for this requirement.
 */
export function SelectorResponsable({
  value,
  onChange,
  ubicacion,
  editable,
  guardado,
  ayuda,
}: {
  value: string;
  onChange: (userId: string) => void;
  /** Site and area of the audit: the new person's defaults. */
  ubicacion: Ubicacion;
  editable: boolean;
  /** The saved responsible, still shown if they left the active list. */
  guardado: { id: string; nombre: string } | null;
  ayuda?: string;
}) {
  const [registrando, setRegistrando] = useState(false);
  const [resultado, setResultado] = useState<InvitacionResultadoDto | null>(null);
  const auditados = useQuery({
    queryKey: QUERY_AUDITADOS,
    queryFn: () => api<UserDto[]>('/users?role=AUDITADO'),
    enabled: editable,
  });
  const ausente = guardado && !auditados.data?.some((u) => u.id === guardado.id);

  return (
    <div className="flex flex-col gap-3">
      <Campo
        etiqueta="Responsable"
        ayuda={
          ayuda ??
          (editable && auditados.data?.length === 0
            ? 'Aún no hay personas con rol Auditado. Regístrala con “Registrar responsable”.'
            : undefined)
        }
        error={auditados.error?.message}
      >
        {(props) => (
          <Selector
            {...props}
            value={value}
            disabled={!editable}
            onChange={(e) => {
              setResultado(null);
              onChange(e.target.value);
            }}
          >
            <option value="">
              {editable ? 'Quién responde por el requisito' : 'Sin responsable'}
            </option>
            {ausente && <option value={guardado.id}>{guardado.nombre}</option>}
            {auditados.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {opcion(u)}
              </option>
            ))}
          </Selector>
        )}
      </Campo>

      {resultado && <ResultadoInvitacion resultado={resultado} />}

      {editable &&
        (registrando ? (
          <RegistrarResponsable
            ubicacion={ubicacion}
            onCancelar={() => setRegistrando(false)}
            onRegistrado={(r) => {
              setRegistrando(false);
              setResultado(r);
              onChange(r.user.id);
            }}
          />
        ) : (
          <div>
            <Boton
              type="button"
              variante="fantasma"
              className="px-0"
              onClick={() => setRegistrando(true)}
              icono={<UserPlus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            >
              Registrar responsable
            </Boton>
          </div>
        ))}
    </div>
  );
}

/** Not a <form>: it lives inside the requirement card, next to other controls. */
function RegistrarResponsable({
  ubicacion: inicial,
  onCancelar,
  onRegistrado,
}: {
  ubicacion: Ubicacion;
  onCancelar: () => void;
  onRegistrado: (r: InvitacionResultadoDto) => void;
}) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [cargo, setCargo] = useState('');
  const [ubicacion, setUbicacion] = useState<Ubicacion>(inicial);

  const registrar = useMutation({
    mutationFn: () =>
      api<InvitacionResultadoDto>('/users/invitaciones', {
        method: 'POST',
        body: {
          email,
          nombre,
          cargo: cargo || null,
          role: 'AUDITADO',
          puedeValidarNormas: false,
          sedeId: ubicacion.sedeId,
          areaId: ubicacion.areaId || null,
        } satisfies InvitarUsuarioInput,
      }),
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      onRegistrado(r);
    },
  });
  const tituloId = useId();
  const errorGeneral =
    registrar.error instanceof ApiError && !registrar.error.errors ? registrar.error.message : null;

  return (
    <section
      aria-labelledby={tituloId}
      className="rounded-xl border-[1.5px] border-dashed border-teal-profundo/40 bg-blanco p-4 sm:p-5"
    >
      <h3 id={tituloId} className="etiqueta text-sm text-teal-profundo">
        Registrar responsable
      </h3>
      <p className="mt-1 text-sm text-texto-secundario">
        Le llegará un correo para crear su contraseña. Con ella podrá entrar a ver sus hallazgos y
        registrar las evidencias de sus acciones.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Campo etiqueta="Correo" error={errorDeCampo(registrar.error, 'email')}>
          {(props) => (
            <Entrada
              {...props}
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@empresa.com"
            />
          )}
        </Campo>
        <Campo etiqueta="Nombre completo" error={errorDeCampo(registrar.error, 'nombre')}>
          {(props) => (
            <Entrada
              {...props}
              autoComplete="off"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          )}
        </Campo>
        <Campo etiqueta="Cargo (opcional)" error={errorDeCampo(registrar.error, 'cargo')}>
          {(props) => (
            <Entrada {...props} value={cargo} onChange={(e) => setCargo(e.target.value)} />
          )}
        </Campo>
        <div className="flex flex-col gap-1.5">
          <p className="etiqueta text-xs text-texto-secundario">Rol</p>
          <p className="flex min-h-11 items-center text-ink">{roleLabel.AUDITADO}</p>
        </div>
        <CamposUbicacion
          modo="formulario"
          {...ubicacion}
          onChange={setUbicacion}
          errorSede={errorDeCampo(registrar.error, 'sedeId')}
          errorArea={errorDeCampo(registrar.error, 'areaId')}
        />
      </div>
      {errorGeneral && (
        <div className="mt-4">
          <Aviso tono="error">{errorGeneral}</Aviso>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Boton
          type="button"
          cargando={registrar.isPending}
          disabled={!email || !nombre || !ubicacion.sedeId}
          onClick={() => registrar.mutate()}
          icono={<UserPlus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        >
          Registrar y enviar invitación
        </Boton>
        <Boton type="button" variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
