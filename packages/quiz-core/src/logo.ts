// cspell:words apos xlink
export const MAX_LOGO_CHARS = 16_384;

const LOCAL_LOGO_RE = /^\/logos\/[a-z0-9-]+\.svg$/;
const ALLOWED_LOGO_CDN_HOSTS = new Set(['cdn-icons-png.flaticon.com']);
const EXTERNAL_LOGO_EXT_RE = /\.(?:png|svg|webp)$/i;
const LOGO_ALLOWED_MIMES = new Set([
  'image/png',
  'image/svg+xml',
  'image/webp',
]);
const SAFE_IMAGE_MIMES = new Set([
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/svg+xml',
  'image/webp',
]);

const UNSAFE_SVG_RE =
  /<script\b|<foreignobject\b|<animate\b|<animatemotion\b|<animatetransform\b|<set\b|<a\b|\bon[a-z]+\s*=|javascript:|vbscript:|@import\b|\burl\s*\(/i;
const OBFUSCATED_SCHEME_RE = /javascript:|vbscript:/i;
const HREF_ATTR_RE =
  /\b(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

const MAX_UNICODE_CODE_POINT = 1_114_111;
const ASCII_SPACE = 32;
const ASCII_DEL = 127;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  colon: ':',
  gt: '>',
  lt: '<',
  newline: '\n',
  quot: '"',
  tab: '\t',
};

interface ParsedDataImageUri {
  body: string;
  isBase64: boolean;
  mime: string;
}

function parseDataImageUri(uri: string): null | ParsedDataImageUri {
  if (!/^data:image\//i.test(uri)) return null;
  const commaIdx = uri.indexOf(',');
  if (commaIdx === -1) return null;
  const meta = uri.slice(0, commaIdx);
  const body = uri.slice(commaIdx + 1);
  if (!body.trim()) return null;
  const semiParts = meta.slice('data:'.length).split(';');
  const mime = (semiParts[0] ?? '').trim().toLowerCase();
  if (!mime.startsWith('image/')) return null;
  const isBase64 = semiParts
    .slice(1)
    .some((part) => part.trim().toLowerCase() === 'base64');
  return { body, isBase64, mime };
}

function decodeHtmlEntities(input: string): string {
  let out = input;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = out
      .replaceAll(/&#x([0-9a-f]+);?/gi, (match, hex: string) => {
        const code = Number.parseInt(hex, 16);
        return code >= 0 && code <= MAX_UNICODE_CODE_POINT
          ? String.fromCodePoint(code)
          : match;
      })
      .replaceAll(/&#([0-9]+);?/g, (match, dec: string) => {
        const code = Number.parseInt(dec, 10);
        return code >= 0 && code <= MAX_UNICODE_CODE_POINT
          ? String.fromCodePoint(code)
          : match;
      })
      .replaceAll(
        /&(amp|apos|colon|gt|lt|newline|quot|tab);/gi,
        (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match,
      );
    if (next === out) break;
    out = next;
  }
  return out;
}

function decodeSvgBody(parsed: ParsedDataImageUri): null | string {
  try {
    return parsed.isBase64
      ? atob(parsed.body.replaceAll(/\s+/g, ''))
      : decodeURIComponent(parsed.body);
  } catch {
    return null;
  }
}

function stripControlAndWhitespace(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > ASCII_SPACE && code !== ASCII_DEL) out += ch;
  }
  return out;
}

function hasUnsafeSvgContent(rawSvg: string): boolean {
  const decoded = decodeHtmlEntities(rawSvg);
  if (UNSAFE_SVG_RE.test(decoded)) return true;
  if (OBFUSCATED_SCHEME_RE.test(stripControlAndWhitespace(decoded))) {
    return true;
  }
  for (const match of decoded.matchAll(HREF_ATTR_RE)) {
    const target = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!target.startsWith('#')) return true;
  }
  return false;
}

export function isSafeSvgDataUrl(uri: string): boolean {
  const parsed = parseDataImageUri(uri.trim());
  if (!parsed || parsed.mime !== 'image/svg+xml') return false;
  const decoded = decodeSvgBody(parsed);
  if (decoded === null) return false;
  return !hasUnsafeSvgContent(decoded);
}

export function isSafeImageDataUrl(uri: string): boolean {
  const trimmed = uri.trim();
  const parsed = parseDataImageUri(trimmed);
  if (!parsed || !SAFE_IMAGE_MIMES.has(parsed.mime)) return false;
  if (parsed.mime === 'image/svg+xml') {
    const decoded = decodeSvgBody(parsed);
    return decoded !== null && !hasUnsafeSvgContent(decoded);
  }
  return true;
}

function isAllowedLogoCdnUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.port && parsed.port !== '443') return false;
  if (parsed.username || parsed.password) return false;
  if (!ALLOWED_LOGO_CDN_HOSTS.has(parsed.hostname.toLowerCase())) return false;
  return EXTERNAL_LOGO_EXT_RE.test(parsed.pathname);
}

export function isSafeLogo(raw: string): boolean {
  const logo = raw.trim();
  if (!logo || logo.length > MAX_LOGO_CHARS) return false;
  if (LOCAL_LOGO_RE.test(logo) || isAllowedLogoCdnUrl(logo)) return true;
  const parsed = parseDataImageUri(logo);
  if (!parsed || !LOGO_ALLOWED_MIMES.has(parsed.mime)) return false;
  if (parsed.mime === 'image/svg+xml') {
    const decoded = decodeSvgBody(parsed);
    return decoded !== null && !hasUnsafeSvgContent(decoded);
  }
  return true;
}

export function normalizePackLogo(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') {
    throw new TypeError('logo must be a string.');
  }
  const logo = raw.trim();
  if (!logo) return '';
  if (logo.length > MAX_LOGO_CHARS) {
    throw new Error(`logo exceeds ${MAX_LOGO_CHARS} characters.`);
  }
  if (LOCAL_LOGO_RE.test(logo) || isAllowedLogoCdnUrl(logo)) return logo;
  const parsed = parseDataImageUri(logo);
  if (!parsed || !LOGO_ALLOWED_MIMES.has(parsed.mime)) {
    throw new Error(
      'logo must be a /logos/<slug>.svg path, data:image/(svg+xml|png|webp) URI, or Flaticon CDN HTTPS URL.',
    );
  }
  if (parsed.mime === 'image/svg+xml') {
    const decoded = decodeSvgBody(parsed);
    if (decoded === null) {
      throw new Error('logo SVG data URI could not be decoded.');
    }
    if (hasUnsafeSvgContent(decoded)) {
      throw new Error('logo SVG contains disallowed active content.');
    }
  }
  return logo;
}
