import type { NormaDto, VersionDetalleDto, VersionResumenDto } from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';

export const normaSelect = {
  id: true,
  nombre: true,
  requiereValidacionJuridica: true,
  notaValidacion: true,
  validadaAt: true,
  validadaPor: { select: { id: true, nombre: true } },
} satisfies Prisma.NormaSelect;

export type NormaRow = Prisma.NormaGetPayload<{ select: typeof normaSelect }>;

export const toNormaDto = (n: NormaRow): NormaDto => ({
  id: n.id,
  nombre: n.nombre,
  requiereValidacionJuridica: n.requiereValidacionJuridica,
  notaValidacion: n.notaValidacion,
  validadaAt: n.validadaAt?.toISOString() ?? null,
  validadaPor: n.validadaPor,
});

export const versionDetalleInclude = {
  formato: { select: { id: true, codigo: true, nombre: true, tipo: true } },
  bloques: {
    where: { deletedAt: null },
    orderBy: { orden: 'asc' },
    include: {
      items: {
        where: { deletedAt: null, ejecucionId: null },
        orderBy: { orden: 'asc' },
        include: { normas: { include: { norma: { select: normaSelect } } } },
      },
    },
  },
} satisfies Prisma.FormatoVersionInclude;

type VersionDetalleRow = Prisma.FormatoVersionGetPayload<{ include: typeof versionDetalleInclude }>;

type VersionRow = {
  id: string;
  version: number;
  estado: VersionResumenDto['estado'];
  etiqueta: string | null;
  notas: string | null;
  vigenteDesde: Date | null;
  createdAt: Date;
};

export function toVersionResumen(
  v: VersionRow,
  bloques: number,
  criterios: number,
): VersionResumenDto {
  return {
    id: v.id,
    version: v.version,
    estado: v.estado,
    etiqueta: v.etiqueta,
    notas: v.notas,
    vigenteDesde: v.vigenteDesde?.toISOString() ?? null,
    bloques,
    criterios,
    createdAt: v.createdAt.toISOString(),
  };
}

export function toVersionDetalle(v: VersionDetalleRow): VersionDetalleDto {
  const criterios = v.bloques.reduce((n, b) => n + b.items.length, 0);
  return {
    ...toVersionResumen(v, v.bloques.length, criterios),
    formato: v.formato,
    bloquesDetalle: v.bloques.map((b) => ({
      id: b.id,
      clave: b.clave,
      orden: b.orden,
      titulo: b.titulo,
      criterios: b.items.map((i) => ({
        id: i.id,
        clave: i.clave,
        orden: i.orden,
        texto: i.texto,
        evidenciasEsperadas: i.evidenciasEsperadas,
        esAbierto: i.esAbierto,
        requiereValidacionJuridica: i.requiereValidacionJuridica,
        notaValidacion: i.notaValidacion,
        normas: i.normas.map((n) => toNormaDto(n.norma)),
      })),
    })),
  };
}
