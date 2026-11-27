import { Injectable } from '@nestjs/common';
import { HistorialEntidad, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface HistorialEntry {
  entidad: HistorialEntidad;
  entidadId: string;
  /** Event type, e.g. CREADO, ACTUALIZADO, ESTADO_CAMBIADO, COMENTARIO, EVIDENCIA_AGREGADA. */
  tipo: string;
  userId: string | null;
  estadoAnterior?: string | null;
  estadoNuevo?: string | null;
  comentario?: string | null;
  datos?: Prisma.InputJsonValue;
  hallazgoId?: string | null;
  accionId?: string | null;
}

type Db = PrismaService | Prisma.TransactionClient;

/**
 * Append-only history. This is the only writer of historial_evento and it only inserts;
 * the database also rejects UPDATE/DELETE/TRUNCATE on the table (see the initial migration).
 */
@Injectable()
export class HistorialService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass `tx` to record the event inside the same transaction as the change it describes. */
  async record(entry: HistorialEntry, tx?: Db): Promise<void> {
    await (tx ?? this.prisma).historialEvento.create({
      data: {
        entidad: entry.entidad,
        entidadId: entry.entidadId,
        tipo: entry.tipo,
        userId: entry.userId,
        estadoAnterior: entry.estadoAnterior ?? null,
        estadoNuevo: entry.estadoNuevo ?? null,
        comentario: entry.comentario ?? null,
        datos: entry.datos,
        hallazgoId: entry.hallazgoId ?? null,
        accionId: entry.accionId ?? null,
      },
    });
  }
}
