<script lang="ts" setup>
import type { CiRunStatus, CiStepBlock } from '../utils/ci-log-parser';

import {
  CheckCircle2,
  CircleDashed,
  CirclePause,
  Loader2,
  XCircle,
} from '@lucide/vue';

defineOptions({ name: 'RunStatusIcon' });

defineProps<{
  status: CiRunStatus | CiStepBlock['status'];
}>();
</script>

<template>
  <XCircle v-if="status === 'fail'" class="size-4 shrink-0 text-destructive" />
  <Loader2
    v-else-if="status === 'running'"
    class="size-4 shrink-0 animate-spin text-primary"
  />
  <CirclePause
    v-else-if="status === 'stopped'"
    class="size-4 shrink-0 text-amber-500"
  />
  <CheckCircle2
    v-else-if="status === 'pass'"
    class="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
  />
  <CircleDashed v-else class="size-4 shrink-0 text-muted-foreground" />
</template>
