import type { Correo } from '../mail/mail.service';

const escapar = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Date and time in Colombia, e.g. "6 de diciembre de 2026, 8:30 a. m.". */
export const fechaHoraColombia = (fecha: Date) =>
  new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'America/Bogota',
  }).format(fecha);

/**
 * Invitation email: who registered the person, the link to set their password and when it
 * expires. Brand tokens only (ink, navy, naranja, papel); no images, so it renders everywhere.
 */
export function correoInvitacion(datos: {
  to: string;
  nombre: string;
  invitadoPor: string;
  enlace: string;
  expiraAt: Date;
}): Correo {
  const vence = fechaHoraColombia(datos.expiraAt);
  const text =
    `Hola, ${datos.nombre}.\n\n` +
    `${datos.invitadoPor} te registró en SST Hesego, la plataforma de auditorías, inspecciones y ` +
    `planes de acción de Hesego Ingeniería. Ahí vas a ver tus hallazgos y registrar las evidencias de tus acciones.\n\n` +
    `Crea tu contraseña en este enlace:\n${datos.enlace}\n\n` +
    `El enlace sirve una sola vez y vence el ${vence}. Si venció, pide a ${datos.invitadoPor} que te envíe una nueva invitación.\n\n` +
    `Si no esperabas este correo, ignóralo.\n`;
  const n = escapar(datos.nombre);
  const quien = escapar(datos.invitadoPor);
  const enlace = escapar(datos.enlace);
  const html = `<!DOCTYPE html>
<html lang="es-CO"><body style="margin:0;background:#F1F5F7;font-family:Arial,sans-serif;color:#14313B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F7;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1.5px solid #E2EAED;border-radius:16px;overflow:hidden">
<tr><td style="background:#0E4A57;padding:20px 28px">
<p style="margin:0;font-size:13px;font-weight:bold;letter-spacing:0.16em;text-transform:uppercase;color:#6FD9E6">SST Hesego</p>
<p style="margin:6px 0 0;font-size:24px;font-weight:bold;color:#EAF6F8">Te damos la bienvenida</p>
</td></tr>
<tr><td style="height:6px;background:linear-gradient(90deg,#FF6B1A,#00AEC6);background-color:#FF6B1A"></td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6">
<p style="margin:0 0 16px">Hola, ${n}.</p>
<p style="margin:0 0 16px">${quien} te registró en SST Hesego, la plataforma de auditorías, inspecciones y planes de acción de Hesego Ingeniería. Ahí vas a ver tus hallazgos y registrar las evidencias de tus acciones.</p>
<p style="margin:24px 0"><a href="${enlace}" style="display:inline-block;background:#FF6B1A;color:#14313B;font-weight:bold;text-decoration:none;padding:14px 24px;border-radius:12px">Crear mi contraseña</a></p>
<p style="margin:0 0 16px;color:#3B565F">El enlace sirve una sola vez y vence el ${escapar(vence)}. Si venció, pide a ${quien} que te envíe una nueva invitación.</p>
<p style="margin:0 0 8px;font-size:14px;color:#4E646E">Si el botón no abre, copia este enlace en el navegador:</p>
<p style="margin:0 0 16px;font-size:14px;word-break:break-all"><a href="${enlace}" style="color:#0A7D8C">${enlace}</a></p>
<p style="margin:0;font-size:14px;color:#4E646E">Si no esperabas este correo, ignóralo.</p>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
  return { to: datos.to, subject: 'Crea tu contraseña de SST Hesego', text, html };
}
