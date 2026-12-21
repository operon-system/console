<script setup lang="ts">
import type { StyleValue } from 'vue';

import type { PageProps } from './types';

import { computed, ref, watch } from 'vue';

import { OperonLoading } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

defineOptions({
  name: 'Page',
});

const {
  autoContentHeight = true,
  footerFixed = false,
  heightOffset = 0,
  loading = false,
  loadingText = '',
  minLoadingTime = 50,
  scrollable = false,
} = defineProps<PageProps>();

const hasUsedSpinner = ref(Boolean(loading));

watch(
  () => loading,
  (isLoading) => {
    if (isLoading) {
      hasUsedSpinner.value = true;
    }
  },
);

const contentStyle = computed<StyleValue>(() => {
  if (!autoContentHeight) {
    return {};
  }

  return {
    '--page-content-height-offset': `${heightOffset}px`,
    marginBlockEnd: 'var(--page-content-height-offset)',
  };
});
</script>

<template>
  <div
    :class="
      cn(
        'relative flex h-full min-h-0 flex-col',
        autoContentHeight && 'overflow-hidden',
      )
    "
  >
    <header
      v-if="$slots['header-left'] || $slots['header-right']"
      data-layout-region="page-header"
      :class="
        cn(
          'flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-card/40 pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[calc(0.5rem+env(safe-area-inset-top))] sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))]',
          headerClass,
        )
      "
    >
      <div
        v-if="$slots['header-left']"
        class="flex min-w-0 flex-1 items-center gap-2"
      >
        <slot name="header-left"></slot>
      </div>

      <div
        v-if="$slots['header-right']"
        class="ml-auto flex shrink-0 flex-wrap items-center gap-1.5"
      >
        <slot name="header-right"></slot>
      </div>
    </header>

    <div
      data-layout-region="page-content"
      :class="
        cn(
          autoContentHeight ? 'min-h-0 flex-1 flex flex-col' : 'flex-1',
          scrollable
            ? 'overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]'
            : 'overflow-hidden',
          'relative p-4',
          contentClass,
        )
      "
      :style="contentStyle"
    >
      <Transition v-if="$slots.loading" name="page-loading-fade" mode="out-in">
        <div
          v-if="loading"
          key="page-loading"
          data-layout-region="page-loading"
          class="flex min-h-0 flex-1 flex-col"
          style="gap: inherit"
        >
          <slot name="loading"></slot>
        </div>
        <div
          v-else
          key="page-ready"
          class="flex min-h-0 flex-1 flex-col"
          style="gap: inherit"
        >
          <slot></slot>
        </div>
      </Transition>
      <template v-else>
        <slot></slot>
        <OperonLoading
          v-if="hasUsedSpinner"
          :min-loading-time="minLoadingTime"
          :spinning="loading"
          :text="loadingText"
        />
      </template>
    </div>
    <div
      v-if="$slots.footer"
      :class="
        cn(
          'align-center flex bg-card px-6 py-4',
          footerFixed ? 'mt-auto shrink-0' : 'shrink-0',
          footerClass,
        )
      "
    >
      <slot name="footer"></slot>
    </div>
  </div>
</template>

<style scoped>
.page-loading-fade-enter-active,
.page-loading-fade-leave-active {
  transition: opacity 150ms ease;
}

.page-loading-fade-enter-from,
.page-loading-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .page-loading-fade-enter-active,
  .page-loading-fade-leave-active {
    transition-duration: 0ms;
  }
}
</style>
