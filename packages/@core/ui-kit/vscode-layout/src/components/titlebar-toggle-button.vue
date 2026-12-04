<script setup lang="ts">
import type { Component } from 'vue';

import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';

interface Props {
  active?: boolean;
  icon: Component;
  label: string;
  testId: string;
}

defineOptions({
  name: 'TitlebarToggleButton',
});

defineProps<Props>();

const emit = defineEmits<{
  click: [];
}>();
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        :data-testid="testId"
        :aria-label="label"
        :aria-pressed="active"
        :class="
          active
            ? 'size-7 text-foreground'
            : 'size-7 text-muted-foreground hover:text-foreground'
        "
        @click="emit('click')"
      >
        <component :is="icon" />
      </Button>
    </TooltipTrigger>
    <TooltipContent side="bottom">
      {{ label }}
    </TooltipContent>
  </Tooltip>
</template>
