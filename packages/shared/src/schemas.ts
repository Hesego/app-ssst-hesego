import { z } from 'zod';
import { RespuestaValor, Role } from './enums';

/** Base validation schemas. Feature-specific schemas are added with each module. */

export const roleSchema = z.enum(Object.values(Role) as [Role, ...Role[]]);
export const respuestaValorSchema = z.enum(
  Object.values(RespuestaValor) as [RespuestaValor, ...RespuestaValor[]],
);

export const loginSchema = z.object({
  email: z.email({ error: 'Escribe un correo válido, por ejemplo nombre@hesegoingenieria.com.' }),
  password: z.string().min(1, { error: 'Escribe tu contraseña.' }),
});
export type LoginInput = z.infer<typeof loginSchema>;
