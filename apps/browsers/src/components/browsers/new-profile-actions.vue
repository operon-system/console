<script setup lang="ts">
import {
  Button,
  ButtonGroup,
  ButtonGroupSeparator,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { ChevronDown, Layers, Plus, Settings2 } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'NewProfileActions' });

defineProps<{
  compactMobile?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  create: [];
  openBatch: [];
  openSettings: [];
}>();
</script>

<template>
  <Button
    v-if="compactMobile"
    size="icon"
    class="size-9 shrink-0 touch-manipulation sm:hidden"
    :disabled="disabled"
    :aria-label="$t('browsers.new_profile')"
    :title="$t('browsers.new_profile')"
    data-testid="browsers-new-profile-mobile-btn"
    @click="emit('create')"
  >
    <Plus />
  </Button>

  <ButtonGroup
    class="shrink-0"
    :class="compactMobile ? 'hidden sm:inline-flex' : undefined"
  >
    <Button
      size="sm"
      class="shrink-0 whitespace-nowrap"
      :class="compactMobile ? 'h-9 px-3' : undefined"
      :disabled="disabled"
      :aria-label="$t('browsers.new_profile')"
      :title="$t('browsers.new_profile')"
      data-testid="browsers-new-profile-btn"
      @click="emit('create')"
    >
      <Plus data-icon="inline-start" />
      <span class="hidden sm:inline">{{ $t('browsers.new_profile') }}</span>
    </Button>
    <ButtonGroupSeparator class="bg-primary-foreground/25" />
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          :size="compactMobile ? 'icon' : 'icon-sm'"
          :class="compactMobile ? 'h-9 w-8' : undefined"
          :disabled="disabled"
          :aria-label="$t('common.actions')"
          :title="$t('common.actions')"
          data-testid="browsers-create-menu-btn"
        >
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem @select="emit('create')">
            <Plus />
            <span>{{ $t('browsers.new_profile') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="browsers-batch-open"
            @select="emit('openBatch')"
          >
            <Layers />
            <span>{{ $t('browsers.batch_btn') }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator class="sm:hidden" />
        <DropdownMenuGroup class="sm:hidden">
          <DropdownMenuItem @select="emit('openSettings')">
            <Settings2 />
            <span>{{ $t('browsers.settings_btn') }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  </ButtonGroup>
</template>
