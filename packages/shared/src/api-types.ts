import type { AccionEstado, EstadoCuenta, HallazgoEstado, Role, TipoFormato } from './enums';

/** Response shapes returned by the API and consumed by the web app. */

export interface AuthUser {
  id: string;
  email: string;
  nombre: string;
  cargo: string | null;
  role: Role;
  /** Only meaningful for auditors: an administrator lets them validate norms. */
  puedeValidarNormas: boolean;
  sedeId: string | null;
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
  /** INVITADO until the person sets their password from the invitation link. */
  estadoCuenta: EstadoCuenta;
  sede: SedeRef | null;
  area: AreaRef | null;
  lastLoginAt: string | null;
  createdAt: string;
}

/** Result of registering someone by invitation. */
export interface InvitacionResultadoDto {
  user: UserDto;
  /** True when the email with the link was handed to the mail server. */
  correoEnviado: boolean;
  /**
   * Activation link, returned only when the email could not be sent, so whoever registered the
   * person can share it another way (for example WhatsApp).
   */
  enlace: string | null;
  expiraAt: string;
}

/** What the public activation page shows before the person sets their password. */
export interface InvitacionInfoDto {
  nombre: string;
  email: string;
  expiraAt: string;
}

export interface SedeRef {
  id: string;
  nombre: string;
}

export interface AreaRef {
  id: string;
  nombre: string;
}

export interface SedeDto {
  id: string;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
  /** Active areas of the site. */
  areas: number;
  createdAt: string;
}

export interface AreaDto {
  id: string;
  nombre: string;
  sede: SedeRef;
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
  sede: SedeRef;
  area: AreaRef | null;
  ejecucion: { id: string; codigo: string; fecha: string };
  accionActual: AccionDto | null;
  createdAt: string;
  closedAt: string | null;
}

export interface HallazgoDetalle extends HallazgoListItem {
  acciones: AccionDto[];
  historial: HistorialDto[];
  respuesta: { id: string; observaciones: string | null; textoAbierto: string | null };
}

export interface EvidenciaDto {
  id: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  esImagen: boolean;
  /** Capture date of photos (EXIF, device time or upload time), stored automatically. */
  tomadaAt: string;
  sede: SedeRef;
  area: AreaRef | null;
  descripcion: string | null;
  accionId: string | null;
  respuestaId: string | null;
  requisitoClave: string | null;
  subidaPor: UserRef;
  createdAt: string;
  /** Relative, signed URL to view/download the file (valid for a few minutes; usable in <img src>). */
  url: string;
}
