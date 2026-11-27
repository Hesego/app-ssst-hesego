import { createHmac, timingSafeEqual } from 'node:crypto';

/** Signed, short-lived links to evidence files, so <img src> works without an Authorization header. */
export const SIGNED_URL_TTL_SECONDS = 15 * 60;

function signature(secret: string, id: string, expires: number): string {
  return createHmac('sha256', secret).update(`evidencia:${id}:${expires}`).digest('base64url');
}

export function signEvidenciaUrl(secret: string, id: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + SIGNED_URL_TTL_SECONDS;
  return `/api/evidencias/${id}/archivo?exp=${expires}&sig=${signature(secret, id, expires)}`;
}

export function verifyEvidenciaSignature(
  secret: string,
  id: string,
  exp: string | undefined,
  sig: string | undefined,
  now = Date.now(),
): boolean {
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  const expires = Number(exp);
  if (expires < Math.floor(now / 1000)) return false;
  const expected = Buffer.from(signature(secret, id, expires));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
