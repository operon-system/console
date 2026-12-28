<script lang="ts" setup>
import { computed } from 'vue';

import {
  CodeBlock,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from '@operon-core/shadcn-ui';

import { $t } from '../../locales';
import InlineCodeText from '../InlineCodeText.vue';

defineOptions({ name: 'QuizCodeTraceBlock' });

const props = withDefaults(
  defineProps<{
    code: string;
    showTrace?: boolean;
    trace?: Array<{ line: number; note: string }>;
  }>(),
  {
    showTrace: false,
    trace: () => [],
  },
);

const lines = computed(() => props.code.replace(/\n$/, '').split('\n'));

const traceByLine = computed(() => {
  const map = new Map<number, string[]>();
  for (const item of props.trace) {
    const existing = map.get(item.line);
    if (existing) existing.push(item.note);
    else map.set(item.line, [item.note]);
  }
  return map;
});
</script>

<template>
  <CodeBlock
    size="sm"
    :data-testid="showTrace && trace.length > 0 ? 'quiz-trace' : undefined"
  >
    <CodeBlockHeader v-if="trace.length > 0">
      <CodeBlockTitle>{{ $t('quiz.traceLabel') }}</CodeBlockTitle>
      <span class="text-xs text-muted-foreground tabular-nums">
        {{ $t('quiz.traceCount', { n: trace.length }) }}
      </span>
    </CodeBlockHeader>
    <CodeBlockContent line-numbers wrap class="text-xs sm:text-sm">
      <template v-for="(line, idx) in lines" :key="idx">
        <CodeBlockLine
          :variant="
            showTrace && traceByLine.has(idx + 1) ? 'highlighted' : 'default'
          "
        >
          {{ line }}
        </CodeBlockLine>
        <span
          v-if="showTrace && traceByLine.has(idx + 1)"
          class="col-span-2 -mx-2.5 block border-l-2 border-primary bg-primary/5 px-3 py-1 font-sans text-xs leading-snug text-primary"
          data-testid="quiz-trace-note"
        >
          <span
            v-for="(note, nIdx) in traceByLine.get(idx + 1)"
            :key="nIdx"
            class="block"
          >
            ↳ <InlineCodeText :text="note" />
          </span>
        </span>
      </template>
    </CodeBlockContent>
  </CodeBlock>
</template>
