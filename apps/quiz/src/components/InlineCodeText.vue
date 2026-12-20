<script lang="ts" setup>
import { computed } from 'vue';

import { parseInlineCode } from '../utils/inline-code';

defineOptions({ name: 'InlineCodeText' });

const props = defineProps<{
  text: string;
}>();

const segments = computed(() => parseInlineCode(props.text));
</script>

<template>
  <template v-for="(seg, idx) in segments" :key="idx">
    <code
      v-if="seg.code"
      class="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] font-medium text-foreground"
      >{{ seg.text }}</code
    >
    <template v-else>{{ seg.text }}</template>
  </template>
</template>
