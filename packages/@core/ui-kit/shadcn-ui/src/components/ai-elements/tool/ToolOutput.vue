<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Alert, AlertDescription } from '../../../ui/alert';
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
  errorText?: string;
  output?: unknown;
}>();

const formatted = computed(() => {
  if (props.output === undefined || props.output === null) return '';
  if (typeof props.output === 'string') return props.output;
  try {
    return JSON.stringify(props.output, null, 2);
  } catch {
    return String(props.output);
  }
});
</script>

<template>
  <div
    v-if="errorText || formatted || $slots.default"
    :class="cn('flex flex-col gap-1.5', props.class)"
  >
    <Alert v-if="errorText" variant="destructive">
      <AlertDescription>{{ errorText }}</AlertDescription>
    </Alert>
    <slot v-if="$slots.default"></slot>
    <CodeBlock
      v-else-if="formatted"
      :code="formatted"
      language="json"
      size="sm"
    >
      <CodeBlockHeader>
        <CodeBlockTitle>Result</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton :value="formatted" />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent class="max-h-64" />
    </CodeBlock>
  </div>
</template>
