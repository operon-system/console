export const MAX_PACK_BYTES = 400_000;

const UTF8_ENCODER = new TextEncoder();

export interface SupabaseHeaderOptions {
  apiKey: string;
  contentType?: string;
  prefer?: string;
}

export function buildSupabaseHeaders(
  options: SupabaseHeaderOptions,
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: options.apiKey,
    Authorization: `Bearer ${options.apiKey}`,
  };
  if (options.contentType) {
    headers['Content-Type'] = options.contentType;
  }
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }
  return headers;
}

export function sliceHttpError(
  status: number,
  bodyText: string,
  maxLength = 400,
): string {
  const detail = bodyText.trim().slice(0, maxLength);
  return detail ? `HTTP ${status}: ${detail}` : `HTTP ${status}`;
}

export function utf8ByteLength(text: string): number {
  return UTF8_ENCODER.encode(text).length;
}
