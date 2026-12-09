<script setup lang="ts">
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { ChevronDown, Layers, Plus } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'NewProfileActions' });

defineProps<{
  disabled?: boolean;
}>();

const emit = defineEmits<{
  create: [];
  openBatch: [];
}>();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        size="sm"
        class="h-8 shrink-0 whitespace-nowrap text-xs font-medium shadow-2xs"
        :disabled="disabled"
        data-testid="browsers-create-menu-btn"
      >
        <Plus data-icon="inline-start" />
        <span>{{ $t('browsers.new_profile') }}</span>
        <ChevronDown data-icon="inline-end" class="opacity-70" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-44">
      <DropdownMenuItem
        data-testid="browsers-new-profile-btn"
        @select="emit('create')"
      >
        <Plus class="size-3.5" />
        <span>{{ $t('browsers.new_profile') }}</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        data-testid="browsers-batch-open"
        @select="emit('openBatch')"
      >
        <Layers class="size-3.5" />
        <span>{{ $t('browsers.batch_btn') }}</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
