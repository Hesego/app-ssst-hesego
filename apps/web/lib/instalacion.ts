/** Which install instructions to show, from the browser's user agent. */
export type Plataforma = 'ios' | 'android' | 'escritorio';

export function detectarPlataforma(userAgent: string, maxTouchPoints = 0): Plataforma {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  // iPadOS 13+ reports itself as a Mac; it is the only "Mac" with a touch screen.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'escritorio';
}

/**
 * On iPhone and iPad only Safari can add a web app to the home screen. Other iOS browsers
 * (Chrome, Firefox, Edge) identify themselves with CriOS, FxiOS or EdgiOS.
 */
export function esNavegadorIosSinInstalacion(userAgent: string): boolean {
  return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
}
