<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';

import { Badge, Button, Kbd, Separator } from '@operon-core/shadcn-ui';

import { X } from '@lucide/vue';

defineOptions({ name: 'OperonVxeBulkBar' });

const props = withDefaults(
  defineProps<{
    count: number;
    selectedLabel: string;
    showCountBadge?: boolean;
  }>(),
  {
    showCountBadge: true,
  },
);

const emit = defineEmits<{
  clear: [];
}>();

function handleEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.count > 0) {
    if (document.querySelector('[data-state="open"][role="dialog"]')) return;
    emit('clear');
  }
}

onMounted(() => window.addEventListener('keydown', handleEsc));
onBeforeUnmount(() => window.removeEventListener('keydown', handleEsc));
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
      v-if="count > 0"
      class="border-border bg-popover/95 text-popover-foreground fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl border px-3 py-2 shadow-xl backdrop-blur-md"
    >
      <div class="flex items-center gap-2 pr-1">
        <Badge
          v-if="showCountBadge"
          variant="default"
          class="font-mono text-xs"
        >
          {{ count }}
        </Badge>
        <span class="text-xs font-medium whitespace-nowrap">
          {{ selectedLabel }}
        </span>
      </div>

      <Separator orientation="vertical" class="mx-1 h-5" />

      <slot></slot>

      <Separator orientation="vertical" class="mx-1 h-5" />

      <Button
        variant="ghost"
        size="sm"
        class="text-muted-foreground h-8 gap-1.5 px-2 text-xs"
        @click="emit('clear')"
      >
        <X data-icon="inline-start" />
        <Kbd class="text-2xs">Esc</Kbd>
      </Button>
    </div>
  </Transition>
</template>
