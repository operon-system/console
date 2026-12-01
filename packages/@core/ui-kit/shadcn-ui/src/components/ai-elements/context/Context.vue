<script setup lang="ts">
import type { AiTokenUsage } from '../types';

import { computed, provide } from 'vue';

import { HoverCard } from '../../../ui/hover-card';
import { ContextKey } from './context';

const props = defineProps<{
  maxTokens: number;
  modelId?: string;
  usage?: AiTokenUsage;
  usedTokens: number;
}>();

provide(ContextKey, {
  maxTokens: computed(() => props.maxTokens),
  modelId: computed(() => props.modelId),
  usage: computed(() => props.usage),
  usedTokens: computed(() => props.usedTokens),
});
</script>

<template>
  <HoverCard :close-delay="100" :open-delay="100">
    <slot></slot>
  </HoverCard>
</template>
