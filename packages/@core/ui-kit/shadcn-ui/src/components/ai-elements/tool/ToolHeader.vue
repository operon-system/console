<script setup lang="ts">
import type { HTMLAttributes } from 'vue';

import type { AiToolState } from '../types';

import { computed } from 'vue';

import { cn } from '@operon-core/shared/utils';

import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ShieldAlert,
  Wrench,
  XCircle,
} from '@lucide/vue';

import { Badge } from '../../../ui/badge';
import { CollapsibleTrigger } from '../../../ui/collapsible';

const props = defineProps<{
  class?: HTMLAttributes['class'];
  state: AiToolState;
  title?: string;
  type: string;
}>();

const displayTitle = computed(() => props.title || props.type);

const badgeInfo = computed(() => {
  switch (props.state) {
    case 'approval-requested': {
      return {
        icon: Clock,
        label: 'Awaiting Approval',
        variant: 'outline' as const,
      };
    }
    case 'approval-responded': {
      return {
        icon: CheckCircle2,
        label: 'Approved',
        variant: 'secondary' as const,
      };
    }
    case 'awaiting-input':
    case 'input-available':
    case 'input-complete':
    case 'input-streaming': {
      return {
        icon: Clock,
        label: props.state === 'input-streaming' ? 'Streaming' : 'Running',
        variant: 'secondary' as const,
      };
    }
    case 'complete':
    case 'output-available': {
      return {
        icon: CheckCircle2,
        label: 'Completed',
        variant: 'secondary' as const,
      };
    }
    case 'error':
    case 'output-error': {
      return {
        icon: XCircle,
        label: 'Error',
        variant: 'destructive' as const,
      };
    }
    case 'output-denied': {
      return {
        icon: ShieldAlert,
        label: 'Denied',
        variant: 'outline' as const,
      };
    }
    default: {
      return {
        icon: Clock,
        label: 'Pending',
        variant: 'secondary' as const,
      };
    }
  }
});
</script>

<template>
  <CollapsibleTrigger
    :class="
      cn(
        'flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/40',
        props.class,
      )
    "
  >
    <div class="flex min-w-0 items-center gap-2">
      <Wrench class="size-4 shrink-0 text-muted-foreground" />
      <span class="truncate text-sm font-medium">{{ displayTitle }}</span>
      <Badge :variant="badgeInfo.variant" class="shrink-0 gap-1 rounded-full">
        <component
          :is="badgeInfo.icon"
          :class="
            cn(
              'size-3',
              (state === 'input-streaming' ||
                state === 'awaiting-input' ||
                state === 'input-complete') &&
                'animate-pulse',
            )
          "
        />
        <span>{{ badgeInfo.label }}</span>
      </Badge>
    </div>
    <ChevronDown
      class="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
    />
  </CollapsibleTrigger>
</template>
