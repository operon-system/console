import { mount } from '@vue/test-utils';

import { describe, expect, it } from 'vitest';

import { Page } from '..';

describe('page.vue', () => {
  it('omits header when neither #header-left nor #header-right is provided', () => {
    const wrapper = mount(Page, {
      slots: {
        default: '<p>Full Canvas</p>',
      },
    });

    expect(wrapper.find('[data-layout-region="page-header"]').exists()).toBe(
      false,
    );
    expect(wrapper.text()).toContain('Full Canvas');
  });

  it('renders #header-left and #header-right with compact /chat header styling', () => {
    const wrapper = mount(Page, {
      slots: {
        'header-left': '<div data-testid="tabs">Profiles</div>',
        'header-right': '<button data-testid="cta">New</button>',
      },
    });

    const header = wrapper.find('[data-layout-region="page-header"]');
    expect(header.exists()).toBe(true);
    expect(header.classes()).toContain('bg-card/40');
    expect(header.classes()).toContain('border-b');
    expect(header.find('[data-testid="tabs"]').exists()).toBe(true);
    expect(header.find('[data-testid="cta"]').exists()).toBe(true);
  });

  it('right-aligns #header-right via ml-auto even when #header-left is omitted', () => {
    const wrapper = mount(Page, {
      slots: {
        'header-right': '<button data-testid="cta">Run</button>',
      },
    });

    const ctaWrapper = wrapper.find('[data-testid="cta"]').element
      .parentElement as HTMLElement | null;
    expect(ctaWrapper?.className).toContain('ml-auto');
  });

  it('renders default slot content', () => {
    const wrapper = mount(Page, {
      slots: {
        default: '<p>Default Slot Content</p>',
      },
    });

    expect(wrapper.html()).toContain('<p>Default Slot Content</p>');
  });

  it('renders footer slot when provided', () => {
    const wrapper = mount(Page, {
      slots: {
        footer: '<p>Footer Slot Content</p>',
      },
    });

    expect(wrapper.html()).toContain('<p>Footer Slot Content</p>');
  });

  it('applies custom contentClass and supports scrollable opt-in', async () => {
    const wrapper = mount(Page, {
      props: {
        contentClass: 'custom-class',
      },
    });

    const contentDiv = wrapper.find('[data-layout-region="page-content"]');
    expect(contentDiv.classes()).toContain('custom-class');
    expect(contentDiv.classes()).toContain('overflow-hidden');

    await wrapper.setProps({ scrollable: true });
    expect(contentDiv.classes()).toContain('overflow-y-auto');
  });

  it('uses full-height flex layout for automatic content height', () => {
    const wrapper = mount(Page, {
      props: {
        autoContentHeight: true,
        heightOffset: 12,
      },
      slots: {
        'header-left': '<span>Tab</span>',
      },
    });

    const content = wrapper.find('[data-layout-region="page-content"]');
    const header = wrapper.find('[data-layout-region="page-header"]');

    expect(wrapper.classes()).toContain('min-h-0');
    expect(wrapper.classes()).toContain('overflow-hidden');
    expect(header.classes()).toContain('shrink-0');
    expect(content.exists()).toBe(true);
    expect(content.classes()).toContain('min-h-0');
    expect(content.classes()).toContain('flex-1');
    expect(content.classes()).toContain('overflow-hidden');
    expect(content.attributes('style')).toContain(
      '--page-content-height-offset: 12px',
    );
    expect(content.attributes('style')).not.toContain(
      '--operon-content-height',
    );
  });

  it('positions the footer according to footerFixed', async () => {
    const wrapper = mount(Page, {
      slots: {
        footer: '<p>Footer</p>',
      },
    });

    const footer = wrapper.find('.bg-card');
    expect(footer.classes()).toContain('shrink-0');
    expect(footer.classes()).not.toContain('absolute');

    await wrapper.setProps({ footerFixed: true });

    expect(footer.classes()).toContain('mt-auto');
    expect(footer.classes()).toContain('shrink-0');
    expect(footer.classes()).not.toContain('absolute');
  });

  it('renders custom #loading slot when loading is true and switches to default slot when false', async () => {
    const wrapper = mount(Page, {
      props: {
        loading: true,
      },
      slots: {
        default: '<p>Ready Content</p>',
        'header-left': '<span>Status Page</span>',
        loading: '<p>Skeleton Loading</p>',
      },
    });

    expect(wrapper.text()).toContain('Status Page');
    expect(wrapper.find('[data-layout-region="page-loading"]').exists()).toBe(
      true,
    );
    expect(wrapper.text()).toContain('Skeleton Loading');
    expect(wrapper.text()).not.toContain('Ready Content');

    await wrapper.setProps({ loading: false });

    expect(wrapper.find('[data-layout-region="page-loading"]').exists()).toBe(
      false,
    );
    expect(wrapper.text()).toContain('Ready Content');
  });

  it('renders built-in spinner overlay when loading is true without #loading slot', () => {
    const wrapper = mount(Page, {
      props: {
        loading: true,
        loadingText: 'Checking local services...',
      },
      slots: {
        default: '<p>Main Content</p>',
      },
    });

    expect(wrapper.text()).toContain('Main Content');
    expect(wrapper.text()).toContain('Checking local services...');
  });
});
