<script lang="ts" setup>
import type { BrowserPresetItem } from '../../api/browsers';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

defineOptions({ name: 'PresetSummaryCard' });

withDefaults(
  defineProps<{
    preset: BrowserPresetItem | null;
    testId?: string;
  }>(),
  {
    testId: 'preset-summary-card',
  },
);
</script>

<template>
  <Card
    v-if="preset"
    class="bg-muted/30 col-span-full gap-1 py-2.5 shadow-none"
    :data-testid="testId"
  >
    <CardHeader class="px-3.5 pb-0">
      <CardTitle class="text-sm font-medium">
        {{ preset.label }}
      </CardTitle>
    </CardHeader>
    <CardContent
      class="text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 px-3.5 text-xs tabular-nums"
    >
      <span>{{ preset.osPlatform }} {{ preset.osVersion }}</span>
      <span>{{ preset.browserBrand }}</span>
      <span>
        {{ preset.hardwareConcurrency }} CPU / {{ preset.deviceMemoryGb }} GB
      </span>
      <span>
        {{ preset.screenWidth }}×{{ preset.screenHeight }} ·
        {{ preset.devicePixelRatio }}x
      </span>
    </CardContent>
  </Card>
</template>
