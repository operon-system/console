<script setup lang="ts">
import { computed } from 'vue';

import { $t } from '@operon/locales';

import {
  Button,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@operon-core/shadcn-ui';

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from '@lucide/vue';

interface OperonVxePaginationProps {
  currentPage: number;
  pageSize: number;
  pageSizes?: number[];
  showTotal?: boolean;
  total: number;
}

const props = withDefaults(defineProps<OperonVxePaginationProps>(), {
  pageSizes: () => [15, 30, 50, 100, 1000],
  showTotal: false,
});

const emit = defineEmits<{
  'update:currentPage': [page: number];
  'update:pageSize': [size: number];
}>();

const pageCount = computed(() =>
  Math.max(1, Math.ceil(props.total / Math.max(1, props.pageSize))),
);

const canPrev = computed(() => props.currentPage > 1);
const canNext = computed(() => props.currentPage < pageCount.value);
</script>

<template>
  <div
    class="flex flex-col gap-3 px-1 sm:flex-row sm:items-center"
    :class="showTotal ? 'sm:justify-between' : 'sm:justify-end'"
  >
    <div v-if="showTotal" class="text-muted-foreground flex-1 text-ui-label">
      {{ $t('common.table.totalRows', { total }) }}
    </div>

    <div class="flex flex-wrap items-center gap-4 lg:gap-6">
      <div class="flex items-center gap-2">
        <p class="text-muted-foreground text-ui-label font-medium">
          {{ $t('common.table.rowsPerPage') }}
        </p>
        <Select
          :model-value="`${pageSize}`"
          @update:model-value="(val) => emit('update:pageSize', Number(val))"
        >
          <SelectTrigger class="h-8 w-auto min-w-[84px] px-2.5">
            <SelectValue :placeholder="`${pageSize}`" />
          </SelectTrigger>
          <SelectContent side="top">
            <SelectGroup>
              <SelectItem
                v-for="size in pageSizes"
                :key="size"
                :value="`${size}`"
                class="text-xs"
              >
                {{ size }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div
        class="flex min-w-[96px] items-center justify-center text-ui-label font-medium tabular-nums"
      >
        {{
          $t('common.table.pageOf', {
            page: currentPage,
            total: pageCount,
          })
        }}
      </div>

      <div class="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="icon-sm"
          class="hidden lg:flex"
          :disabled="!canPrev"
          @click="emit('update:currentPage', 1)"
        >
          <ChevronsLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          :disabled="!canPrev"
          @click="emit('update:currentPage', currentPage - 1)"
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          :disabled="!canNext"
          @click="emit('update:currentPage', currentPage + 1)"
        >
          <ChevronRight />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          class="hidden lg:flex"
          :disabled="!canNext"
          @click="emit('update:currentPage', pageCount)"
        >
          <ChevronsRight />
        </Button>
      </div>
    </div>
  </div>
</template>
