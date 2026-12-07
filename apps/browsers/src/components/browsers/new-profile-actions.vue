<script setup lang="ts">
import { computed } from 'vue';

import { Button, Spinner } from '@operon-core/shadcn-ui';

import { Layers, Plus } from '@lucide/vue';

import { $t } from '../../locales';

const props = defineProps<{
  disabled?: boolean;
  /** Number of profiles created so far in the running batch. */
  progress?: number;
  /** Total profiles requested for the running batch. */
  total?: number;
}>();

const emit = defineEmits<{
  create: [];
  openBatch: [];
}>();

defineOptions({ name: 'NewProfileActions' });

const isBusy = computed(
  () => (props.progress ?? 0) > 0 && (props.progress ?? 0) < (props.total ?? 0),
);
</script>

<template>
  <div class="flex shrink-0 items-center gap-1.5">
    <Button
      variant="outline"
      size="sm"
      class="h-8 whitespace-nowrap text-xs font-normal shadow-none"
      :disabled="disabled || isBusy"
      data-testid="browsers-batch-open"
      @click="emit('openBatch')"
    >
      <Spinner v-if="isBusy" data-icon="inline-start" />
      <Layers v-else data-icon="inline-start" />
      <span>
        {{
          isBusy
            ? $t('browsers.batch_progress', {
                done: progress ?? 0,
                total: total ?? 0,
              })
            : $t('browsers.batch_btn')
        }}
      </span>
    </Button>

    <Button
      size="sm"
      class="h-8 whitespace-nowrap text-xs font-medium shadow-2xs"
      :disabled="disabled || isBusy"
      data-testid="browsers-new-profile-btn"
      @click="emit('create')"
    >
      <Plus data-icon="inline-start" />
      <span>{{ $t('browsers.new_profile') }}</span>
    </Button>
  </div>
</template>
