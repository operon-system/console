// @vitest-environment happy-dom
import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import AuthLayout from '../../../layouts/auth.vue';

const isDarkRef = ref(true);

vi.mock('@operon/preferences', () => ({
  preferences: {
    app: { name: 'Operon' },
    logo: { source: '/logo.svg', sourceDark: '/logo-dark.svg' },
  },
  usePreferences: () => ({
    isDark: isDarkRef,
  }),
}));

vi.mock('@operon/layouts', () => ({
  AuthPageLayout: defineComponent({
    name: 'AuthPageLayoutStub',
    setup(_props, { slots }) {
      return () => h('div', { class: 'auth-layout-stub' }, slots.slogan?.());
    },
  }),
}));

vi.mock('#/components/hairline', () => {
  const mkLoader = () => () =>
    Promise.resolve(() => ({ destroy: vi.fn(), update: vi.fn() }));
  return {
    HairlineFigure: defineComponent({
      name: 'HairlineFigureStub',
      props: {
        load: {
          required: true,
          type: Function,
        },
      },
      setup(props) {
        return () =>
          h('div', {
            class: 'hairline-figure-stub',
            'data-has-loader': String(typeof props.load === 'function'),
            'data-theme': isDarkRef.value ? 'dark' : 'light',
          });
      },
    }),
    hub: mkLoader(),
    keyboard: mkLoader(),
    padlock: mkLoader(),
    phone: mkLoader(),
    settle: mkLoader(),
    vault: mkLoader(),
  };
});

describe('auth banner hairline integration', () => {
  it('mounts a randomized HairlineFigure loader and updates theme reactively', async () => {
    isDarkRef.value = true;
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(AuthLayout);

    try {
      app.mount(container);
      await nextTick();

      const el = container.querySelector<HTMLElement>('.hairline-figure-stub');
      expect(el?.dataset.hasLoader).toBe('true');
      expect(el?.dataset.theme).toBe('dark');

      isDarkRef.value = false;
      await nextTick();

      expect(el?.dataset.theme).toBe('light');
      expect(container.querySelectorAll('button').length).toBe(0);
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
