import { describe, expect, it } from 'vitest';
import { detectarPlataforma, esNavegadorIosSinInstalacion } from './instalacion';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const IPAD =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

describe('detectarPlataforma', () => {
  it('recognizes iPhone, iPad (reported as a touch Mac), Android and desktop', () => {
    expect(detectarPlataforma(IPHONE_SAFARI)).toBe('ios');
    expect(detectarPlataforma(IPAD, 5)).toBe('ios');
    expect(detectarPlataforma(IPAD, 0)).toBe('escritorio');
    expect(detectarPlataforma(ANDROID)).toBe('android');
    expect(detectarPlataforma(WINDOWS)).toBe('escritorio');
  });
});

describe('esNavegadorIosSinInstalacion', () => {
  it('flags iOS browsers other than Safari', () => {
    expect(esNavegadorIosSinInstalacion(IPHONE_CHROME)).toBe(true);
    expect(esNavegadorIosSinInstalacion(IPHONE_SAFARI)).toBe(false);
  });
});
