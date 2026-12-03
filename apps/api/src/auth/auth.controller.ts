import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  activarCuentaSchema,
  changePasswordSchema,
  loginSchema,
  tokenInvitacionSchema,
  type ActivarCuentaInput,
  type AuthUser,
  type ChangePasswordInput,
  type InvitacionInfoDto,
  type LoginInput,
  type LoginResponse,
} from '@hesego/shared';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { API_PREFIX } from '../app.constants';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { AuthService, type SessionTokens } from './auth.service';
import { CurrentUser, Public, type RequestUser } from './decorators';

export const REFRESH_COOKIE = 'sst_refresh';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions(expires?: Date): CookieOptions {
    const publicUrl = this.config.get<string>('PUBLIC_URL') ?? '';
    return {
      httpOnly: true,
      secure: publicUrl.startsWith('https://'),
      sameSite: 'strict',
      path: `/${API_PREFIX}/auth`,
      expires,
    };
  }

  private respond(res: Response, session: SessionTokens): LoginResponse {
    res.cookie(REFRESH_COOKIE, session.refreshToken, this.cookieOptions(session.refreshExpiresAt));
    return { accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Inicia sesión y entrega el access token; el refresh token va en cookie httpOnly',
  })
  @ApiZodBody(loginSchema)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const session = await this.auth.login(body.email, body.password, req.headers['user-agent']);
    return this.respond(res, session);
  }

  // The token goes in the body, never in the URL, so it does not end up in access logs.
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('invitacion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Datos de la invitación (nombre y correo) antes de crear la contraseña',
  })
  invitacion(
    @Body(new ZodValidationPipe(z.object({ token: tokenInvitacionSchema })))
    body: {
      token: string;
    },
  ): Promise<InvitacionInfoDto> {
    return this.auth.infoInvitacion(body.token);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('activar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'La persona invitada crea su contraseña con el enlace del correo e inicia sesión',
  })
  @ApiZodBody(activarCuentaSchema)
  async activar(
    @Body(new ZodValidationPipe(activarCuentaSchema)) body: ActivarCuentaInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const session = await this.auth.activar(body.token, body.password, req.headers['user-agent']);
    return this.respond(res, session);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renueva el access token usando la cookie de refresh (rotación)' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const token = (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
    try {
      const session = await this.auth.refresh(token, req.headers['user-agent']);
      return this.respond(res, session);
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cierra la sesión actual' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout((req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Datos del usuario autenticado' })
  me(@CurrentUser() user: RequestUser): Promise<AuthUser> {
    return this.auth.me(user.id);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cambia la contraseña propia y cierra las demás sesiones' })
  @ApiZodBody(changePasswordSchema)
  async changePassword(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.changePassword(user.id, body.currentPassword, body.newPassword);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }
}
