<script setup lang="ts">
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { ChevronDown } from '@lucide/vue';

defineOptions({ name: 'SecondarySidebarSection' });

const props = withDefaults(
  defineProps<{
    class?: string;
    contentClass?: string;
    defaultOpen?: boolean;
    open?: boolean;
    title: string;
  }>(),
  {
    class: undefined,
    contentClass: undefined,
    defaultOpen: true,
    open: undefined,
  },
);

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();
</script>

<template>
  <Collapsible
    v-slot="{ open: sectionOpen }"
    :default-open="defaultOpen"
    :open="open"
    :class="cn('border-b border-sidebar-border/60', props.class)"
    @update:open="(val) => emit('update:open', val)"
  >
    <div class="flex h-8 items-center justify-between gap-2 px-3">
      <CollapsibleTrigger
        class="text-muted-foreground hover:text-foreground flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left text-[11px] font-semibold tracking-wider uppercase transition-colors"
      >
        <ChevronDown
          :class="
            cn(
              'size-3.5 shrink-0 transition-transform duration-150',
              !sectionOpen && '-rotate-90',
            )
          "
        />
        <slot name="icon"></slot>
        <span class="truncate">{{ title }}</span>
      </CollapsibleTrigger>

      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-0.5">
        <slot name="actions"></slot>
      </div>
    </div>

    <CollapsibleContent :class="contentClass">
      <slot></slot>
    </CollapsibleContent>
  </Collapsible>
</template>
