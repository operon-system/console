const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost', 'tuquet.com']);

/** Validates return_to URLs strictly against *.tuquet.com and local dev hosts. */
export function resolveSafeReturnTo(raw?: null | string): null | string {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (isLocal && (url.protocol === 'http:' || url.protocol === 'https:')) {
      return url.toString();
    }
    if (
      url.protocol === 'https:' &&
      (ALLOWED_HOSTS.has(host) || host.endsWith('.tuquet.com'))
    ) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}
