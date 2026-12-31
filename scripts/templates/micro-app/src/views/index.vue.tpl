<script lang="ts" setup>
import { Page } from '@operon/common-ui';
import { useIsStandalone, useKernel } from '@operon/kernel';
import {
  StandaloneBrand,
  StandaloneHeaderControls,
} from '@operon/layouts';

import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@operon-core/shadcn-ui';

import { Layers } from '@lucide/vue';

defineOptions({ name: '__PASCAL_NAME__IndexView' });

const kernel = useKernel();
const isStandalone = useIsStandalone();
</script>

<template>
  <Page
    header-class="flex-nowrap min-h-13"
    content-class="flex min-h-0 flex-1 flex-col gap-3.5"
    scrollable
  >
    <template v-if="isStandalone" #header-left>
      <div class="flex min-w-0 items-center gap-2 sm:gap-3">
        <StandaloneBrand label="__PASCAL_NAME__" />
      </div>
    </template>

    <template v-if="isStandalone" #header-right>
      <StandaloneHeaderControls :show-separator="false" />
    </template>

    <Card class="border-border shadow-none">
      <CardHeader class="flex flex-row items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <Layers class="text-primary size-5" />
          <div>
            <CardTitle class="text-lg">
              {{ $t('__NAME__.title') }}
            </CardTitle>
            <CardDescription>
              {{ $t('__NAME__.description') }}
            </CardDescription>
          </div>
        </div>
        <Badge variant="outline">
          {{ kernel.auth.workspaceId || 'local-default' }}
        </Badge>
      </CardHeader>
      <CardContent />
    </Card>
  </Page>
</template>
