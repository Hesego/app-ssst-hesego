import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ReglaNegocioError, type ApiErrorBody, type ReglaCodigo } from '@hesego/shared';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client';
import { ValidationException } from './validation';

const UNEXPECTED =
  'Ocurrió un error inesperado. Intenta de nuevo y, si se repite, avisa al administrador.';

/** Business rule violations: state conflicts are 409, permission problems 403, the rest 422. */
const REGLA_STATUS: Partial<Record<ReglaCodigo, number>> = {
  TRANSICION_INVALIDA: HttpStatus.CONFLICT,
  HALLAZGO_CERRADO: HttpStatus.CONFLICT,
  HALLAZGO_CON_ACCION_ACTIVA: HttpStatus.CONFLICT,
  VERIFICADOR_ES_EJECUTOR: HttpStatus.FORBIDDEN,
  SIN_PERMISO: HttpStatus.FORBIDDEN,
};

const DB_UNAVAILABLE: ApiErrorBody = {
  statusCode: HttpStatus.SERVICE_UNAVAILABLE,
  message:
    'No hay conexión con la base de datos. Intenta en unos minutos o avisa al administrador.',
};

/** Renders every error as ApiErrorBody with an actionable Spanish message. */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toBody(exception);
    if (body.statusCode >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    response.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ApiErrorBody {
    if (exception instanceof ValidationException) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: exception.message,
        errors: exception.errors,
      };
    }
    if (exception instanceof ReglaNegocioError) {
      return {
        statusCode: REGLA_STATUS[exception.code] ?? HttpStatus.UNPROCESSABLE_ENTITY,
        message: exception.message,
        code: exception.code,
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
        return {
          statusCode: status,
          message:
            'El archivo supera el tamaño máximo permitido. Reduce su tamaño o toma la foto de nuevo.',
        };
      }
      const res = exception.getResponse();
      const message =
        typeof res === 'string'
          ? res
          : typeof res === 'object' && res && 'message' in res
            ? String(Array.isArray(res.message) ? res.message.join(' ') : res.message)
            : exception.message;
      return { statusCode: status, message };
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // P10xx: cannot authenticate against / reach the database server.
      if (exception.code.startsWith('P10')) return DB_UNAVAILABLE;
      if (exception.code === 'P2002') {
        return {
          statusCode: HttpStatus.CONFLICT,
          message:
            'Ya existe un registro con esos datos. Cambia el valor repetido e intenta de nuevo.',
        };
      }
      if (exception.code === 'P2025') {
        return {
          statusCode: HttpStatus.NOT_FOUND,
          message: 'No encontramos el registro. Puede que se haya eliminado; actualiza la página.',
        };
      }
    }
    if (exception instanceof Prisma.PrismaClientInitializationError) return DB_UNAVAILABLE;
    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: UNEXPECTED };
  }
}
