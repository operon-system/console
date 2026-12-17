<script lang="ts" setup>
import { Page } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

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
</script>

<template>
  <Page content-class="flex min-h-0 flex-1 flex-col gap-3.5" scrollable>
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
