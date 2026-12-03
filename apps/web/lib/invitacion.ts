/** Token of an invitation link `/activar#token=…`, or null when the link has none. */
export function tokenDelEnlace(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token')?.trim();
  return token ? token : null;
}
