<script lang="ts" setup>
import { nextTick, useAttrs } from 'vue';

import { MoonStar, Sun } from '@lucide/vue';

import { Button } from '../../ui/button';

defineOptions({
  name: 'OperonThemeToggleButton',
  inheritAttrs: false,
});

const props = withDefaults(
  defineProps<{
    ariaLabel?: string;
    size?: 'icon' | 'icon-sm' | 'sm';
    title?: string;
    variant?: 'ghost' | 'outline';
  }>(),
  {
    ariaLabel: 'Toggle theme',
    size: 'icon',
    title: undefined,
    variant: 'ghost',
  },
);

const isDark = defineModel<boolean>({ default: false });
const attrs = useAttrs();

function toggleTheme(event: MouseEvent) {
  const canAnimate =
    typeof document !== 'undefined' &&
    typeof window !== 'undefined' &&
    typeof (
      document as Document & {
        startViewTransition?: (cb: () => Promise<void> | void) => {
          finished: Promise<void>;
          ready: Promise<void>;
        };
      }
    ).startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!canAnimate) {
    isDark.value = !isDark.value;
    return;
  }

  const x = event.clientX;
  const y = event.clientY;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  const root = document.documentElement;
  root.classList.add('theme-transitioning');

  const transition = (
    document as Document & {
      startViewTransition: (cb: () => Promise<void> | void) => {
        finished: Promise<void>;
        ready: Promise<void>;
      };
    }
  ).startViewTransition(async () => {
    isDark.value = !isDark.value;
    await nextTick();
  });

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 600,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    })
    .catch(() => {});

  transition.finished.finally(() => {
    root.classList.remove('theme-transitioning');
  });
}
</script>

<template>
  <Button
    v-bind="attrs"
    :aria-label="props.ariaLabel"
    :size="props.size"
    :title="props.title ?? props.ariaLabel"
    :variant="props.variant"
    type="button"
    @click.stop="toggleTheme"
  >
    <Sun v-if="isDark" />
    <MoonStar v-else />
  </Button>
</template>

<style>
html.theme-transitioning *,
html.theme-transitioning *::before,
html.theme-transitioning *::after {
  transition: none !important;
}
</style>
