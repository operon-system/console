<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

import { cn } from '@operon/utils';

defineOptions({ name: 'ScrollReveal' });

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    delayMs?: number;
    threshold?: number;
  }>(),
  {
    class: undefined,
    delayMs: 0,
    threshold: 0.12,
  },
);

const rootRef = useTemplateRef<HTMLElement>('rootRef');
const armed = ref(false);
const revealed = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  const el = rootRef.value;
  if (
    typeof window === 'undefined' ||
    window.IntersectionObserver === undefined ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    !(el instanceof HTMLElement)
  ) {
    revealed.value = true;
    return;
  }

  const rect = el.getBoundingClientRect();
  if (rect.top < window.innerHeight * 0.95) {
    revealed.value = true;
    return;
  }

  armed.value = true;
  observer = new window.IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        revealed.value = true;
        observer?.disconnect();
        observer = undefined;
      }
    },
    { threshold: props.threshold },
  );
  observer.observe(el);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  observer = undefined;
});
</script>

<template>
  <div
    ref="rootRef"
    :data-reveal-armed="armed ? 'true' : undefined"
    :data-revealed="revealed ? 'true' : 'false'"
    :style="
      props.delayMs > 0 ? { transitionDelay: `${props.delayMs}ms` } : undefined
    "
    :class="cn('landing-scroll-reveal', props.class)"
  >
    <slot></slot>
  </div>
</template>
