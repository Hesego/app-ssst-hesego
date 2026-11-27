import { SIGNED_URL_TTL_SECONDS, signEvidenciaUrl, verifyEvidenciaSignature } from './signed-url';

const SECRET = 'test-secret';
const ID = '0190a000-0000-7000-8000-000000000001';

function parse(url: string) {
  const params = new URL(url, 'https://sst.local').searchParams;
  return { exp: params.get('exp') ?? undefined, sig: params.get('sig') ?? undefined };
}

describe('signed evidence URLs', () => {
  const now = Date.parse('2026-11-27T15:00:00Z');

  it('accepts a fresh signature for the same evidence', () => {
    const { exp, sig } = parse(signEvidenciaUrl(SECRET, ID, now));
    expect(verifyEvidenciaSignature(SECRET, ID, exp, sig, now + 60_000)).toBe(true);
  });

  it('expires after the TTL', () => {
    const { exp, sig } = parse(signEvidenciaUrl(SECRET, ID, now));
    expect(
      verifyEvidenciaSignature(SECRET, ID, exp, sig, now + (SIGNED_URL_TTL_SECONDS + 1) * 1000),
    ).toBe(false);
  });

  it('is bound to one evidence and to the secret', () => {
    const { exp, sig } = parse(signEvidenciaUrl(SECRET, ID, now));
    expect(
      verifyEvidenciaSignature(SECRET, '0190a000-0000-7000-8000-000000000002', exp, sig, now),
    ).toBe(false);
    expect(verifyEvidenciaSignature('other-secret', ID, exp, sig, now)).toBe(false);
  });

  it('rejects tampered or missing parameters', () => {
    const { exp, sig } = parse(signEvidenciaUrl(SECRET, ID, now));
    expect(verifyEvidenciaSignature(SECRET, ID, String(Number(exp) + 3600), sig, now)).toBe(false);
    expect(verifyEvidenciaSignature(SECRET, ID, exp, `${sig}x`, now)).toBe(false);
    expect(verifyEvidenciaSignature(SECRET, ID, undefined, sig, now)).toBe(false);
    expect(verifyEvidenciaSignature(SECRET, ID, 'abc', sig, now)).toBe(false);
  });
});
