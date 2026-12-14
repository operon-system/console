<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed, nextTick, ref, watch } from 'vue';

import { cn } from '@operon-core/shared/utils';

import Ansi from 'ansi-to-vue3';

import { useTerminalContext } from './context';

interface Props extends /* @vue-ignore */ HTMLAttributes {
  class?: HTMLAttributes['class'];
  maxLines?: number;
}

const props = withDefaults(defineProps<Props>(), {
  class: undefined,
  maxLines: 1500,
});

const { output, isStreaming, autoScroll } =
  useTerminalContext('TerminalContent');
const containerRef = ref<HTMLDivElement | null>(null);
const userScrolledUp = ref(false);
const showAllLines = ref(false);

/** Resolve inline `\r` progress overwrites per line so `ansi-to-vue3` never erases prior lines. */
function normalizeCarriageReturns(raw: string): string {
  if (!raw.includes('\r')) return raw;
  return raw
    .split(/\r?\n/)
    .map((line) => {
      if (!line.includes('\r')) return line;
      return (
        line
          .split('\r')
          .toReversed()
          .find((part) => part.length > 0) ?? ''
      );
    })
    .join('\n');
}

const normalizedState = computed(() => {
  const raw = output.value;
  if (showAllLines.value || props.maxLines <= 0) {
    return {
      text: normalizeCarriageReturns(raw),
      totalLines: 0,
      truncated: false,
    };
  }
  const lines = raw.split(/\r?\n/);
  if (lines.length <= props.maxLines) {
    return {
      text: normalizeCarriageReturns(raw),
      totalLines: lines.length,
      truncated: false,
    };
  }
  const tail = lines.slice(-props.maxLines).join('\n');
  return {
    text: normalizeCarriageReturns(tail),
    totalLines: lines.length,
    truncated: true,
  };
});

const normalizedOutput = computed(() => normalizedState.value.text);

function handleScroll() {
  const el = containerRef.value;
  if (!el) return;
  const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  userScrolledUp.value = distanceFromBottom > 24;
}

watch(
  [normalizedOutput, autoScroll],
  () => {
    if (autoScroll.value && !userScrolledUp.value) {
      nextTick(() => {
        if (containerRef.value) {
          containerRef.value.scrollTop = containerRef.value.scrollHeight;
        }
      });
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    ref="containerRef"
    :class="
      cn(
        'max-h-96 overflow-auto p-4 font-mono text-sm leading-relaxed',
        props.class,
      )
    "
    v-bind="$attrs"
    @scroll="handleScroll"
  >
    <slot>
      <div
        v-if="normalizedState.truncated"
        class="mb-2 flex items-center justify-between gap-2 rounded border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-xs text-zinc-400"
      >
        <span class="tabular-nums">
          Showing last {{ props.maxLines }} of
          {{ normalizedState.totalLines }} lines
        </span>
        <button
          type="button"
          class="cursor-pointer font-medium text-zinc-200 underline-offset-2 hover:underline"
          @click="showAllLines = true"
        >
          Load full output
        </button>
      </div>
      <pre
        class="whitespace-pre-wrap wrap-break-word"
      ><Ansi>{{ normalizedOutput }}</Ansi><span
          v-if="isStreaming"
          class="ml-0.5 inline-block h-4 w-2 animate-pulse bg-zinc-100"
      ></span></pre>
    </slot>
  </div>
</template>
