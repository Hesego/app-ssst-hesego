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

// ---------------------------------------------------------------------------
// Findings and actions
// ---------------------------------------------------------------------------

export const fechaSchema = z
  .string({ error: 'Elige una fecha.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Usa una fecha válida con el formato AAAA-MM-DD.' })
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), {
    error: 'Usa una fecha válida con el formato AAAA-MM-DD.',
  });

const textoRequerido = (min: number, max: number, vacio: string) =>
  z
    .string({ error: vacio })
    .trim()
    .min(min, { error: vacio })
    .max(max, { error: `El texto puede tener máximo ${max} caracteres.` });

export const asignarAccionSchema = z.object({
  descripcion: textoRequerido(5, 2000, 'Describe la acción que se debe realizar.'),
  responsableId: uuidSchema,
  fechaLimite: fechaSchema,
});
export type AsignarAccionInput = z.infer<typeof asignarAccionSchema>;

export const registrarAvanceSchema = z.object({
  avance: textoRequerido(3, 2000, 'Describe el avance de la acción.'),
});
export type RegistrarAvanceInput = z.infer<typeof registrarAvanceSchema>;

export const ejecutarAccionSchema = z.object({
  descripcionEjecucion: textoRequerido(5, 4000, 'Describe lo que hiciste para cumplir la acción.'),
});
export type EjecutarAccionInput = z.infer<typeof ejecutarAccionSchema>;

export const verificarEficaciaSchema = z
  .object({
    eficaz: z.boolean({ error: 'Indica si la acción fue eficaz.' }),
    comentario: z.string().trim().max(2000).optional(),
    /** Optional: when not effective, the new action can be assigned in the same step. */
    nuevaAccion: asignarAccionSchema.optional(),
  })
  .refine((v) => v.eficaz || (v.comentario && v.comentario.length > 0), {
    error: 'Explica por qué la acción no fue eficaz; ese comentario orienta la nueva acción.',
    path: ['comentario'],
  })
  .refine((v) => !(v.eficaz && v.nuevaAccion), {
    error: 'Si la acción fue eficaz no se asigna una nueva acción.',
    path: ['nuevaAccion'],
  });
export type VerificarEficaciaInput = z.infer<typeof verificarEficaciaSchema>;

export const comentarioSchema = z.object({
  comentario: textoRequerido(1, 2000, 'Escribe el comentario.'),
});
export type ComentarioInput = z.infer<typeof comentarioSchema>;

// ---------------------------------------------------------------------------
// Evidence upload (multipart fields; the file itself travels as `archivo`)
// ---------------------------------------------------------------------------

export const registrarEvidenciaSchema = z
  .object({
    accionId: uuidSchema.optional(),
    respuestaId: uuidSchema.optional(),
    descripcion: z
      .string()
      .trim()
      .max(500, { error: 'La descripción puede tener máximo 500 caracteres.' })
      .transform((v) => (v ? v : undefined))
      .optional(),
    /** When the device took the photo (e.g. File.lastModified). Used if the photo has no EXIF date. */
    capturadaEn: z.iso
      .datetime({ offset: true, error: 'La fecha de captura no es válida.' })
      .optional(),
  })
  .refine((v) => Boolean(v.accionId) !== Boolean(v.respuestaId), {
    error: 'Indica si la evidencia es de una acción o de una respuesta (solo una de las dos).',
    path: ['accionId'],
  });
export type RegistrarEvidenciaInput = z.infer<typeof registrarEvidenciaSchema>;
