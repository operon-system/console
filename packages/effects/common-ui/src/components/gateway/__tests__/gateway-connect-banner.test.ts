import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import GatewayConnectBanner from '../gateway-connect-banner.vue';

describe('gateway connect banner', () => {
  it('renders CLI install instructions and Safari hint when unreachable', () => {
    const wrapper = mount(GatewayConnectBanner, {
      props: {
        installCommand: 'irm https://example.com/install.ps1 | iex',
        isSafari: true,
        isWindows: true,
        status: 'unreachable',
      },
    });
    expect(
      wrapper.find('[data-testid="gateway-connect-banner"]').exists(),
    ).toBe(true);
    expect(wrapper.text()).toContain('install.ps1');
    expect(
      wrapper.find('[data-testid="gateway-connect-safari-hint"]').exists(),
    ).toBe(true);
  });

  it('renders auth banner when gateway is healthy but token pairing is required', async () => {
    const wrapper = mount(GatewayConnectBanner, {
      props: {
        authRequired: true,
        installCommand: 'irm https://example.com/install.ps1 | iex',
        status: 'healthy',
      },
    });
    await wrapper.get('[data-testid="gateway-auth-open-btn"]').trigger('click');
    expect(wrapper.emitted('openPair')).toHaveLength(1);
  });

  it('renders nothing when healthy and authenticated', () => {
    const wrapper = mount(GatewayConnectBanner, {
      props: {
        authRequired: false,
        installCommand: 'irm https://example.com/install.ps1 | iex',
        status: 'healthy',
      },
    });
    expect(wrapper.html()).toBe('<!--v-if-->');
  });
});
