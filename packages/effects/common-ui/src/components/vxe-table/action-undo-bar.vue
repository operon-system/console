<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue';

import { Button } from '@operon-core/shadcn-ui';

import { X } from '@lucide/vue';

defineOptions({ name: 'ActionUndoBar' });

const props = withDefaults(
  defineProps<{
    dismissLabel?: string;
    durationMs?: number;
    label: string;
    loading?: boolean;
    open: boolean;
    resetKey?: number | string;
    undoLabel?: string;
  }>(),
  {
    dismissLabel: 'Dismiss',
    durationMs: 5000,
    loading: false,
    resetKey: 0,
    undoLabel: 'Undo',
  },
);

const emit = defineEmits<{
  dismiss: [];
  undo: [];
}>();

let timer: null | ReturnType<typeof setTimeout> = null;

function clearTimer() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function scheduleTimer() {
  clearTimer();
  if (!props.open || props.durationMs <= 0 || props.loading) {
    return;
  }
  timer = setTimeout(() => {
    timer = null;
    emit('dismiss');
  }, props.durationMs);
}

watch(
  () => [props.open, props.resetKey, props.durationMs, props.loading] as const,
  () => scheduleTimer(),
  { immediate: true },
);

onBeforeUnmount(clearTimer);
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="translate-y-4 opacity-0 scale-95"
    enter-to-class="translate-y-0 opacity-100 scale-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="translate-y-0 opacity-100 scale-100"
    leave-to-class="translate-y-4 opacity-0 scale-95"
  >
    <div
      v-if="open"
      role="status"
      aria-live="polite"
      data-testid="action-undo-bar"
      class="border-border bg-popover/95 text-popover-foreground fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 overflow-hidden rounded-lg border px-3 py-2 shadow-lg backdrop-blur-md"
    >
      <span
        data-testid="action-undo-label"
        class="text-xs font-medium whitespace-nowrap"
      >
        {{ label }}
      </span>

      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="action-undo-btn"
        class="h-6 px-2.5 text-xs font-normal"
        :disabled="loading"
        @click="emit('undo')"
      >
        {{ undoLabel }}
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        data-testid="action-undo-dismiss"
        class="text-muted-foreground hover:text-foreground"
        :aria-label="dismissLabel"
        :title="dismissLabel"
        :disabled="loading"
        @click="emit('dismiss')"
      >
        <X />
      </Button>

      <div
        v-if="durationMs > 0 && !loading"
        :key="resetKey"
        aria-hidden="true"
        data-testid="action-undo-progress"
        class="action-undo-bar__progress bg-foreground/50 pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left"
        :style="{ animationDuration: `${durationMs}ms` }"
      ></div>
    </div>
  </Transition>
</template>

<style scoped>
@keyframes action-undo-countdown {
  from {
    transform: scaleX(1);
  }

  to {
    transform: scaleX(0);
  }
}

.action-undo-bar__progress {
  animation-name: action-undo-countdown;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

@media (prefers-reduced-motion: reduce) {
  .action-undo-bar__progress {
    animation: none;
  }
}
</style>
