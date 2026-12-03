import type { Recordable } from '@operon/types';

/**
 * Cache object to avoid duplicate remote API requests
 */
export const ICONS_MAP: Recordable<string[]> = {};

interface IconifyResponse {
  prefix: string;
  total: number;
  title: string;
  uncategorized?: string[];
  categories?: Recordable<string[]>;
  aliases?: Recordable<string>;
}

const PENDING_REQUESTS: Recordable<Promise<string[]>> = {};

/**
 * Fetch icon set data via Iconify API.
 * Multiple concurrent requests for the same icon set share a single request.
 * Results are cached in-memory across the session.
 * @param prefix Icon set name / prefix
 * @returns Array of icon names in the set
 */
export async function fetchIconsData(prefix: string): Promise<string[]> {
  if (Reflect.has(ICONS_MAP, prefix) && ICONS_MAP[prefix]) {
    return ICONS_MAP[prefix];
  }
  if (Reflect.has(PENDING_REQUESTS, prefix) && PENDING_REQUESTS[prefix]) {
    return PENDING_REQUESTS[prefix];
  }
  PENDING_REQUESTS[prefix] = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1000 * 10);
    try {
      const res = await fetch(
        `https://api.iconify.design/collection?prefix=${prefix}`,
        { signal: controller.signal },
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching icons for ${prefix}`);
      }
      const response = (await res.json()) as IconifyResponse;
      const list = response.uncategorized || [];
      if (response.categories) {
        for (const category in response.categories) {
          list.push(...(response.categories[category] || []));
        }
      }
      ICONS_MAP[prefix] = list.map((v) => `${prefix}:${v}`);
    } catch (error) {
      console.error(`Failed to fetch icons for prefix ${prefix}:`, error);
      return [] as string[];
    } finally {
      clearTimeout(timeoutId);
      Reflect.deleteProperty(PENDING_REQUESTS, prefix);
    }
    return ICONS_MAP[prefix];
  })();
  return PENDING_REQUESTS[prefix];
}
