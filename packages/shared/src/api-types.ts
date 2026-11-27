import type { Role } from './enums';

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
}
