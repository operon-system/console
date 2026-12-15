// @vitest-environment happy-dom
import type { UIMessage } from '@tanstack/ai';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { MessageScrollerProvider } from '@operon-core/shadcn-ui';

import { describe, expect, it, vi } from 'vitest';

import { CHAT_MODELS } from '../ai/catalog';
import ChatComposer from '../components/ChatComposer.vue';
import ChatMessageList from '../components/ChatMessageList.vue';
import { chatManifest } from '../manifest';

describe('chat routing and scroll-to-bottom behavior', () => {
  it('mounts chat manifest cleanly at root path /chat without /chat/index redirect', () => {
    expect(chatManifest.defaultPath).toBe('');
    const routes = chatManifest.routes((key) => key);
    expect(routes[0]?.path).toBe('');
    expect(routes[0]?.meta?.affixTab).toBe(true);
    expect(routes[1]?.path).toBe('index');
    expect(routes[1]?.redirect).toEqual({ name: 'ChatIndex' });
  });

  it('submits ChatComposer on Enter and ignores Shift+Enter', async () => {
    const selectedModel = CHAT_MODELS[0];
    expect(selectedModel).toBeDefined();
    if (!selectedModel) return;

    const onSubmit = vi.fn();
    const host = document.createElement('div');
    document.body.append(host);

    const app = createApp(
      defineComponent({
        setup() {
          return () =>
            h(ChatComposer, {
              drafts: [],
              isLoading: false,
              mode: 'auto',
              onSubmit,
              selectedModel,
            });
        },
      }),
    );

    app.mount(host);
    await nextTick();

    const textarea = host.querySelector('textarea');
    expect(textarea).not.toBeNull();
    if (!textarea) return;

    textarea.value = 'check gateway status';
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    textarea.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        key: 'Enter',
        shiftKey: true,
      }),
    );
    await nextTick();
    expect(onSubmit).not.toHaveBeenCalled();

    textarea.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        key: 'Enter',
        shiftKey: false,
      }),
    );
    await nextTick();
    expect(onSubmit).toHaveBeenCalledWith('check gateway status');

    app.unmount();
    host.remove();
  });

  it('scrolls viewport to bottom when scrollNonce increments or user message appends', async () => {
    const scrollToSpy = vi.fn();
    const originalScrollTo = HTMLElement.prototype.scrollTo;
    HTMLElement.prototype.scrollTo = scrollToSpy;

    const host = document.createElement('div');
    document.body.append(host);

    const messages = ref<UIMessage[]>([
      {
        id: 'm1',
        parts: [{ content: 'hello', type: 'text' }],
        role: 'user',
      },
    ]);
    const scrollNonce = ref(0);

    const app = createApp(
      defineComponent({
        setup() {
          return () =>
            h(
              MessageScrollerProvider,
              { autoScroll: true, defaultScrollPosition: 'end' },
              {
                default: () =>
                  h(ChatMessageList, {
                    checkpoints: [],
                    error: null,
                    isLoading: false,
                    messages: messages.value,
                    queueLength: 0,
                    scrollNonce: scrollNonce.value,
                  }),
              },
            );
        },
      }),
    );

    app.mount(host);
    await nextTick();
    await nextTick();

    const viewport = host.querySelector(
      '[data-slot="message-scroller-viewport"]',
    );
    expect(viewport).not.toBeNull();
    if (viewport) {
      Object.defineProperty(viewport, 'scrollHeight', {
        configurable: true,
        value: 1200,
      });
      Object.defineProperty(viewport, 'clientHeight', {
        configurable: true,
        value: 400,
      });
      Object.defineProperty(viewport, 'scrollTop', {
        configurable: true,
        value: 0,
        writable: true,
      });
    }

    scrollToSpy.mockClear();
    scrollNonce.value += 1;
    await nextTick();
    await nextTick();
    expect(scrollToSpy).toHaveBeenCalledWith({ behavior: 'smooth', top: 800 });

    scrollToSpy.mockClear();
    messages.value = [
      ...messages.value,
      {
        id: 'm2',
        parts: [{ content: 'next turn', type: 'text' }],
        role: 'user',
      },
    ];
    await nextTick();
    await nextTick();
    expect(scrollToSpy).toHaveBeenCalledWith({ behavior: 'smooth', top: 800 });

    app.unmount();
    host.remove();
    HTMLElement.prototype.scrollTo = originalScrollTo;
  });
});
