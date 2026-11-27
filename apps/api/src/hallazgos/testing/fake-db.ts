/**
 * Minimal in-memory stand-in for the Prisma queries used by AccionesService / HallazgosService.
 * It implements only the shapes those services use, so the business rules can be tested end to end
 * without a database. Real database behaviour is covered by the e2e tests.
 */
import { randomUUID } from 'node:crypto';

type Row = Record<string, unknown> & { id: string };

interface Where {
  [key: string]: unknown;
}

function matches(row: Row, where: Where = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = row[key];
    if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as { in?: unknown[]; not?: unknown };
      if (c.in) return c.in.includes(value);
      if ('not' in c) return value !== c.not;
      return true;
    }
    return value === cond;
  });
}

export class FakeDb {
  users: Row[] = [];
  hallazgos: Row[] = [];
  acciones: Row[] = [];
  evidencias: Row[] = [];
  alertas: Row[] = [];
  historial: Row[] = [];
  items: Row[] = [];

  private seq = 0;

  addUser(id: string, role: string, extra: Partial<Row> = {}): void {
    this.users.push({ id, role, nombre: id, activo: true, deletedAt: null, ...extra });
  }

  addHallazgo(id: string, tipoFormato: string, itemClave: string): void {
    const itemId = randomUUID();
    this.items.push({ id: itemId, clave: itemClave });
    this.hallazgos.push({
      id,
      tipoFormato,
      estado: 'ABIERTO',
      itemId,
      deletedAt: null,
      closedAt: null,
    });
  }

  addEvidencia(accionId: string): void {
    this.evidencias.push({ id: randomUUID(), accionId, deletedAt: null, requisitoClave: null });
  }

  accion(id: string): Row {
    const a = this.acciones.find((x) => x.id === id);
    if (!a) throw new Error(`accion ${id} not found`);
    return a;
  }

  hallazgo(id: string): Row {
    const h = this.hallazgos.find((x) => x.id === id);
    if (!h) throw new Error(`hallazgo ${id} not found`);
    return h;
  }

  $transaction = async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(this.asPrisma());

  user = {
    findFirst: async ({ where }: { where: Where }) =>
      this.users.find((u) => matches(u, where)) ?? null,
    findMany: async ({ where }: { where: Where }) => this.users.filter((u) => matches(u, where)),
  };

  hallazgoModel = {
    findFirst: async ({ where }: { where: Where }) => {
      const h = this.hallazgos.find((x) => matches(x, where));
      if (!h) return null;
      return {
        ...h,
        acciones: this.acciones
          .filter((a) => a.hallazgoId === h.id && a.deletedAt === null)
          .map((a) => ({ estado: a.estado, numero: a.numero })),
      };
    },
    update: async ({ where, data }: { where: { id: string }; data: Row }) =>
      Object.assign(this.hallazgo(where.id), data),
  };

  accionModel = {
    create: async ({ data }: { data: Row }) => {
      const row: Row = {
        estado: 'PENDIENTE',
        deletedAt: null,
        ejecutadaPorId: null,
        createdAt: new Date(),
        ...data,
        id: randomUUID(),
      };
      this.acciones.push(row);
      return row;
    },
    findFirst: async ({ where }: { where: Where }) => {
      const a = this.acciones.find((x) => matches(x, where));
      if (!a) return null;
      const h = this.hallazgo(a.hallazgoId as string);
      const item = this.items.find((i) => i.id === h.itemId);
      return {
        ...a,
        hallazgo: {
          id: h.id,
          estado: h.estado,
          tipoFormato: h.tipoFormato,
          item: { clave: item?.clave },
        },
      };
    },
    updateMany: async ({ where, data }: { where: Where; data: Row }) => {
      const rows = this.acciones.filter((x) => matches(x, where));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
    },
  };

  evidencia = {
    count: async ({ where }: { where: Where }) =>
      this.evidencias.filter((e) => matches(e, where)).length,
    updateMany: async ({ where, data }: { where: Where; data: Row }) => {
      const rows = this.evidencias.filter((e) => matches(e, where));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
    },
  };

  alerta = {
    create: async ({ data }: { data: Row }) => {
      this.alertas.push({ ...data, id: randomUUID() });
    },
    createMany: async ({ data }: { data: Row[] }) => {
      data.forEach((d) => this.alertas.push({ ...d, id: randomUUID() }));
      return { count: data.length };
    },
  };

  historialEvento = {
    create: async ({ data }: { data: Row }) => {
      this.historial.push({ ...data, id: String(++this.seq) });
    },
    update: async () => {
      throw new Error('historial_evento is append-only');
    },
  };

  /** Prisma-shaped accessors (`hallazgo`, `accion`) expected by the services. */
  private proxy: unknown;

  asPrisma(): unknown {
    return (this.proxy ??= new Proxy(this, {
      get: (target, prop) => {
        if (prop === 'hallazgo') return target.hallazgoModel;
        if (prop === 'accion') return target.accionModel;
        return (target as unknown as Record<string | symbol, unknown>)[prop];
      },
    }));
  }
}
