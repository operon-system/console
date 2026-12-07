<script setup lang="ts">
import { ref } from 'vue';

import { EmptyState, SecondarySidebarHost } from '@operon/common-ui';

import { PanelRight } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'AuxiliaryActivityPanel' });

const hasScreenSlot = ref(false);
</script>

<template>
  <div class="flex h-full flex-col">
    <SecondarySidebarHost @content-change="hasScreenSlot = $event" />

    <EmptyState
      v-if="!hasScreenSlot"
      class="flex-1 py-10"
      :icon="PanelRight"
      title-class="text-xs"
      :title="$t('common.noData')"
    />
  </div>
</template>
