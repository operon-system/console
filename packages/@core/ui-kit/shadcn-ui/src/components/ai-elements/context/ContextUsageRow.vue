<script setup lang="ts">
import { formatTokenCount, useContextValue } from './context';

const props = withDefaults(
  defineProps<{
    kind?: 'cached' | 'input' | 'output' | 'reasoning';
    label?: string;
  }>(),
  {
    kind: 'input',
    label: undefined,
  },
);

const { usage } = useContextValue();

const value = () => {
  switch (props.kind) {
    case 'cached': {
      return usage.value?.cachedInputTokens ?? 0;
    }
    case 'output': {
      return usage.value?.outputTokens ?? 0;
    }
    case 'reasoning': {
      return usage.value?.reasoningTokens ?? 0;
    }
    default: {
      return usage.value?.inputTokens ?? 0;
    }
  }
};

const defaultLabel = () => {
  switch (props.kind) {
    case 'cached': {
      return 'Cached';
    }
    case 'output': {
      return 'Output';
    }
    case 'reasoning': {
      return 'Reasoning';
    }
    default: {
      return 'Input';
    }
  }
};
</script>

<template>
  <div class="flex items-center justify-between">
    <span class="text-muted-foreground">{{ label ?? defaultLabel() }}</span>
    <span class="font-mono tabular-nums">{{ formatTokenCount(value()) }}</span>
  </div>
</template>
