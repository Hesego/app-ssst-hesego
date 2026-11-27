import { BadRequestException, PipeTransform } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { z } from 'zod';

type SwaggerSchema = NonNullable<
  Extract<Parameters<typeof ApiBody>[0], { schema?: unknown }>['schema']
>;

/** 400 with per-field messages, rendered by HttpErrorFilter as `errors`. */
export class ValidationException extends BadRequestException {
  constructor(public readonly errors: Record<string, string[]>) {
    super('Revisa los datos marcados y vuelve a intentarlo.');
  }
}

export function zodIssuesToErrors(error: z.ZodError): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_';
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}

/** Validates and transforms a request part with a Zod schema from @hesego/shared. */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) throw new ValidationException(zodIssuesToErrors(result.error));
    return result.data;
  }
}

/** Documents a Zod-validated body in Swagger. */
export function ApiZodBody(schema: z.ZodType) {
  return ApiBody({ schema: z.toJSONSchema(schema, { io: 'input' }) as SwaggerSchema });
}
