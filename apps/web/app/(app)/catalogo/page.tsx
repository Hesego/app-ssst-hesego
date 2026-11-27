'use client';

import {
  tipoFormatoLabel,
  type FormatoDto,
  type VersionDetalleDto,
  type VersionResumenDto,
} from '@hesego/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, FilePen } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TituloPagina } from '@/components/ui/brand';
import { Boton } from '@/components/ui/button';
import { Tarjeta } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Aviso } from '@/components/ui/form';
import { Cargando, PantallaVacia } from '@/components/ui/states';
import { api } from '@/lib/api';
import { formatoFecha } from '@/lib/format';

const ESTADO: Record<
  VersionResumenDto['estado'],
  { texto: string; variante: 'teal' | 'naranja' | 'neutro' }
> = {
  VIGENTE: { texto: 'Vigente', variante: 'teal' },
  BORRADOR: { texto: 'Borrador', variante: 'naranja' },
  ARCHIVADA: { texto: 'Archivada', variante: 'neutro' },
};

export default function CatalogoPage() {
  const query = useQuery({
    queryKey: ['catalogo', 'formatos'],
    queryFn: () => api<FormatoDto[]>('/catalogo/formatos'),
  });

  return (
    <>
      <TituloPagina kicker="Catálogo administrable" titulo="Listas de chequeo">
        La normatividad cambia: crea un borrador, ajusta los criterios y publícalo. Las auditorías e
        inspecciones anteriores conservan la versión con la que se hicieron.
      </TituloPagina>
      {query.isLoading && <Cargando />}
      {query.error && <Aviso tono="error">{query.error.message}</Aviso>}
      {query.data?.length === 0 && (
        <PantallaVacia titulo="Aún no hay listas de chequeo">
          Carga el catálogo inicial con el seed o crea un formato nuevo.
        </PantallaVacia>
      )}
      <div className="grid gap-6">
        {query.data?.map((f) => (
          <FormatoTarjeta key={f.id} formato={f} />
        ))}
      </div>
    </>
  );
}

function FormatoTarjeta({ formato }: { formato: FormatoDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const borrador = formato.versiones.find((v) => v.estado === 'BORRADOR');
  const crear = useMutation({
    mutationFn: () =>
      api<VersionDetalleDto>(`/catalogo/formatos/${formato.id}/borradores`, {
        method: 'POST',
        body: {},
      }),
    onSuccess: (v) => {
      void queryClient.invalidateQueries({ queryKey: ['catalogo'] });
      router.push(`/catalogo/versiones/${v.id}`);
    },
  });

  return (
    <Tarjeta acento="teal" className="p-5 pt-7 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="etiqueta text-xs text-metadatos">
            {formato.codigo} · {tipoFormatoLabel[formato.tipo]}
          </p>
          <h2 className="titular mt-1 text-2xl">{formato.nombre}</h2>
        </div>
        {!borrador && (
          <Boton
            variante="secundario"
            cargando={crear.isPending}
            icono={<FilePen aria-hidden="true" className="h-4 w-4" strokeWidth={2} />}
            onClick={() => crear.mutate()}
          >
            Crear borrador
          </Boton>
        )}
      </div>
      {crear.error && (
        <div className="mt-4">
          <Aviso tono="error">{crear.error.message}</Aviso>
        </div>
      )}
      <ul className="mt-5 divide-y-[1.5px] divide-linea">
        {formato.versiones.map((v) => (
          <li key={v.id}>
            <Link
              href={`/catalogo/versiones/${v.id}`}
              className="flex flex-wrap items-center gap-4 py-3 hover:bg-papel/60"
            >
              <span className="cifra w-14 text-2xl text-ink">v{v.version}</span>
              <Chip variante={ESTADO[v.estado].variante}>{ESTADO[v.estado].texto}</Chip>
              <span className="text-sm text-texto-secundario">
                {v.bloques} bloques · {v.criterios} criterios
                {v.vigenteDesde && ` · vigente desde ${formatoFecha(v.vigenteDesde)}`}
              </span>
              {v.notas && (
                <span className="hidden flex-1 truncate text-sm text-metadatos md:block">
                  {v.notas}
                </span>
              )}
              <ChevronRight
                aria-hidden="true"
                className="ml-auto h-5 w-5 text-metadatos"
                strokeWidth={2}
              />
            </Link>
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}
