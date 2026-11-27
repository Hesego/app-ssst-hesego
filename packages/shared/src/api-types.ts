import type { AccionEstado, HallazgoEstado, Role, TipoFormato } from './enums';

/** Response shapes returned by the API and consumed by the web app. */

export interface AuthUser {
  id: string;
  email: string;
  nombre: string;
  cargo: string | null;
  role: Role;
  areaId: string | null;
}

export interface LoginResponse {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: AuthUser;
}

export interface UserDto extends AuthUser {
  activo: boolean;
  area: { id: string; nombre: string } | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AreaDto {
  id: string;
  nombre: string;
  sede: string | null;
  descripcion: string | null;
  activo: boolean;
  createdAt: string;
}

/** Uniform error body. `errors` maps field paths to messages for form validation. */
export interface ApiErrorBody {
  statusCode: number;
  message: string;
  errors?: Record<string, string[]>;
  /** Business rule code (see ReglaCodigo) so the UI can react to specific rules. */
  code?: string;
}

export interface UserRef {
  id: string;
  nombre: string;
}

export interface AccionDto {
  id: string;
  hallazgoId: string;
  numero: number;
  descripcion: string;
  responsable: UserRef;
  /** YYYY-MM-DD (Colombia calendar date). */
  fechaLimite: string;
  estado: AccionEstado;
  avance: string | null;
  descripcionEjecucion: string | null;
  ejecutadaAt: string | null;
  ejecutadaPor: UserRef | null;
  aTiempo: boolean | null;
  verificadaAt: string | null;
  verificadaPor: UserRef | null;
  eficaz: boolean | null;
  comentarioVerificacion: string | null;
  vencida: boolean;
  diasParaVencer: number;
  evidencias: number;
  createdAt: string;
}

export interface HistorialDto {
  id: string;
  tipo: string;
  entidad: string;
  estadoAnterior: string | null;
  estadoNuevo: string | null;
  comentario: string | null;
  datos: unknown;
  accionId: string | null;
  user: UserRef | null;
  createdAt: string;
}

export interface HallazgoListItem {
  id: string;
  codigo: string;
  tipoFormato: TipoFormato;
  estado: HallazgoEstado;
  descripcion: string;
  item: { clave: string; texto: string };
  area: { id: string; nombre: string } | null;
  ejecucion: { id: string; codigo: string; fecha: string };
  accionActual: AccionDto | null;
  createdAt: string;
  closedAt: string | null;
}

export interface HallazgoDetalle extends HallazgoListItem {
  acciones: AccionDto[];
  historial: HistorialDto[];
  respuesta: { observaciones: string | null; textoAbierto: string | null };
}
