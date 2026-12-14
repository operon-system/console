<script setup lang="ts">
import type { VxeCheckboxHeaderBinding } from './use-vxe-checkbox-header';

import { computed } from 'vue';

import { $t } from '@operon/locales';

import {
  Checkbox,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ListChecks,
  Minus,
  X,
} from '@lucide/vue';

defineOptions({ name: 'OperonVxeCheckboxHeader' });

const props = defineProps<{
  binding: VxeCheckboxHeaderBinding;
}>();

const headerState = computed(() => props.binding.headerCheckboxState.value);
const total = computed(() => props.binding.totalRows.value);
const loaded = computed(() => props.binding.loadedCount.value);
const selected = computed(() => props.binding.selectedCount.value);
const busy = computed(() => props.binding.selectingAll.value);

function handleCheckboxUpdate(next: 'indeterminate' | boolean) {
  void props.binding.toggleHeaderCheckbox(
    next === true || next === 'indeterminate',
  );
}
</script>

<template>
  <div
    class="inline-flex items-center justify-center gap-0.5"
    data-testid="vxe-header-checkbox-group"
    @click.stop
  >
    <Checkbox
      :aria-label="$t('common.table.selectAllMatching', { count: total })"
      class="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:border-primary cursor-pointer"
      data-testid="vxe-header-select-all"
      :disabled="busy || total === 0"
      :model-value="headerState"
      @update:model-value="handleCheckboxUpdate"
    >
      <Minus v-if="headerState === 'indeterminate'" class="size-3.5" />
      <Check v-else class="size-3.5" />
    </Checkbox>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <button
          :aria-label="$t('common.table.selectAllMatching', { count: total })"
          class="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex h-5 w-4 shrink-0 items-center justify-center rounded-sm transition-colors outline-none disabled:pointer-events-none disabled:opacity-40"
          data-testid="vxe-header-select-menu-trigger"
          :disabled="busy || total === 0"
          type="button"
          @click.stop
        >
          <ChevronDown class="size-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        class="w-52"
        data-testid="vxe-header-select-menu"
        @click.stop
      >
        <DropdownMenuItem
          data-testid="vxe-header-action-select-all"
          :disabled="total === 0"
          @select="() => void binding.selectAllMatching()"
        >
          <Check class="size-3.5 opacity-75" />
          <span>{{
            $t('common.table.selectAllMatching', { count: total })
          }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="loaded < total"
          data-testid="vxe-header-action-select-loaded"
          :disabled="loaded === 0"
          @select="() => void binding.selectLoadedRows()"
        >
          <ListChecks class="size-3.5 opacity-75" />
          <span>{{
            $t('common.table.selectLoadedRows', { count: loaded })
          }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          data-testid="vxe-header-action-invert"
          :disabled="loaded === 0"
          @select="() => void binding.invertLoadedSelection()"
        >
          <ArrowLeftRight class="size-3.5 opacity-75" />
          <span>{{ $t('common.table.invertSelection') }}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          data-testid="vxe-header-action-clear"
          :disabled="selected === 0"
          @select="() => void binding.clearSelection()"
        >
          <X class="size-3.5 opacity-75" />
          <span>{{ $t('common.clearSelection') }}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
