<script setup lang="ts">
import type { BlockNode } from '@tanstack/markdown';

import type { HTMLAttributes } from 'vue';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { parseMarkdown, renderDocument } from '@tanstack/markdown';
import { streamingMarkdownExtension } from '@tanstack/markdown/extensions/streaming';

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from '../../../ui/code-block';

interface MarkdownSegment {
  code?: string;
  html?: string;
  key: string;
  kind: 'code' | 'html';
  lang?: string;
  title?: string;
}

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    content: string;
    streaming?: boolean;
  }>(),
  {
    streaming: false,
  },
);

const streamingExt = [streamingMarkdownExtension()];
const renderedContent = ref(props.content);
let streamFlushTimer: ReturnType<typeof setTimeout> | undefined;

function clearStreamFlushTimer() {
  if (streamFlushTimer !== undefined) {
    clearTimeout(streamFlushTimer);
    streamFlushTimer = undefined;
  }
}

onBeforeUnmount(clearStreamFlushTimer);

watch(
  [() => props.content, () => props.streaming],
  ([nextContent, isStreaming]) => {
    if (!isStreaming) {
      clearStreamFlushTimer();
      renderedContent.value = nextContent;
      return;
    }
    if (streamFlushTimer !== undefined) return;
    streamFlushTimer = setTimeout(() => {
      streamFlushTimer = undefined;
      renderedContent.value = props.content;
    }, 48);
  },
);

const segments = computed<MarkdownSegment[]>(() => {
  const raw = renderedContent.value;
  if (!raw) return [];

  const doc = parseMarkdown(raw, {
    allowHtml: false,
    extensions: props.streaming ? streamingExt : undefined,
  });

  const out: MarkdownSegment[] = [];
  let htmlBuffer: BlockNode[] = [];

  const flushHtml = () => {
    if (htmlBuffer.length === 0) return;
    const html = renderDocument(
      { children: htmlBuffer, type: 'root' },
      { allowHtml: false },
    );
    if (html) {
      out.push({
        html,
        key: `html-${out.length}`,
        kind: 'html',
      });
    }
    htmlBuffer = [];
  };

  for (const node of doc.children) {
    if (node.type === 'code') {
      flushHtml();
      out.push({
        code: node.value,
        key: `code-${out.length}`,
        kind: 'code',
        lang: node.lang || 'text',
        title: node.title || node.file || node.lang || 'code',
      });
    } else {
      htmlBuffer.push(node);
    }
  }
  flushHtml();

  return out;
});
</script>

<template>
  <div
    :class="
      cn(
        'prose prose-sm dark:prose-invert max-w-none flex flex-col gap-2.5 text-sm leading-relaxed text-foreground [&_p]:my-0 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5 [&_pre]:my-0 [&_code:not(pre_code)]:rounded [&_code:not(pre_code)]:bg-muted [&_code:not(pre_code)]:px-1.5 [&_code:not(pre_code)]:py-0.5 [&_code:not(pre_code)]:font-mono [&_code:not(pre_code)]:text-[0.8125rem]',
        props.class,
      )
    "
  >
    <template v-for="seg in segments" :key="seg.key">
      <CodeBlock
        v-if="seg.kind === 'code'"
        :code="seg.code ?? ''"
        :language="seg.lang"
        size="sm"
      >
        <CodeBlockHeader>
          <CodeBlockTitle>{{ seg.title }}</CodeBlockTitle>
          <CodeBlockActions>
            <CodeBlockCopyButton :value="seg.code ?? ''" />
          </CodeBlockActions>
        </CodeBlockHeader>
        <CodeBlockContent class="max-h-96" />
      </CodeBlock>
      <!-- Safe HTML rendered with allowHtml: false from @tanstack/markdown AST -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div v-else class="flex flex-col gap-2" v-html="seg.html"></div>
    </template>
  </div>
</template>
