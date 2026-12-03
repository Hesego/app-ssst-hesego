import { describe, expect, it } from 'vitest';
import { tokenDelEnlace } from './invitacion';

describe('tokenDelEnlace', () => {
  it('reads the token from the fragment of the invitation link', () => {
    expect(tokenDelEnlace('#token=AbC-123_xyz')).toBe('AbC-123_xyz');
    expect(tokenDelEnlace('token=AbC')).toBe('AbC');
  });

  it('returns null when the link has no token', () => {
    expect(tokenDelEnlace('')).toBeNull();
    expect(tokenDelEnlace('#')).toBeNull();
    expect(tokenDelEnlace('#token=')).toBeNull();
    expect(tokenDelEnlace('#otra=1')).toBeNull();
  });
});
