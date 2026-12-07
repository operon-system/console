<script lang="ts" setup>
import type { CiRunStatus, CiStepBlock } from '../utils/ci-log-parser';

import { Spinner } from '@operon-core/shadcn-ui';

import { CheckCircle2, CircleDashed, CirclePause, XCircle } from '@lucide/vue';

defineOptions({ name: 'RunStatusIcon' });

defineProps<{
  status: CiRunStatus | CiStepBlock['status'];
}>();
</script>

<template>
  <XCircle v-if="status === 'fail'" class="size-4 shrink-0 text-destructive" />
  <Spinner v-else-if="status === 'running'" class="shrink-0 text-primary" />
  <CirclePause
    v-else-if="status === 'stopped'"
    class="size-4 shrink-0 text-warning"
  />
  <CheckCircle2
    v-else-if="status === 'pass'"
    class="size-4 shrink-0 text-success"
  />
  <CircleDashed v-else class="size-4 shrink-0 text-muted-foreground" />
</template>
