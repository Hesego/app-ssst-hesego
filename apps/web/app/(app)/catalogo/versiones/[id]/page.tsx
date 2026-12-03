'use client';

import type { BloqueDto, CriterioDto, VersionDetalleDto } from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { TituloPagina } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { NumeroSeccion } from '@/components/ui/figures';
import { AreaTexto, Aviso, Campo, Entrada } from '@/components/ui/form';
import { Cargando } from '@/components/ui/states';
import { api } from '@/lib/api';

type Mutar = (
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
) => Promise<unknown>;

const normasATexto = (c?: CriterioDto) => (c?.normas ?? []).map((n) => n.nombre).join('; ');
const textoANormas = (t: string) =>
  t
    .split(/[;\n]/)
    .map((n) => n.trim())
    .filter(Boolean);

function mover<T>(lista: T[], index: number, delta: number): T[] {
  const copia = [...lista];
  const [item] = copia.splice(index, 1);
  copia.splice(index + delta, 0, item!);
  return copia;
}

export default function VersionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const key = ['catalogo', 'version', id];
  const query = useQuery({
    queryKey: key,
    queryFn: () => api<VersionDetalleDto>(`/catalogo/versiones/${id}`),
  });

  const mutacion = useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: 'POST' | 'PATCH' | 'DELETE';
      body?: unknown;
    }) => api<VersionDetalleDto | undefined>(path, { method, body }),
    onSuccess: (data) => {
      if (data) queryClient.setQueryData(key, data);
      void queryClient.invalidateQueries({ queryKey: ['catalogo', 'formatos'] });
    },
  });
  const mutar: Mutar = (path, method, body) => mutacion.mutateAsync({ path, method, body });

  if (query.isLoading) return <Cargando />;
  if (query.error) return <Aviso tono="error">{query.error.message}</Aviso>;
  const v = query.data;
  if (!v) return null;
  const editable = v.estado === 'BORRADOR';

  return (
    <>
      <TituloPagina
        kicker={`${v.formato.codigo} · versión ${v.version}`}
        titulo={editable ? 'Borrador de lista' : 'Lista de chequeo'}
        acciones={
          editable && (
            <>
              <Boton
                icono={<Send aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
                cargando={mutacion.isPending}
                onClick={() => void mutar(`/catalogo/versiones/${v.id}/publicar`, 'POST')}
              >
                Publicar versión
              </Boton>
              <Boton
                variante="fantasma"
                onClick={() =>
                  void mutar(`/catalogo/versiones/${v.id}`, 'DELETE').then(() =>
                    router.push('/catalogo'),
                  )
                }
              >
                Descartar borrador
              </Boton>
            </>
          )
        }
      >
        {v.formato.nombre}. {v.bloques} bloques y {v.criterios} criterios.
        {v.estado === 'VIGENTE' &&
          ' Esta es la versión vigente: para cambiarla, crea un borrador desde Listas de chequeo.'}
        {v.estado === 'ARCHIVADA' &&
          ' Versión archivada: se conserva para consultar las auditorías que la usaron.'}
        {editable &&
          ' Al publicar, pasa a ser la vigente y la anterior se archiva. Las auditorías ya hechas no cambian.'}
      </TituloPagina>

      <p className="mb-6">
        <Link href="/catalogo" className="text-teal-profundo underline">
          Volver a las listas de chequeo
        </Link>
      </p>

      {mutacion.error && (
        <div className="mb-6">
          <Aviso tono="error">{mutacion.error.message}</Aviso>
        </div>
      )}

      <div className="flex flex-col gap-6">
        {v.bloquesDetalle.map((b, index) => (
          <BloqueEditor
            key={b.id}
            bloque={b}
            editable={editable}
            mutar={mutar}
            onMover={(delta) =>
              void mutar(`/catalogo/versiones/${v.id}/bloques/orden`, 'POST', {
                ids: mover(v.bloquesDetalle, index, delta).map((x) => x.id),
              })
            }
            primero={index === 0}
            ultimo={index === v.bloquesDetalle.length - 1}
          />
        ))}
        {editable && <NuevoBloque versionId={v.id} mutar={mutar} />}
      </div>
    </>
  );
}

function BloqueEditor({
  bloque,
  editable,
  mutar,
  onMover,
  primero,
  ultimo,
}: {
  bloque: BloqueDto;
  editable: boolean;
  mutar: Mutar;
  onMover: (delta: number) => void;
  primero: boolean;
  ultimo: boolean;
}) {
  const [editandoTitulo, setEditandoTitulo] = useState(false);
  const [titulo, setTitulo] = useState(bloque.titulo);
  const [agregando, setAgregando] = useState(false);

  return (
    <Tarjeta acento="teal" className="p-5 pt-7">
      <div className="flex flex-wrap items-center gap-3">
        <NumeroSeccion numero={bloque.orden} />
        {editandoTitulo ? (
          <form
            className="flex flex-1 flex-wrap gap-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void mutar(`/catalogo/bloques/${bloque.id}`, 'PATCH', { titulo }).then(() =>
                setEditandoTitulo(false),
              );
            }}
          >
            <Entrada
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              aria-label="Título del bloque"
              className="flex-1"
            />
            <Boton type="submit" variante="secundario">
              Guardar
            </Boton>
          </form>
        ) : (
          <h2 className="titular min-w-0 flex-1 basis-48 text-xl">{bloque.titulo}</h2>
        )}
        <Chip>{bloque.clave}</Chip>
        {editable && !editandoTitulo && (
          <div className="ml-auto flex gap-1">
            <IconoBoton
              etiqueta="Editar título"
              onClick={() => setEditandoTitulo(true)}
              icono={Pencil}
            />
            <IconoBoton
              etiqueta="Subir bloque"
              onClick={() => onMover(-1)}
              icono={ArrowUp}
              disabled={primero}
            />
            <IconoBoton
              etiqueta="Bajar bloque"
              onClick={() => onMover(1)}
              icono={ArrowDown}
              disabled={ultimo}
            />
            <IconoBoton
              etiqueta="Eliminar bloque"
              onClick={() => void mutar(`/catalogo/bloques/${bloque.id}`, 'DELETE')}
              icono={Trash2}
            />
          </div>
        )}
      </div>

      <ol className="mt-5 flex flex-col divide-y-[1.5px] divide-linea">
        {bloque.criterios.map((c, index) => (
          <CriterioFila
            key={c.id}
            criterio={c}
            editable={editable}
            mutar={mutar}
            onMover={(delta) =>
              void mutar(`/catalogo/bloques/${bloque.id}/criterios/orden`, 'POST', {
                ids: mover(bloque.criterios, index, delta).map((x) => x.id),
              })
            }
            primero={index === 0}
            ultimo={index === bloque.criterios.length - 1}
          />
        ))}
      </ol>
      {bloque.criterios.length === 0 && (
        <p className="mt-3 text-sm text-metadatos">
          Este bloque aún no tiene criterios. Agrega el primero.
        </p>
      )}

      {editable &&
        (agregando ? (
          <CriterioFormulario
            onCancelar={() => setAgregando(false)}
            onGuardar={(body) =>
              mutar(`/catalogo/bloques/${bloque.id}/criterios`, 'POST', body).then(() =>
                setAgregando(false),
              )
            }
          />
        ) : (
          <div className="mt-4">
            <Boton
              variante="secundario"
              icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
              onClick={() => setAgregando(true)}
            >
              Agregar criterio
            </Boton>
          </div>
        ))}
    </Tarjeta>
  );
}

function CriterioFila({
  criterio,
  editable,
  mutar,
  onMover,
  primero,
  ultimo,
}: {
  criterio: CriterioDto;
  editable: boolean;
  mutar: Mutar;
  onMover: (delta: number) => void;
  primero: boolean;
  ultimo: boolean;
}) {
  const [editando, setEditando] = useState(false);
  if (editando) {
    return (
      <li className="py-4">
        <CriterioFormulario
          criterio={criterio}
          onCancelar={() => setEditando(false)}
          onGuardar={(body) =>
            mutar(`/catalogo/criterios/${criterio.id}`, 'PATCH', body).then(() =>
              setEditando(false),
            )
          }
        />
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-start gap-3 py-4">
      <span className="cifra w-8 pt-0.5 text-lg text-metadatos">{criterio.orden}</span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-bold leading-snug">{criterio.texto}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip>{criterio.clave}</Chip>
          {criterio.esAbierto && <Chip>Campo abierto</Chip>}
          {criterio.requiereValidacionJuridica && (
            <Chip variante="naranja">Validación jurídica</Chip>
          )}
          {criterio.normas.map((n) => (
            <Chip key={n.id} variante={n.requiereValidacionJuridica ? 'naranja' : 'neutro'}>
              {n.nombre}
            </Chip>
          ))}
        </div>
        {criterio.notaValidacion && (
          <p className="mt-2 text-sm text-naranja-profundo">{criterio.notaValidacion}</p>
        )}
      </div>
      {editable && (
        <div className="ml-auto flex gap-1">
          <IconoBoton etiqueta="Editar criterio" onClick={() => setEditando(true)} icono={Pencil} />
          <IconoBoton
            etiqueta="Subir criterio"
            onClick={() => onMover(-1)}
            icono={ArrowUp}
            disabled={primero}
          />
          <IconoBoton
            etiqueta="Bajar criterio"
            onClick={() => onMover(1)}
            icono={ArrowDown}
            disabled={ultimo}
          />
          <IconoBoton
            etiqueta="Eliminar criterio"
            onClick={() => void mutar(`/catalogo/criterios/${criterio.id}`, 'DELETE')}
            icono={Trash2}
          />
        </div>
      )}
    </li>
  );
}

function CriterioFormulario({
  criterio,
  onGuardar,
  onCancelar,
}: {
  criterio?: CriterioDto;
  onGuardar: (body: Record<string, unknown>) => Promise<unknown>;
  onCancelar: () => void;
}) {
  const [texto, setTexto] = useState(criterio?.texto ?? '');
  const [evidencias, setEvidencias] = useState(criterio?.evidenciasEsperadas ?? '');
  const [normas, setNormas] = useState(normasATexto(criterio));
  const [esAbierto, setEsAbierto] = useState(criterio?.esAbierto ?? false);
  const [validacion, setValidacion] = useState(criterio?.requiereValidacionJuridica ?? false);
  const [nota, setNota] = useState(criterio?.notaValidacion ?? '');
  const [guardando, setGuardando] = useState(false);

  return (
    <form
      className="mt-4 flex flex-col gap-4 rounded-xl bg-papel p-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setGuardando(true);
        void onGuardar({
          texto,
          evidenciasEsperadas: evidencias || null,
          normas: textoANormas(normas),
          esAbierto,
          requiereValidacionJuridica: validacion,
          notaValidacion: nota || null,
        }).finally(() => setGuardando(false));
      }}
    >
      <Campo etiqueta="Criterio a verificar">
        {(p) => (
          <AreaTexto
            {...p}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            required
            minLength={5}
          />
        )}
      </Campo>
      <Campo etiqueta="Evidencias esperadas">
        {(p) => (
          <AreaTexto {...p} value={evidencias} onChange={(e) => setEvidencias(e.target.value)} />
        )}
      </Campo>
      <Campo
        etiqueta="Marco legal"
        ayuda="Separa cada norma con punto y coma. Las normas nuevas quedan marcadas para validación jurídica."
      >
        {(p) => <Entrada {...p} value={normas} onChange={(e) => setNormas(e.target.value)} />}
      </Campo>
      <div className="flex flex-wrap gap-6">
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={esAbierto}
            onChange={(e) => setEsAbierto(e.target.checked)}
            className="h-5 w-5 accent-teal-profundo"
          />
          Campo abierto (“Otros”)
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={validacion}
            onChange={(e) => setValidacion(e.target.checked)}
            className="h-5 w-5 accent-teal-profundo"
          />
          Requiere validación jurídica
        </label>
      </div>
      {validacion && (
        <Campo etiqueta="Nota para jurídica">
          {(p) => <Entrada {...p} value={nota} onChange={(e) => setNota(e.target.value)} />}
        </Campo>
      )}
      <div className="flex gap-3">
        <Boton type="submit" cargando={guardando}>
          {criterio ? 'Guardar criterio' : 'Agregar criterio'}
        </Boton>
        <Boton type="button" variante="fantasma" onClick={onCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

function NuevoBloque({ versionId, mutar }: { versionId: string; mutar: Mutar }) {
  const [titulo, setTitulo] = useState('');
  return (
    <Tarjeta acento="naranja" className="p-5 pt-7">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void mutar(`/catalogo/versiones/${versionId}/bloques`, 'POST', { titulo }).then(() =>
            setTitulo(''),
          );
        }}
      >
        <Campo etiqueta="Nuevo bloque" className="min-w-64 flex-1">
          {(p) => (
            <Entrada
              {...p}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Título del bloque"
              required
              minLength={3}
            />
          )}
        </Campo>
        <Boton
          type="submit"
          variante="secundario"
          icono={<Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
        >
          Agregar bloque
        </Boton>
      </form>
    </Tarjeta>
  );
}

function IconoBoton({
  etiqueta,
  onClick,
  icono: Icon,
  disabled,
}: {
  etiqueta: string;
  onClick: () => void;
  icono: typeof Pencil;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      title={etiqueta}
      className="flex h-11 w-11 items-center justify-center rounded-xl text-texto-secundario hover:bg-papel hover:text-ink disabled:opacity-40"
    >
      <Icon aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
    </button>
  );
}
