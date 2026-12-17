import { createApp, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { describe, expect, it, vi } from 'vitest';

import { createLandingRoutes } from '../bootstrap';
import Marquee from '../components/Marquee.vue';
import ScrollReveal from '../components/ScrollReveal.vue';
import SpotlightBeam from '../components/SpotlightBeam.vue';
import SpotlightCard from '../components/SpotlightCard.vue';
import {
  parseReleaseStreams,
  summarizeWorkflowRuns,
} from '../composables/useReleaseFeed';
import enLanding from '../locales/langs/en-US/landing.json';
import viLanding from '../locales/langs/vi-VN/landing.json';
import { detectClientOs, getPrioritizedOsList } from '../utils/platform';
import BrowserIsolationOverview from '../views/landing/components/BrowserIsolationOverview.vue';
import FaqSection from '../views/landing/components/FaqSection.vue';
import FeaturesBentoSection from '../views/landing/components/FeaturesBentoSection.vue';
import LandingHeader from '../views/landing/components/LandingHeader.vue';
import LandingHero from '../views/landing/components/LandingHero.vue';
import StealthBenchmarkSection from '../views/landing/components/StealthBenchmarkSection.vue';
import TestimonialsSection from '../views/landing/components/TestimonialsSection.vue';

vi.mock('#/locales', () => ({
  $t: (key: string) => {
    const subKey = key.replace(/^landing\./, '') as keyof typeof enLanding;
    return enLanding[subKey] ?? key;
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
  it('resolves root, /landing, and fallback redirect cleanly for public deployment', () => {
    const routes = createLandingRoutes();
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    });

    expect(router.resolve('/').name).toBe('LandingHome');
    expect(router.resolve('/landing').name).toBe('LandingAlias');
    expect(routes.at(-1)).toEqual({
      path: '/:pathMatch(.*)*',
      redirect: '/',
    });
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

  it('renders SpotlightBeam and HeroCarousel inside LandingHero without Open Web Console button', async () => {
    const onCopy = vi.fn();
    const view = mountComponent(LandingHero, {
      copyStatus: 'idle',
      desktopCtaLabel: 'Download for Windows',
      heroCopyLabel: 'Copy Install Command',
      onCopyInstall: onCopy,
    });

    expect(view.host.querySelector('.landing-spotlight-beam')).not.toBeNull();
    expect(view.host.textContent).not.toContain('Open Web Console');
    expect(view.host.textContent).toContain(enLanding.heroSlide1Title);
    expect(view.host.textContent).toContain(enLanding.heroPrompt1Step1);
    expect(view.host.textContent).toContain('fb.comment.v2');

    const portalPresetBtn = [...view.host.querySelectorAll('button')].find(
      (btn) => btn.textContent?.includes(enLanding.heroPrompt2Chip),
    );
    portalPresetBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain('portal.export.v2');

    const firstBtn = view.host.querySelector('button');
    firstBtn?.click();
    await nextTick();
    expect(onCopy).toHaveBeenCalledTimes(1);

    const nextSlideBtn = view.host.querySelector<HTMLButtonElement>(
      'button[aria-label="Next slide"]',
    );
    nextSlideBtn?.click();
    await nextTick();
    expect(view.host.textContent).toContain(enLanding.heroSlide2Title);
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

  it('renders Marquee vertical/reverse tracks and TestimonialsSection columns', () => {
    const marquee = mountComponent(Marquee, {
      repeat: 3,
      reverse: true,
      vertical: true,
    });
    const tracks = marquee.host.querySelectorAll('.landing-marquee-track');
    expect(tracks).toHaveLength(3);
    expect(tracks[0]?.classList.contains('landing-marquee-vertical')).toBe(
      true,
    );
    expect(tracks[0]?.classList.contains('landing-marquee-reverse')).toBe(true);
    marquee.unmount();

    const stories = mountComponent(TestimonialsSection);
    expect(stories.host.textContent).toContain(enLanding.storiesTitle);
    expect(stories.host.querySelectorAll('.landing-3d-stage').length).toBe(1);
    stories.unmount();
  });

  it('renders FeaturesBentoSection interactive isolation inspector, window sync, and approval gate', async () => {
    const features = mountComponent(FeaturesBentoSection);
    expect(features.host.textContent).toContain(
      '~/.operon/data/browsers/macos_arm64',
    );
    expect(features.host.textContent).toContain('2x2 Live Mirror');

    const guardBtn = [...features.host.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('Fail-Closed Guard'),
    );
    guardBtn?.click();
    await nextTick();
    expect(features.host.textContent).toContain(enLanding.bentoCoreFail);

    const mirrorBtn = [...features.host.querySelectorAll('button')].find(
      (btn) => btn.textContent?.includes(enLanding.bentoSyncActionLabel),
    );
    mirrorBtn?.click();
    await nextTick();
    expect(features.host.textContent).toContain('#2');

    const approveBtn = [...features.host.querySelectorAll('button')].find(
      (btn) => btn.textContent?.includes(enLanding.bentoGateApproveBtn),
    );
    approveBtn?.click();
    await nextTick();
    expect(features.host.textContent).toContain(enLanding.bentoGateApproved);
    features.unmount();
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

  it('shows Bot Detected on standard browser toggle and StealthBenchmarkSection checker matrix', async () => {
    const isolation = mountComponent(BrowserIsolationOverview);
    expect(isolation.host.textContent).toContain(enLanding.browserBotClean);

    const stdBtn = [...isolation.host.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes(enLanding.browserCompareStdTitle),
    );
    stdBtn?.click();
    await nextTick();
    expect(isolation.host.textContent).toContain(enLanding.browserBotDetected);
    isolation.unmount();

    const stealth = mountComponent(StealthBenchmarkSection);
    expect(stealth.host.textContent).toContain('FingerprintJS BotD');
    const creepBtn = [...stealth.host.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('CreepJS'),
    );
    creepBtn?.click();
    await nextTick();
    expect(stealth.host.textContent).toContain('Grade A+');
    stealth.unmount();
  });

  it('parses CLI + Desktop versions, summarizes build health, and renders version pill in header', () => {
    const streams = parseReleaseStreams(
      [
        { prerelease: true, tag_name: 'console-v5.9.0-beta.1' },
        {
          html_url:
            'https://github.com/operon-system/operon/releases/tag/console-v5.8.2',
          published_at: '2026-12-17T06:00:00Z',
          tag_name: 'console-v5.8.2',
        },
        {
          published_at: '2026-12-17T05:55:00Z',
          tag_name: 'core-v1.2.7',
        },
      ],
      { version: '5.8.1' },
    );
    expect(streams.desktop?.version).toBe('5.8.2');
    expect(streams.cli?.version).toBe('1.2.7');

    const building = summarizeWorkflowRuns([
      { name: 'Release: Operon CLI', status: 'in_progress' },
      {
        conclusion: 'success',
        name: 'Deploy: console pages',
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
        name: 'Deploy: console pages',
        status: 'completed',
      },
    ]);
    expect(failed.overall).toBe('failed');

    const fetchMock = vi.fn(async () => ({
      json: async () => ({ version: '5.8.2' }),
      ok: true,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const header = mountComponent(LandingHeader, {
      currentLocale: 'en-US',
      isDark: true,
      logoSrc: '/logo.svg',
    });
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
      `button[aria-label="${enLanding.navMenuAria}"]`,
    );
    expect(mobileMenuBtn?.classList.contains('md:hidden')).toBe(true);
    header.unmount();
    vi.unstubAllGlobals();
  });
});
