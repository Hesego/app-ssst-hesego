import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';

export const SEDE_INVALIDA = 'La sede elegida no existe o está inactiva. Elige otra.';
export const AREA_FUERA_DE_SEDE =
  'El área elegida no existe, está inactiva o no pertenece a la sede. Elige un área de esa sede.';

type Db = Pick<Prisma.TransactionClient, 'sede' | 'area'>;

/**
 * Checks that the site is active and, when an area is given, that it is active and belongs to
 * that site. The database enforces the same pairing with composite foreign keys; this check
 * gives the user a clear message first.
 */
export async function assertUbicacion(
  db: Db,
  sedeId: string,
  areaId?: string | null,
): Promise<void> {
  const sede = await db.sede.findFirst({
    where: { id: sedeId, activo: true, deletedAt: null },
    select: { id: true },
  });
  if (!sede) throw new BadRequestException(SEDE_INVALIDA);
  if (!areaId) return;
  const area = await db.area.findFirst({
    where: { id: areaId, sedeId, activo: true, deletedAt: null },
    select: { id: true },
  });
  if (!area) throw new BadRequestException(AREA_FUERA_DE_SEDE);
}
