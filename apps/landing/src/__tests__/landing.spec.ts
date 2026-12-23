import { createApp, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { describe, expect, it, vi } from 'vitest';

import { createLandingRoutes, resolveRouteStaticLocale } from '../bootstrap';
import ProductCard from '../components/ProductCard.vue';
import ScrollReveal from '../components/ScrollReveal.vue';
import SpotlightBeam from '../components/SpotlightBeam.vue';
import SpotlightCard from '../components/SpotlightCard.vue';
import {
  parseReleaseStreams,
  summarizeWorkflowRuns,
} from '../composables/useReleaseFeed';
import { OPERON_PRODUCTS } from '../data/products';
import enLanding from '../locales/langs/en-US/landing.json';
import viLanding from '../locales/langs/vi-VN/landing.json';
import { detectClientOs, getPrioritizedOsList } from '../utils/platform';
import FaqSection from '../views/landing/components/FaqSection.vue';
import FeaturesBentoSection from '../views/landing/components/FeaturesBentoSection.vue';
import HeroCarousel from '../views/landing/components/HeroCarousel.vue';
import HybridInteractionSection from '../views/landing/components/HybridInteractionSection.vue';
import LandingFooter from '../views/landing/components/LandingFooter.vue';
import LandingHeader from '../views/landing/components/LandingHeader.vue';
import LandingHero from '../views/landing/components/LandingHero.vue';
import QuickstartTerminal from '../views/landing/components/QuickstartTerminal.vue';
import QuizPreviewFrame from '../views/quiz/components/QuizPreviewFrame.vue';

vi.mock('#/locales', () => ({
  $t: (key: string, params?: Record<string, unknown>) => {
    const subKey = key.replace(/^landing\./, '') as keyof typeof enLanding;
    let text = enLanding[subKey] ?? key;
    if (params) {
      for (const [paramKey, paramValue] of Object.entries(params)) {
        text = text.replaceAll(`{${paramKey}}`, String(paramValue));
      }
    }
    return text;
  },
  loadLocaleMessages: vi.fn(async () => {}),
}));

function mountComponent(
  component: Parameters<typeof createApp>[0],
  props: Record<string, unknown> = {},
) {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp(component, props);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: createLandingRoutes(),
  });
  app.use(router);
  app.mount(host);
  return {
    app,
    host,
    unmount() {
      app.unmount();
      host.remove();
    },
  };
}

describe('@operon/landing standalone routing', () => {
  it('resolves ecosystem routes, /landing redirect to /browser, /quiz static vi-VN locale, and /404 fallback', () => {
    const routes = createLandingRoutes();
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    });

    expect(router.resolve('/').name).toBe('LandingHome');
    expect(router.resolve('/browser').name).toBe('BrowserModule');
    expect(router.resolve('/quiz').name).toBe('QuizModule');
    expect(router.resolve('/landing').name).toBe('LandingAlias');
    expect(router.resolve('/landing').matched[0]?.redirect).toBe('/browser');
    expect(router.resolve('/404').name).toBe('NotFound');
    expect(resolveRouteStaticLocale('/')).toBe('en-US');
    expect(resolveRouteStaticLocale('/browser')).toBe('en-US');
    expect(resolveRouteStaticLocale('/quiz')).toBe('vi-VN');
    expect(routes.at(-1)).toEqual({
      path: '/:pathMatch(.*)*',
      redirect: '/404',
    });
  });

  it('keeps OPERON_PRODUCTS SSOT registry synchronized with landing locales', () => {
    expect(OPERON_PRODUCTS.map((p) => p.id)).toEqual(['browser', 'quiz']);
    for (const product of OPERON_PRODUCTS) {
      for (const key of [
        product.i18n.badgeKey,
        product.i18n.ctaLabelKey,
        product.i18n.distributionKey,
        product.i18n.nameKey,
        product.i18n.seoDescriptionKey,
        product.i18n.seoTitleKey,
        product.i18n.summaryKey,
        product.i18n.taglineKey,
        ...product.i18n.pillarKeys,
      ]) {
        const subKey = key.replace(/^landing\./, '') as keyof typeof enLanding;
        expect(enLanding[subKey]?.length).toBeGreaterThan(0);
        expect(viLanding[subKey]?.length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps en-US and vi-VN landing locales synchronized and free of em-dashes', () => {
    const enKeys = Object.keys(enLanding).toSorted();
    const viKeys = Object.keys(viLanding).toSorted();

    expect(viKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const enVal = enLanding[key as keyof typeof enLanding];
      const viVal = viLanding[key as keyof typeof viLanding];

      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(viVal.trim().length).toBeGreaterThan(0);
      expect(enVal).not.toContain('—');
      expect(viVal).not.toContain('—');
      expect(enVal).not.toContain(';');
      expect(viVal).not.toContain(';');
      expect(enVal.toLowerCase()).not.toContain('data-testid');
      expect(viVal.toLowerCase()).not.toContain('data-testid');
    }
  });

  it('detects Windows, macOS, and Linux platforms and prioritizes OS labels', () => {
    expect(detectClientOs({ uaDataPlatform: 'macOS' })).toBe('macos');
    expect(detectClientOs({ platform: 'Linux x86_64' })).toBe('linux');
    expect(detectClientOs({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' })).toBe(
      'windows',
    );
    expect(getPrioritizedOsList('macos')).toBe('macOS · Windows · Linux');
    expect(getPrioritizedOsList('linux')).toBe('Linux · macOS · Windows');
  });
});

describe('@operon/landing UI primitives and sections', () => {
  it('renders SpotlightCard with data-glow attributes and optional outer halo', () => {
    const view = mountComponent(SpotlightCard, {
      glowColor: 'emerald',
      outerGlow: true,
    });
    const card = view.host.querySelector<HTMLElement>('[data-slot="card"]');

    expect(card?.dataset.glow).toBe('true');
    expect(view.host.querySelector('.landing-spotlight-outer')).not.toBeNull();
    view.unmount();
  });

  it('renders SpotlightBeam inside LandingHero and HeroCarousel independently without Open Web Console button', async () => {
    const onCopy = vi.fn();
    const heroView = mountComponent(LandingHero, {
      copyStatus: 'idle',
      desktopCtaLabel: 'Download for Windows',
      heroCopyLabel: 'Copy Install Command',
      onCopyInstall: onCopy,
    });

    expect(
      heroView.host.querySelector('.landing-spotlight-beam'),
    ).not.toBeNull();
    const frame = heroView.host.querySelector<HTMLElement>(
      '[data-testid="hero-agent-browser-frame"]',
    );
    expect(frame).not.toBeNull();
    const stage = heroView.host.querySelector<HTMLElement>(
      '[data-testid="particle-agent-stage"]',
    );
    expect(stage).not.toBeNull();
    expect(stage?.classList.contains('bg-transparent')).toBe(true);
    expect(heroView.host.textContent).not.toContain('Open Web Console');

    for (const [id, expectedLabel] of [
      ['running', enLanding.heroAgentStateRunning],
      ['warning', enLanding.heroAgentStateWarning],
      ['error', enLanding.heroAgentStateError],
      ['thinking', enLanding.heroAgentStateThinking],
    ] as const) {
      const btn = heroView.host.querySelector<HTMLButtonElement>(
        `[data-testid="hero-agent-state-${id}"]`,
      );
      btn?.click();
      await nextTick();
      expect(btn?.getAttribute('aria-checked')).toBe('true');
      expect(
        heroView.host.querySelector('[data-testid="hero-agent-state-label"]')
          ?.textContent,
      ).toContain(expectedLabel);
    }
    const firstBtn = heroView.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-copy-install-btn"]',
    );
    firstBtn?.click();
    await nextTick();
    expect(onCopy).toHaveBeenCalledTimes(1);
    heroView.unmount();

    const view = mountComponent(HeroCarousel);
    const getCounterText = () =>
      view.host
        .querySelector('[data-testid="hero-carousel-counter"]')
        ?.textContent?.trim();

    expect(getCounterText()).toBe('1 / 4');

    // Slide 1 (discovery)
    expect(view.host.textContent).toContain(enLanding.heroSlide1Title);
    expect(view.host.textContent).toContain(enLanding.heroPrompt1Step1);
    expect(view.host.textContent).toContain('0 tokens');
    expect(view.host.textContent).toContain('button[aria-label="Export CSV"]');
    expect(enLanding.heroPrompt1Text).not.toContain('portal.sync.v2');
    expect(enLanding.heroPrompt2Text).not.toContain('portal.export.v2');
    expect(view.host.textContent).toContain('portal.sync.v2');
    expect(view.host.textContent).toContain('ops-portal.local');

    view.host
      .querySelector<HTMLButtonElement>(
        '[data-testid="hero-prompt-preset-portal"]',
      )
      ?.click();
    await nextTick();
    expect(view.host.textContent).toContain('vendor-audit.local');
    expect(view.host.textContent).toContain('portal.export.v2');
    expect(view.host.textContent).toContain('input[name="invoice_month"]');

    // Advance through all 4 slides via Next button
    const nextSlideBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-carousel-next-btn"]',
    );
    nextSlideBtn?.click();
    await nextTick();
    expect(getCounterText()).toBe('2 / 4');
    expect(view.host.textContent).toContain(enLanding.heroSlide2Title);

    // Slide 2 (blocks)
    const syncBlockItem = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-block-item-sync"]',
    );
    const blockDetail = view.host.querySelector<HTMLElement>(
      '[data-testid="hero-block-detail"]',
    );
    expect(syncBlockItem?.dataset.active).toBe('true');
    expect(blockDetail?.textContent).toContain('sheet.sync_rows');
    expect(blockDetail?.textContent).toContain('67%');
    expect(blockDetail?.textContent).toContain('4/6');

    view.host
      .querySelector<HTMLButtonElement>(
        '[data-testid="hero-block-simulate-pass-btn"]',
      )
      ?.click();
    await nextTick();
    expect(blockDetail?.textContent).toContain('5/7');
    expect(blockDetail?.textContent).toContain('71%');

    const blockHealBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-block-simulate-heal-btn"]',
    );
    blockHealBtn?.click();
    await nextTick();
    expect(syncBlockItem?.textContent).toContain(
      enLanding.heroBlockStatusHealed,
    );
    expect(blockDetail?.textContent).toContain(
      'button[aria-label="Sync Sheet"]',
    );

    view.host
      .querySelector<HTMLButtonElement>('[data-testid="hero-block-reset-btn"]')
      ?.click();
    await nextTick();
    expect(blockDetail?.textContent).toContain('4/6');
    expect(blockDetail?.textContent).toContain('67%');

    view.host
      .querySelector<HTMLButtonElement>(
        '[data-testid="hero-block-item-export"]',
      )
      ?.click();
    await nextTick();
    expect(blockDetail?.textContent).toContain(
      'button[aria-label="Export CSV"]',
    );
    blockHealBtn?.click();
    await nextTick();
    expect(blockDetail?.textContent).toContain('a[download="orders_w50.csv"]');
    blockHealBtn?.click();
    await nextTick();
    expect(blockDetail?.textContent).toContain(
      'button[aria-label="Export CSV"]',
    );

    // Advance to Slide 3 (workflow)
    nextSlideBtn?.click();
    await nextTick();
    expect(getCounterText()).toBe('3 / 4');

    const workflowPanel = view.host.querySelector<HTMLElement>(
      '[data-testid="hero-carousel-panel-workflow"]',
    );
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep1Title);
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep2Title);
    expect(workflowPanel?.textContent).toContain('orders_w50.csv');
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep2Done);
    expect(workflowPanel?.textContent).toContain('96%');

    const chainStepBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-chain-step-btn"]',
    );
    view.host
      .querySelector<HTMLButtonElement>(
        '[data-testid="hero-chain-node-export"]',
      )
      ?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain(
      enLanding.heroChainStep2HealBadge,
    );
    expect(workflowPanel?.textContent).not.toContain(
      enLanding.heroChainStep2ErrBadge,
    );

    chainStepBtn?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain(
      enLanding.heroChainStep3Active,
    );
    expect(workflowPanel?.textContent).not.toContain(
      enLanding.heroChainStep2ErrBadge,
    );

    chainStepBtn?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep4Done);
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep2Done);

    const workflowV1Btn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-workflow-version-v1"]',
    );
    const workflowV2Btn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="hero-workflow-version-v2"]',
    );
    workflowV1Btn?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain('62%');
    expect(workflowPanel?.textContent).toContain(
      enLanding.heroChainStep2ErrBadge,
    );
    expect(workflowPanel?.textContent).not.toContain(
      enLanding.heroChainStep2Done,
    );

    chainStepBtn?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain(
      enLanding.heroChainStep1Active,
    );
    expect(workflowPanel?.textContent).not.toContain(
      enLanding.heroChainStep2Done,
    );
    expect(workflowPanel?.textContent).not.toContain(
      enLanding.heroChainStep4Done,
    );

    chainStepBtn?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain(
      enLanding.heroChainStep2ErrBadge,
    );
    expect(workflowPanel?.textContent).not.toContain(
      enLanding.heroChainStep4Done,
    );

    workflowV2Btn?.click();
    await nextTick();
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep2Done);
    expect(workflowPanel?.textContent).toContain(enLanding.heroChainStep4Done);

    // Advance to Slide 4 (harness)
    nextSlideBtn?.click();
    await nextTick();
    expect(getCounterText()).toBe('4 / 4');

    const harnessPanel = view.host.querySelector<HTMLElement>(
      '[data-testid="hero-carousel-panel-harness"]',
    );
    const harnessJobStatus = view.host.querySelector<HTMLElement>(
      '[data-testid="hero-harness-job-status"]',
    );
    expect(harnessPanel?.textContent).toContain('finance-ops');
    expect(harnessPanel?.textContent).toContain('ops-us-01');
    expect(harnessPanel?.textContent).toContain('eu-vendor-02');
    expect(harnessJobStatus?.textContent?.trim()).toBe(
      enLanding.heroHarnessJobPaused,
    );

    view.host
      .querySelector<HTMLButtonElement>(
        '[data-testid="hero-harness-approve-btn"]',
      )
      ?.click();
    await nextTick();
    expect(harnessJobStatus?.textContent?.trim()).toBe(
      enLanding.heroHarnessJobResumed,
    );
    expect(harnessPanel?.textContent).toContain(
      enLanding.heroHarnessApprovedOut,
    );

    view.host
      .querySelector<HTMLButtonElement>(
        '[data-testid="hero-harness-reset-approved-btn"]',
      )
      ?.click();
    await nextTick();
    expect(harnessJobStatus?.textContent?.trim()).toBe(
      enLanding.heroHarnessJobPaused,
    );

    view.host
      .querySelector<HTMLButtonElement>('[data-testid="hero-harness-deny-btn"]')
      ?.click();
    await nextTick();
    expect(harnessJobStatus?.textContent?.trim()).toBe(
      enLanding.heroHarnessJobStopped,
    );
    expect(harnessPanel?.textContent).toContain(enLanding.heroHarnessDeniedOut);

    // Direct tab clicks cycle cleanly across all 4 tabs
    for (const [tabId, expectedCounter] of [
      ['discovery', '1 / 4'],
      ['blocks', '2 / 4'],
      ['workflow', '3 / 4'],
      ['harness', '4 / 4'],
    ] as const) {
      const tabBtn = view.host.querySelector<HTMLButtonElement>(
        `[data-testid="hero-carousel-tab-${tabId}"]`,
      );
      tabBtn?.click();
      await nextTick();
      expect(tabBtn?.getAttribute('aria-selected')).toBe('true');
      expect(getCounterText()).toBe(expectedCounter);
    }
    view.unmount();
  });

  it('renders SpotlightBeam and ScrollReveal cleanly when IntersectionObserver is absent', async () => {
    const beam = mountComponent(SpotlightBeam);
    expect(beam.host.querySelector('svg ellipse')).not.toBeNull();
    beam.unmount();

    const originalObserver = window.IntersectionObserver;
    vi.stubGlobal('IntersectionObserver', undefined);
    try {
      const reveal = mountComponent(ScrollReveal, { delayMs: 40 });
      await nextTick();
      const revealEl = reveal.host.querySelector<HTMLElement>(
        '.landing-scroll-reveal',
      );
      expect(revealEl?.dataset.revealed).toBe('true');
      reveal.unmount();
    } finally {
      vi.stubGlobal('IntersectionObserver', originalObserver);
    }
  });

  it('renders FeaturesBentoSection interactive window sync and AES-256 Vault + MCP card', async () => {
    const features = mountComponent(FeaturesBentoSection);
    expect(features.host.textContent).toContain('2x2 Live Mirror');
    expect(features.host.textContent).toContain('sku: PRO-2026');
    expect(features.host.textContent).toContain('3 / 3');
    expect(features.host.textContent).toContain('{{secrets@portal_key}}');
    expect(features.host.textContent).toContain('"mcpServers"');

    const applyStep = features.host.querySelector<HTMLButtonElement>(
      '[data-testid="bento-sync-step-apply"]',
    );
    applyStep?.click();
    await nextTick();
    expect(features.host.textContent).toContain('code: VIP-30');
    expect(features.host.textContent).toContain('30% off · Synced');

    const mirrorBtn = features.host.querySelector<HTMLButtonElement>(
      '[data-testid="bento-sync-trigger-btn"]',
    );
    mirrorBtn?.click();
    await nextTick();
    expect(features.host.textContent).toContain('shop.local/done');
    expect(features.host.textContent).toContain('#3');

    const vaultSwitch = features.host.querySelector<HTMLButtonElement>(
      '[data-testid="bento-vault-switch-vault"]',
    );
    vaultSwitch?.click();
    await nextTick();
    expect(features.host.textContent).toContain('2 / 3');
    expect(features.host.textContent).toContain(enLanding.vaultAlertWarnTitle);
    features.unmount();
  });

  it('renders HybridInteractionSection anti-bot proof matrix, mouse modes, and human takeover cleanly', async () => {
    const view = mountComponent(HybridInteractionSection);
    expect(view.host.textContent).toContain(enLanding.interTitle);
    expect(view.host.textContent).toContain('FingerprintJS BotD');
    expect(view.host.textContent).toContain('navigator.webdriver');
    expect(view.host.textContent).toContain(enLanding.interStatusOperon);

    const creepBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="stealth-suite-creepjs"]',
    );
    creepBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain('Grade A+');
    expect(view.host.textContent).toContain('WebGL Vendor / Renderer');

    const legacyBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="interaction-mode-legacy-btn"]',
    );
    legacyBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain(enLanding.interStatusLegacy);
    expect(view.host.textContent).toContain('ERR_NO_DOM_NODE');

    const domBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="interaction-target-dom"]',
    );
    domBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain('button.btn-e8f2a');

    const operonBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="interaction-mode-operon-btn"]',
    );
    operonBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain('isTrusted: true');

    const takeoverBtn = view.host.querySelector<HTMLButtonElement>(
      '[data-testid="interaction-takeover-btn"]',
    );
    takeoverBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain(enLanding.interTakeoverBanner);
    expect(view.host.textContent).toContain('$ opn browser stealth work-01');
    view.unmount();
  });

  it('renders FaqSection split symmetrically across two accordion columns', () => {
    const faq = mountComponent(FaqSection);
    const leftItems = faq.host.querySelectorAll(
      '[data-faq-col="left"] [data-slot="accordion-item"]',
    );
    const rightItems = faq.host.querySelectorAll(
      '[data-faq-col="right"] [data-slot="accordion-item"]',
    );

    expect(leftItems).toHaveLength(3);
    expect(rightItems).toHaveLength(3);
    expect(faq.host.textContent).toContain(enLanding.faq6Q);
    faq.unmount();
  });

  it('parses CLI + Desktop versions, summarizes build health, and renders version pill in header', () => {
    const streams = parseReleaseStreams(
      [
        { prerelease: true, tag_name: 'console-v5.9.0-beta.1' },
        {
          html_url:
            'https://github.com/operon-system/console/releases/tag/console-v5.8.2',
          published_at: '2026-12-17T06:00:00Z',
          tag_name: 'console-v5.8.2',
        },
        {
          published_at: '2026-12-17T05:55:00Z',
          tag_name: 'cli-v0.1.0',
        },
      ],
      { version: '5.8.1' },
    );
    expect(streams.desktop?.version).toBe('5.8.2');
    expect(streams.cli?.version).toBe('0.1.0');

    const building = summarizeWorkflowRuns([
      { name: 'Release: Operon CLI', status: 'in_progress' },
      {
        conclusion: 'success',
        name: 'Deploy: Operon Quiz',
        status: 'completed',
      },
    ]);
    expect(building.overall).toBe('building');

    const failed = summarizeWorkflowRuns([
      {
        conclusion: 'failure',
        name: 'Release: Operon CLI',
        status: 'completed',
      },
      {
        conclusion: 'success',
        name: 'Deploy: Operon Quiz',
        status: 'completed',
      },
    ]);
    expect(failed.overall).toBe('failed');

    const fetchMock = vi.fn(async () => ({
      json: async () => ({ version: '5.8.2' }),
      ok: true,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const onNavigate = vi.fn();
    const header = mountComponent(LandingHeader, {
      currentLocale: 'en-US',
      isDark: true,
      logoSrc: '/logo.svg',
      mode: 'browser',
      onNavigate,
    });
    const securityBtn = header.host.querySelector<HTMLButtonElement>(
      '[data-testid="header-nav-security"]',
    );
    securityBtn?.click();
    expect(onNavigate).toHaveBeenCalledWith('vault');
    const releaseTrigger = header.host.querySelector<HTMLElement>(
      '[data-testid="release-status-trigger"]',
    );
    expect(releaseTrigger).not.toBeNull();
    expect(releaseTrigger?.parentElement?.classList.contains('hidden')).toBe(
      true,
    );
    expect(
      releaseTrigger?.parentElement?.classList.contains('sm:inline-flex'),
    ).toBe(true);

    const desktopControls = header.host.querySelector<HTMLElement>(
      '[data-testid="desktop-header-controls"]',
    );
    expect(desktopControls?.classList.contains('hidden')).toBe(true);
    expect(desktopControls?.classList.contains('md:flex')).toBe(true);

    const mobileMenuBtn = header.host.querySelector<HTMLElement>(
      '[data-testid="mobile-menu-trigger"]',
    );
    expect(mobileMenuBtn?.classList.contains('md:hidden')).toBe(true);
    expect(
      header.host.querySelector('[data-testid="landing-header"]'),
    ).not.toBeNull();
    expect(
      header.host.querySelector('[data-testid="header-get-operon-btn"]'),
    ).not.toBeNull();
    header.unmount();
    vi.unstubAllGlobals();
  });

  it('exposes stable data-testid selectors across landing sections and interactive controls', () => {
    const hero = mountComponent(LandingHero, {
      copyStatus: 'idle',
      desktopCtaLabel: 'Download for Windows',
      heroCopyLabel: 'Copy Install Command',
    });
    for (const id of [
      'hero-section',
      'hero-title',
      'hero-copy-install-btn',
      'hero-download-btn',
      'hero-agent-browser-frame',
      'particle-agent-stage',
      'hero-agent-state-idle',
      'hero-agent-state-running',
      'hero-agent-state-thinking',
      'hero-agent-state-warning',
      'hero-agent-state-error',
    ]) {
      expect(hero.host.querySelector(`[data-testid="${id}"]`)).not.toBeNull();
    }
    hero.unmount();

    const carousel = mountComponent(HeroCarousel);
    for (const id of [
      'hero-carousel',
      'hero-carousel-tab-discovery',
      'hero-carousel-tab-blocks',
      'hero-carousel-tab-workflow',
      'hero-carousel-tab-harness',
      'hero-carousel-next-btn',
      'hero-carousel-install-link',
      'hero-prompt-input',
      'hero-block-item-sync',
      'hero-block-item-export',
      'hero-block-simulate-pass-btn',
      'hero-workflow-version-v1',
      'hero-workflow-version-v2',
      'hero-chain-run-btn',
      'hero-harness-profile-finance-ops',
      'hero-harness-job-status',
    ]) {
      expect(
        carousel.host.querySelector(`[data-testid="${id}"]`),
      ).not.toBeNull();
    }
    carousel.unmount();

    const terminal = mountComponent(QuickstartTerminal, {
      clientOs: 'windows',
      commands: { unix: 'curl | sh', windows: 'irm | iex' },
      copyStatus: 'idle',
    });
    for (const id of [
      'quickstart-terminal',
      'quickstart-tab-windows',
      'quickstart-tab-unix',
      'quickstart-copy-btn',
      'quickstart-command-btn-windows',
      'quickstart-quick-cmd-1',
    ]) {
      expect(
        terminal.host.querySelector(`[data-testid="${id}"]`),
      ).not.toBeNull();
    }
    terminal.unmount();

    const features = mountComponent(FeaturesBentoSection);
    for (const id of [
      'features-section',
      'bento-sync-card',
      'bento-sync-step-fill',
      'bento-sync-trigger-btn',
      'bento-vault-card',
      'bento-vault-preview',
      'bento-vault-switch-vault',
      'bento-mcp-copy-btn',
    ]) {
      expect(
        features.host.querySelector(`[data-testid="${id}"]`),
      ).not.toBeNull();
    }
    features.unmount();

    const interaction = mountComponent(HybridInteractionSection);
    for (const id of [
      'interaction-section',
      'stealth-matrix-card',
      'stealth-suite-botd',
      'stealth-probe-1',
      'interaction-mode-operon-btn',
      'interaction-mode-legacy-btn',
      'interaction-takeover-btn',
      'interaction-target-canvas',
      'interaction-viewport',
    ]) {
      expect(
        interaction.host.querySelector(`[data-testid="${id}"]`),
      ).not.toBeNull();
    }
    interaction.unmount();

    const faq = mountComponent(FaqSection);
    expect(
      faq.host.querySelector('[data-testid="faq-section"]'),
    ).not.toBeNull();
    expect(
      faq.host.querySelector('[data-testid="faq-col-left"]'),
    ).not.toBeNull();
    expect(
      faq.host.querySelector('[data-testid="faq-trigger-faq-1"]'),
    ).not.toBeNull();
    faq.unmount();

    const footer = mountComponent(LandingFooter, {
      prioritizedOsLinks: 'Windows · macOS · Linux',
    });
    for (const id of [
      'landing-footer',
      'footer-releases-btn',
      'footer-docs-btn',
      'footer-github-btn',
    ]) {
      expect(footer.host.querySelector(`[data-testid="${id}"]`)).not.toBeNull();
    }
    footer.unmount();
  });

  it('renders ProductCard, QuizPreviewFrame interaction, and props-driven FaqSection', async () => {
    const productCard = mountComponent(ProductCard, {
      ctaLabel: 'Explore Quiz',
      distributionLabel: 'Web · PWA Offline',
      externalLabel: 'Open Quiz App',
      externalUrl: 'https://quiz.tuquet.com',
      icon: { template: '<svg />' },
      name: 'Operon Quiz',
      pillars: ['Offline', '44 packs', 'TTS'],
      routePath: '/quiz',
      summary: 'Offline quiz studio.',
      tagline: 'Study anywhere',
      testId: 'home-product-card-quiz',
    });
    expect(
      productCard.host
        .querySelector('[data-testid="home-product-card-quiz-cta"]')
        ?.getAttribute('href'),
    ).toBe('/quiz');
    expect(
      productCard.host
        .querySelector('[data-testid="home-product-card-quiz-external"]')
        ?.getAttribute('href'),
    ).toBe('https://quiz.tuquet.com');
    productCard.unmount();

    const quizPreview = mountComponent(QuizPreviewFrame);
    expect(
      quizPreview.host.querySelector('[data-testid="quiz-preview-feedback"]'),
    ).toBeNull();
    quizPreview.host
      .querySelector<HTMLButtonElement>('[data-testid="quiz-preview-option-1"]')
      ?.click();
    await nextTick();
    expect(
      quizPreview.host.querySelector('[data-testid="quiz-preview-feedback"]')
        ?.textContent,
    ).toContain(enLanding.quizPreviewCorrect);
    quizPreview.unmount();

    const customFaq = mountComponent(FaqSection, {
      items: [{ answer: 'Yes.', question: 'Custom Q?', value: 'c-1' }],
      title: 'Custom FAQ',
    });
    expect(
      customFaq.host.querySelector('[data-testid="faq-title"]')?.textContent,
    ).toContain('Custom FAQ');
    expect(
      customFaq.host.querySelector('[data-testid="faq-trigger-c-1"]')
        ?.textContent,
    ).toContain('Custom Q?');
    customFaq.unmount();
  });
});
