import { Controller, Get, HttpCode, HttpStatus, NotFoundException, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CorreoEstadoDto, CorreoPruebaDto } from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from './mail.service';

@ApiTags('correo')
@ApiBearerAuth()
@Controller('correo')
@Roles('ADMIN')
export class MailController {
  constructor(
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('estado')
  @ApiOperation({ summary: 'Conexión con el servidor de correo, cola y últimos envíos' })
  estado(): Promise<CorreoEstadoDto> {
    return this.mail.estado();
  }

  @Post('prueba')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Envía un correo de prueba al administrador que lo pide' })
  async prueba(@CurrentUser() actor: RequestUser): Promise<CorreoPruebaDto> {
    const yo = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { email: true, nombre: true },
    });
    if (!yo) throw new NotFoundException('No encontramos tu usuario. Ingresa de nuevo.');
    const r = await this.mail.enviar(
      {
        to: yo.email,
        subject: 'Prueba de correo de SST Hesego',
        text: `Hola, ${yo.nombre}.\n\nSi lees esto, el correo de SST Hesego funciona: las invitaciones y los avisos de vencimiento van a llegar.\n`,
      },
      { tipo: 'PRUEBA' },
    );
    return { para: yo.email, enviado: r.enviado, error: r.error };
  }

  @Post('reintentar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reintenta ya los correos pendientes, sin esperar el próximo turno' })
  async reintentar(): Promise<CorreoEstadoDto> {
    await this.prisma.correoSaliente.updateMany({
      where: { enviadoAt: null, abandonadoAt: null },
      data: { proximoIntentoAt: new Date() },
    });
    await this.mail.procesarPendientes();
    return this.mail.estado();
  }
}
