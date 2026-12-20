export interface DocumentSeo {
  description?: string;
  title: string;
  url?: string;
}

interface SeoSnapshot {
  canonical: null | string;
  description: string;
  ogDescription: string;
  ogTitle: string;
  ogUrl: string;
  title: string;
  twitterDescription: string;
  twitterTitle: string;
}

let snapshot: null | SeoSnapshot = null;

function metaContent(selector: string): string {
  const el = document.head.querySelector<HTMLMetaElement>(selector);
  return el?.getAttribute('content') ?? '';
}

function ensureMeta(attr: 'name' | 'property', key: string): HTMLMetaElement {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.append(el);
  }
  return el;
}

function ensureCanonical(): HTMLLinkElement {
  let el = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.append(el);
  }
  return el;
}

function captureSnapshot(): SeoSnapshot {
  const canonicalEl = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  return {
    canonical: canonicalEl?.getAttribute('href') ?? null,
    description: metaContent('meta[name="description"]'),
    ogDescription: metaContent('meta[property="og:description"]'),
    ogTitle: metaContent('meta[property="og:title"]'),
    ogUrl: metaContent('meta[property="og:url"]'),
    title: document.title,
    twitterDescription: metaContent('meta[name="twitter:description"]'),
    twitterTitle: metaContent('meta[name="twitter:title"]'),
  };
}

/** Updates title, description, Open Graph, Twitter and canonical tags for the current view. */
export function setDocumentSeo({ description, title, url }: DocumentSeo) {
  if (typeof document === 'undefined') return;
  snapshot ??= captureSnapshot();
  document.title = title;
  if (description !== undefined) {
    ensureMeta('name', 'description').content = description;
    ensureMeta('property', 'og:description').content = description;
    ensureMeta('name', 'twitter:description').content = description;
  }
  ensureMeta('property', 'og:title').content = title;
  ensureMeta('name', 'twitter:title').content = title;
  if (url !== undefined) {
    ensureMeta('property', 'og:url').content = url;
    ensureCanonical().href = url;
  }
}

/** Restores the meta tags captured before the first setDocumentSeo call. */
export function resetDocumentSeo() {
  if (typeof document === 'undefined' || !snapshot) return;
  document.title = snapshot.title;
  ensureMeta('name', 'description').content = snapshot.description;
  ensureMeta('property', 'og:description').content = snapshot.ogDescription;
  ensureMeta('name', 'twitter:description').content =
    snapshot.twitterDescription;
  ensureMeta('property', 'og:title').content = snapshot.ogTitle;
  ensureMeta('name', 'twitter:title').content = snapshot.twitterTitle;
  ensureMeta('property', 'og:url').content = snapshot.ogUrl;
  const canonicalEl = ensureCanonical();
  if (snapshot.canonical === null) canonicalEl.removeAttribute('href');
  else canonicalEl.href = snapshot.canonical;
}
