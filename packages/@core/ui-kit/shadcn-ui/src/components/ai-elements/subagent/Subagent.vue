<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Bot, CheckCircle2, CirclePause, Loader2, XCircle } from '@lucide/vue';

import { Badge } from '../../../ui/badge';
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '../../../ui/trace';
import { Shimmer } from '../../shimmer';

export type SubagentRunStatus = 'error' | 'finished' | 'running' | 'suspended';

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes['class'];
    defaultOpen?: boolean;
    name: string;
    status?: SubagentRunStatus;
    summary?: string;
  }>(),
  {
    defaultOpen: false,
    status: 'finished',
    summary: undefined,
  },
);

const statusBadge = computed(() => {
  switch (props.status) {
    case 'error': {
      return {
        icon: XCircle,
        label: 'Failed',
        variant: 'destructive' as const,
      };
    }
    case 'running': {
      return { icon: Loader2, label: 'Running', variant: 'secondary' as const };
    }
    case 'suspended': {
      return {
        icon: CirclePause,
        label: 'Paused',
        variant: 'outline' as const,
      };
    }
    default: {
      return {
        icon: CheckCircle2,
        label: 'Done',
        variant: 'secondary' as const,
      };
    }
  }
});
</script>

<template>
  <Trace
    :class="
      cn('rounded-lg border border-border/70 bg-card/60 px-3 py-2', props.class)
    "
  >
    <TraceCollapsible :default-open="defaultOpen">
      <TraceCollapsibleTrigger>
        <TraceLine>
          <TraceIcon>
            <Bot class="size-4" />
          </TraceIcon>
          <TraceTitle class="flex items-center gap-2">
            <Shimmer v-if="status === 'running'" as="span" :duration="1.6">
              {{ name }}
            </Shimmer>
            <span v-else>{{ name }}</span>
            <Badge :variant="statusBadge.variant" class="gap-1 rounded-full">
              <component
                :is="statusBadge.icon"
                :class="cn('size-3', status === 'running' && 'animate-spin')"
              />
              <span>{{ statusBadge.label }}</span>
            </Badge>
            <span
              v-if="summary"
              class="truncate text-xs font-normal text-muted-foreground"
            >
              {{ summary }}
            </span>
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <div class="flex flex-col gap-2 pt-1.5">
          <slot></slot>
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  </Trace>
</template>
