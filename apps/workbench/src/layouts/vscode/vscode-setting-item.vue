<script setup lang="ts">
import { Button } from '@operon-core/shadcn-ui';

import { RotateCcw } from '@lucide/vue';

interface Props {
  category: string;
  description?: string;
  modified?: boolean;
  resetLabel?: string;
  resettable?: boolean;
  title: string;
}

defineOptions({
  name: 'VscodeSettingItem',
});

withDefaults(defineProps<Props>(), {
  description: '',
  modified: false,
  resetLabel: 'Reset',
  resettable: false,
});

const emit = defineEmits<{
  reset: [];
}>();
</script>

<template>
  <div
    data-slot="vscode-setting-item"
    :data-modified="modified ? 'true' : undefined"
    class="group relative px-3.5 py-3 transition-colors hover:bg-muted/30"
  >
    <span
      v-if="modified"
      aria-hidden="true"
      class="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary/80"
    ></span>
    <div
      class="flex items-center justify-between gap-2 text-[13px] leading-snug"
    >
      <div class="min-w-0">
        <span class="text-muted-foreground">{{ category }}: </span>
        <span class="font-semibold text-foreground">{{ title }}</span>
      </div>
      <Button
        v-if="modified && resettable"
        type="button"
        variant="ghost"
        size="icon-xs"
        :title="resetLabel"
        :aria-label="resetLabel"
        class="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        @click="emit('reset')"
      >
        <RotateCcw />
      </Button>
    </div>

    <p v-if="description" class="mt-0.5 text-xs text-muted-foreground">
      {{ description }}
    </p>

    <div class="mt-2.5">
      <slot></slot>
    </div>
  </div>
</template>
