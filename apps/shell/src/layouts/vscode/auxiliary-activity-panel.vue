<script setup lang="ts">
import { ref } from 'vue';

import { SecondarySidebarHost } from '@operon/common-ui';

import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@operon-core/shadcn-ui';

import { PanelRight } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'AuxiliaryActivityPanel' });

const hasScreenSlot = ref(false);
</script>

<template>
  <div class="flex h-full flex-col">
    <SecondarySidebarHost @content-change="hasScreenSlot = $event" />

    <Empty v-if="!hasScreenSlot" class="flex-1 py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PanelRight />
        </EmptyMedia>
        <EmptyTitle class="text-xs">
          {{ $t('common.noData') }}
        </EmptyTitle>
      </EmptyHeader>
    </Empty>
  </div>
</template>
