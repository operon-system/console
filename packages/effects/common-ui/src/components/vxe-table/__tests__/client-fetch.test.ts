import { describe, expect, it } from 'vitest';

import { createClientVxeFetcher } from '../client-fetch';

interface SampleRow {
  category: string;
  id: string;
  title: string;
}

const stripDiacritics = (raw: string) =>
  raw
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .replaceAll(/[\u0110\u0111]/g, 'd')
    .trim()
    .toLowerCase();

describe('createClientVxeFetcher LRU cache and tokenization', () => {
  it('tokenizes once per query, caches multiple queries, and normalizes keys', async () => {
    let source: SampleRow[] = [
      { category: 'math', id: '1', title: 'Toán lớp 9: Căn thức' },
      { category: 'java', id: '2', title: 'Java Core Basics' },
    ];
    let predicateCalls = 0;
    let version = 'en-US';

    const fetchPage = createClientVxeFetcher<SampleRow>({
      facetExtractors: { category: (r) => r.category },
      getCacheVersion: () => version,
      getSource: () => source,
      matchesTokens: (row, tokens) => {
        predicateCalls += 1;
        const haystack = stripDiacritics(`${row.title} ${row.category}`);
        return tokens.every((t) => haystack.includes(t));
      },
      normalizeKeyword: stripDiacritics,
    });

    const r1 = await fetchPage({
      filters: {},
      keyword: 'Toán',
      page: 1,
      pageSize: 10,
    });
    expect(r1.total).toBe(1);
    expect(predicateCalls).toBe(2);

    // Diacritic-normalized equivalent hits the same cache entry
    const r2 = await fetchPage({
      filters: {},
      keyword: 'toan',
      page: 1,
      pageSize: 10,
    });
    expect(r2.total).toBe(1);
    expect(predicateCalls).toBe(2);

    // Intervening query stays cached alongside previous query (multi-slot LRU)
    await fetchPage({ filters: {}, keyword: 'java', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(4);
    await fetchPage({ filters: {}, keyword: 'toan', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(4);

    // Cache invalidates when version (locale) changes
    version = 'vi-VN';
    await fetchPage({ filters: {}, keyword: 'toan', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(6);

    // Cache invalidates when source array reference changes
    source = [...source];
    await fetchPage({ filters: {}, keyword: 'toan', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(8);
  });

  it('evicts the least-recently-used entry once capacity (20) is exceeded', async () => {
    const source: SampleRow[] = [{ category: 'x', id: '1', title: 'alpha' }];
    let predicateCalls = 0;

    const fetchPage = createClientVxeFetcher<SampleRow>({
      getSource: () => source,
      matchesTokens: () => {
        predicateCalls += 1;
        return true;
      },
    });

    // Fill 20 slots (q1..q20)
    for (let i = 1; i <= 20; i += 1) {
      await fetchPage({
        filters: {},
        keyword: `q${i}`,
        page: 1,
        pageSize: 10,
      });
    }
    expect(predicateCalls).toBe(20);

    // Touch q1 to make q2 the oldest entry
    await fetchPage({ filters: {}, keyword: 'q1', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(20);

    // Insert q21 -> evicts q2, keeps q1
    await fetchPage({ filters: {}, keyword: 'q21', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(21);

    await fetchPage({ filters: {}, keyword: 'q1', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(21);

    await fetchPage({ filters: {}, keyword: 'q2', page: 1, pageSize: 10 });
    expect(predicateCalls).toBe(22);
  });
});
