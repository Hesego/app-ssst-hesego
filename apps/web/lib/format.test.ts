import { describe, expect, it } from 'vitest';
import { hoyColombia } from './format';

describe('hoyColombia', () => {
  it('uses the Colombian calendar date, not the UTC one', () => {
    // 02:00 UTC on the 28th is still the 27th in Bogotá (UTC-5).
    expect(hoyColombia(new Date('2026-11-28T02:00:00Z'))).toBe('2026-11-27');
    expect(hoyColombia(new Date('2026-11-28T05:00:00Z'))).toBe('2026-11-28');
  });
});
