<script setup lang="ts">
import { computed } from 'vue';

import { ELEMENT_ID_SECONDARY_SIDEBAR_SLOT } from '@operon/constants';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import { getSecondarySidebarBridge } from './bridge';

defineOptions({ name: 'SecondarySidebarPortal' });

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    open?: boolean;
    title?: string;
  }>(),
  {
    disabled: false,
    open: false,
    title: 'Secondary Side Bar',
  },
);

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const bridge = getSecondarySidebarBridge();
const targetSelector = `#${ELEMENT_ID_SECONDARY_SIDEBAR_SLOT}`;

const hasShellHost = computed(() => Boolean(bridge.hostController.value));
const canTeleport = computed(
  () => !props.disabled && hasShellHost.value && bridge.targetMounted.value,
);
const showStandaloneSheet = computed(
  () => !props.disabled && !hasShellHost.value && props.open,
);
</script>

<template>
  <Teleport v-if="canTeleport" :to="targetSelector">
    <slot></slot>
  </Teleport>

  <Sheet
    v-else-if="!hasShellHost && !disabled"
    :open="showStandaloneSheet"
    @update:open="(val) => emit('update:open', val)"
  >
    <SheetContent
      side="right"
      data-testid="secondary-sidebar-fallback-sheet"
      class="bg-sidebar text-sidebar-foreground flex w-full flex-col gap-0 p-0 sm:max-w-[360px]"
    >
      <SheetHeader class="border-border shrink-0 border-b px-3 py-2.5">
        <SheetTitle
          class="truncate text-xs font-semibold tracking-wider uppercase"
        >
          {{ title }}
        </SheetTitle>
        <SheetDescription class="sr-only">{{ title }}</SheetDescription>
      </SheetHeader>
      <div class="min-h-0 flex-1 overflow-y-auto">
        <slot></slot>
      </div>
    </SheetContent>
  </Sheet>
</template>
