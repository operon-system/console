<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from '../../../ui/code-block';

const props = defineProps<{
  class?: HTMLAttributes['class'];
  input: unknown;
}>();

const formatted = computed(() => {
  if (typeof props.input === 'string') return props.input;
  try {
    return JSON.stringify(props.input ?? {}, null, 2);
  } catch {
    return String(props.input);
  }
});
</script>

<template>
  <div :class="cn('flex flex-col gap-1.5', props.class)">
    <CodeBlock :code="formatted" language="json" size="sm">
      <CodeBlockHeader>
        <CodeBlockTitle>Parameters</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton :value="formatted" />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent class="max-h-56" />
    </CodeBlock>
  </div>
</template>
