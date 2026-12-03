<script setup lang="ts">
import type { SelectOption } from '@operon/types';

import type { Sortable } from '@operon-core/composables';

import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';

import { GripVertical } from '@operon/icons';
import { $t } from '@operon/locales';

import { useSortable } from '@operon-core/composables';

import SelectItem from './select-item.vue';

interface Item {
  key: string;
  label: string;
  position: string;
  /** Selectable position options per item; falls back to props.positionItems */
  positionItems?: SelectOption[];
}

const props = defineProps<{
  items: Item[];
  positionItems: SelectOption[];
}>();

const emit = defineEmits<{
  updateOrder: [keys: string[]];
  updatePosition: [key: string, position: string];
}>();

const listRef = ref<HTMLElement>();
let sortableInstance: null | Sortable = null;
let isUnmounted = false;

// Partition rules:
// - hidden: position === 'none' (not shown)
// - sortable: other (including auto/fixed, so preferences button stays in widget order)
//   preventing preferences from dropping out of widget.order
const sortableList = computed(() =>
  props.items.filter((item) => item.position !== 'none'),
);

const hiddenList = computed(() =>
  props.items.filter((item) => item.position === 'none'),
);
async function initSortable() {
  const container = listRef.value;
  if (!container) return;
  sortableInstance?.destroy();
  const { initializeSortable } = useSortable(container, {
    animation: 200,
    delay: 0,
    delayOnTouchOnly: false,
    handle: '.drag-handle',
    onEnd() {
      // Sortable modified DOM but sortableList computed is still previous order.
      // Read new order directly from children data-key in DOM, then append hidden entries.
      const newOrder = [...container.children]
        .map((el) => (el as HTMLElement).dataset.key)
        .filter(Boolean) as string[];
      emit('updateOrder', [...newOrder, ...hiddenList.value.map((i) => i.key)]);
    },
  });
  const initialized = await initializeSortable();
  if (isUnmounted) {
    initialized?.destroy();
    return;
  }
  sortableInstance = initialized;
}

onMounted(() => {
  void initSortable();
});
onUnmounted(() => {
  isUnmounted = true;
  sortableInstance?.destroy();
  sortableInstance = null;
});

function setPosition(key: string, value: string | undefined) {
  if (!value) return;
  emit('updatePosition', key, value);
  nextTick(() => {
    emit(
      'updateOrder',
      [...sortableList.value, ...hiddenList.value].map((i) => i.key),
    );
  });
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <div ref="listRef" class="flex flex-col gap-1">
      <div
        v-for="item in sortableList"
        :key="item.key"
        :data-key="item.key"
        class="bg-accent flex items-center rounded-md pl-2"
      >
        <GripVertical
          class="drag-handle size-4 shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing"
        />
        <SelectItem
          :items="item.positionItems ?? positionItems"
          :model-value="item.position"
          class="min-w-0 flex-1"
          @update:model-value="
            (v: string | undefined) => setPosition(item.key, v)
          "
        >
          <span class="truncate">{{ item.label }}</span>
        </SelectItem>
      </div>
    </div>
    <div v-if="hiddenList.length > 0" class="pt-2">
      <div class="text-muted-foreground mb-1">
        {{ $t('preferences.widget.hidden') }}
      </div>
      <div
        v-for="item in hiddenList"
        :key="item.key"
        class="flex items-center rounded-md"
      >
        <SelectItem
          :items="item.positionItems ?? positionItems"
          :model-value="item.position"
          class="min-w-0 flex-1"
          @update:model-value="
            (v: string | undefined) => setPosition(item.key, v)
          "
        >
          <span
            class="text-muted-foreground truncate line-through decoration-dotted"
          >
            {{ item.label }}
          </span>
        </SelectItem>
      </div>
    </div>
  </div>
</template>
