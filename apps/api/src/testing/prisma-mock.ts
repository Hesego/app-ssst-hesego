import type { PrismaService } from '../prisma/prisma.service';

type MockFn = jest.Mock;
type ModelMock = Record<(typeof METHODS)[number], MockFn>;

const METHODS = [
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findMany',
  'count',
  'create',
  'update',
  'updateMany',
  'upsert',
  'aggregate',
  'deleteMany',
  'createMany',
  'delete',
  'groupBy',
] as const;

const MODELS = [
  'user',
  'refreshToken',
  'sede',
  'area',
  'historialEvento',
  'respuesta',
  'hallazgo',
  'formato',
  'formatoVersion',
  'bloque',
  'item',
  'itemNorma',
  'norma',
  'accion',
  'evidencia',
  'ejecucion',
  'ejecucionExclusion',
  'alerta',
  'invitacionUsuario',
  'correoSaliente',
] as const;

export type PrismaMock = Record<(typeof MODELS)[number], ModelMock> & {
  $transaction: MockFn;
};

/** Model methods are jest mocks that resolve to undefined unless configured. */
export function createPrismaMock(): PrismaMock {
  const mock: Record<string, unknown> = {};
  for (const model of MODELS) {
    mock[model] = Object.fromEntries(METHODS.map((m) => [m, jest.fn()]));
  }
  mock.$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(mock));
  return mock as unknown as PrismaMock;
}

/** Passes the mock where a PrismaService is expected. */
export const asPrismaService = (mock: PrismaMock): PrismaService =>
  mock as unknown as PrismaService;
