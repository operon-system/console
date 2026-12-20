import { beforeEach, describe, expect, it } from 'vitest';

import { resetDocumentSeo, setDocumentSeo } from '../utils/seo';

describe('quiz document SEO helper', () => {
  beforeEach(() => {
    document.head.innerHTML = `
      <title>Operon Quiz — Luyện trắc nghiệm offline</title>
      <meta name="description" content="Default description" />
      <meta property="og:title" content="Default OG title" />
      <meta property="og:description" content="Default OG description" />
      <meta property="og:url" content="https://quiz.tuquet.com/" />
      <meta name="twitter:title" content="Default twitter title" />
      <meta name="twitter:description" content="Default twitter description" />
      <link rel="canonical" href="https://quiz.tuquet.com/" />
    `;
    document.title = 'Operon Quiz — Luyện trắc nghiệm offline';
  });

  it('updates title, description, OG tags and canonical for a shared pack', () => {
    setDocumentSeo({
      description: 'Mô tả bộ đề',
      title: 'Toán lớp 1 – Operon Quiz',
      url: 'https://quiz.tuquet.com/hub?pack=toan-lop-1',
    });

    expect(document.title).toBe('Toán lớp 1 – Operon Quiz');
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute('content'),
    ).toBe('Mô tả bộ đề');
    expect(
      document.head
        .querySelector('meta[property="og:url"]')
        ?.getAttribute('content'),
    ).toBe('https://quiz.tuquet.com/hub?pack=toan-lop-1');
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute('href'),
    ).toBe('https://quiz.tuquet.com/hub?pack=toan-lop-1');
  });

  it('creates missing OG/twitter tags and restores defaults on reset', () => {
    document.head.innerHTML = `
      <meta name="description" content="Default description" />
      <link rel="canonical" href="https://quiz.tuquet.com/" />
    `;
    document.title = 'Operon Quiz — Luyện trắc nghiệm offline';

    setDocumentSeo({
      description: 'Mô tả',
      title: 'Java Core – Operon Quiz',
      url: 'https://quiz.tuquet.com/hub?pack=java-core',
    });
    expect(
      document.head
        .querySelector('meta[name="twitter:title"]')
        ?.getAttribute('content'),
    ).toBe('Java Core – Operon Quiz');

    resetDocumentSeo();
    expect(document.title).toBe('Operon Quiz — Luyện trắc nghiệm offline');
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute('href'),
    ).toBe('https://quiz.tuquet.com/');
  });
});
