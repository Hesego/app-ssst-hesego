import { z } from 'zod';
import { RespuestaValor, Role } from './enums';

/** Validation schemas shared by web (forms) and api (request bodies). Messages are es-CO and actionable. */

export const roleSchema = z.enum(Object.values(Role) as [Role, ...Role[]], {
  error: 'Elige un rol válido.',
});
export const respuestaValorSchema = z.enum(
  Object.values(RespuestaValor) as [RespuestaValor, ...RespuestaValor[]],
);

export const uuidSchema = z.uuid({ error: 'El identificador no es válido.' });

const emailSchema = z
  .string({ error: 'Escribe tu correo.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Escribe un correo válido, por ejemplo nombre@hesegoingenieria.com.' }));

export const PASSWORD_MIN_LENGTH = 10;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, {
    error: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
  })
  .max(128, { error: 'La contraseña puede tener máximo 128 caracteres.' });

const nombreSchema = z
  .string()
  .trim()
  .min(2, { error: 'Escribe el nombre completo.' })
  .max(120, { error: 'El nombre puede tener máximo 120 caracteres.' });

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} puede tener máximo ${max} caracteres.` })
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Escribe tu contraseña.' }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: 'Escribe tu contraseña actual.' }),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    error: 'La nueva contraseña debe ser diferente a la actual.',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const createUserSchema = z.object({
  email: emailSchema,
  nombre: nombreSchema,
  cargo: optionalText(120, 'El cargo'),
  role: roleSchema,
  areaId: uuidSchema.optional().nullable(),
  password: passwordSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    nombre: nombreSchema,
    cargo: optionalText(120, 'El cargo'),
    role: roleSchema,
    areaId: uuidSchema.nullable(),
    activo: z.boolean(),
  })
  .partial();
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const resetPasswordSchema = z.object({ password: passwordSchema });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// ---------------------------------------------------------------------------
// Areas / sedes
// ---------------------------------------------------------------------------

export const createAreaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(2, { error: 'Escribe el nombre del área o sede.' })
    .max(120, { error: 'El nombre puede tener máximo 120 caracteres.' }),
  sede: optionalText(120, 'La sede'),
  descripcion: optionalText(500, 'La descripción'),
});
export type CreateAreaInput = z.infer<typeof createAreaSchema>;

export const updateAreaSchema = createAreaSchema.extend({ activo: z.boolean() }).partial();
export type UpdateAreaInput = z.infer<typeof updateAreaSchema>;

// ---------------------------------------------------------------------------
// Query helpers
// ---------------------------------------------------------------------------

export const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  incluirInactivos: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export type ListQuery = z.infer<typeof listQuerySchema>;
