// @vitest-environment happy-dom
import type { UIMessage } from '@tanstack/ai';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { bubbleVariants, MessageMarkdown } from '@operon-core/shadcn-ui';

import { afterEach, describe, expect, it, vi } from 'vitest';

import ChatMessageTurn from '../components/ChatMessageTurn.vue';
import { useChatWorkspaceState } from '../composables/use-operon-chat';

describe('chat layout, bubble variants, and streaming performance', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses valid semantic tokens in bubbleVariants without raw HSL channel oklch/color-mix', () => {
    const tinted = bubbleVariants({ variant: 'tinted' });
    expect(tinted).toContain('bg-primary/12');
    expect(tinted).toContain('border-primary/25');
    expect(tinted).not.toContain('oklch(from');

    const secondary = bubbleVariants({ variant: 'secondary' });
    expect(secondary).not.toContain('var(--secondary),var(--foreground)');
  });

  it('keeps user bubble shrink-wrapped and aligns avatar at top without footer offset', async () => {
    const host = document.createElement('div');
    document.body.append(host);

    const userMsg: UIMessage = {
      id: 'u1',
      parts: [{ content: '/browsers', type: 'text' }],
      role: 'user',
    };
    const assistantMsg: UIMessage = {
      id: 'a1',
      parts: [{ content: 'Daemon online', type: 'text' }],
      role: 'assistant',
    };

    const app = createApp(
      defineComponent({
        setup() {
          return () =>
            h('div', [
              h(ChatMessageTurn, {
                isLast: false,
                isStreaming: false,
                message: userMsg,
              }),
              h(ChatMessageTurn, {
                isLast: true,
                isStreaming: false,
                message: assistantMsg,
              }),
            ]);
        },
      }),
    );

    app.mount(host);
    await nextTick();

    const bubbles = host.querySelectorAll('[data-slot="bubble"]');
    const userBubble = bubbles[0] as HTMLElement;
    const assistantBubble = bubbles[1] as HTMLElement;

    expect(userBubble.dataset.variant).toBe('tinted');
    expect(userBubble.dataset.align).toBe('end');
    expect(userBubble.className.split(/\s+/)).not.toContain('w-full');

    expect(assistantBubble.dataset.variant).toBe('ghost');
    expect(assistantBubble.className.split(/\s+/)).toContain('w-full');

    const avatars = host.querySelectorAll('[data-slot="message-avatar"]');
    for (const avatar of avatars) {
      expect(avatar.className).toContain('self-start');
      expect(avatar.className).not.toContain('-translate-y-8');
      expect(avatar.className).not.toContain('self-end');
    }

    app.unmount();
    host.remove();
  });

  it('coalesces streaming MessageMarkdown updates and flushes immediately when streaming ends', async () => {
    vi.useFakeTimers();

    const host = document.createElement('div');
    document.body.append(host);

    const content = ref('Hello');
    const streaming = ref(true);

    const app = createApp(
      defineComponent({
        setup() {
          return () =>
            h(MessageMarkdown, {
              content: content.value,
              streaming: streaming.value,
            });
        },
      }),
    );

    app.mount(host);
    await nextTick();
    expect(host.textContent).toContain('Hello');

    content.value = 'Hello world';
    await nextTick();
    content.value = 'Hello world!!';
    await nextTick();
    expect(host.textContent).not.toContain('Hello world!!');

    vi.advanceTimersByTime(48);
    await nextTick();
    expect(host.textContent).toContain('Hello world!!');

    content.value = 'Hello world!! Done';
    streaming.value = false;
    await nextTick();
    expect(host.textContent).toContain('Hello world!! Done');

    app.unmount();
    host.remove();
  });

  it('skips thread metadata rewrites when messageCount and title are unchanged during streaming', () => {
    const state = useChatWorkspaceState();
    const userMsg: UIMessage = {
      id: 'u1',
      parts: [{ content: 'check daemon', type: 'text' }],
      role: 'user',
    };

    state.updateActiveThreadMeta([
      userMsg,
      {
        id: 'a1',
        parts: [{ content: 'Checking', type: 'text' }],
        role: 'assistant',
      },
    ]);
    const snapshotAfterFirst = state.threads.value;

    state.updateActiveThreadMeta([
      userMsg,
      {
        id: 'a1',
        parts: [{ content: 'Checking local daemon health...', type: 'text' }],
        role: 'assistant',
      },
    ]);
    expect(state.threads.value).toBe(snapshotAfterFirst);
  });
});
