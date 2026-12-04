<script setup lang="ts">
import type { DriverReleaseItem } from '../../api/browsers';

import { computed } from 'vue';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { Ellipsis, Loader2 } from '@lucide/vue';

import { $t } from '../../locales';
import { createDriverRowActionGroups } from './columns';

export interface DriverRowCallbacks {
  onInstall: (version: string) => void;
  onSelect: (version: string) => void;
  onUninstall: (version: string) => void;
}

const props = defineProps<{
  actions: DriverRowCallbacks;
  busy: boolean;
  driver: DriverReleaseItem;
  hasRunningSessions: boolean;
  installing: boolean;
}>();

const actionGroups = computed(() =>
  createDriverRowActionGroups(props.driver, props.actions, {
    busy: props.busy,
    hasRunningSessions: props.hasRunningSessions,
    installing: props.installing,
  }),
);
</script>

<template>
  <div class="flex items-center justify-end" @click.stop>
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          size="icon"
          variant="ghost"
          class="size-7"
          :disabled="busy"
          :aria-label="$t('common.actions')"
        >
          <Loader2 v-if="busy" class="size-4 animate-spin" />
          <Ellipsis v-else class="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-40">
        <template v-for="(group, index) in actionGroups" :key="group.id">
          <DropdownMenuSeparator v-if="index > 0" />
          <DropdownMenuGroup>
            <DropdownMenuItem
              v-for="item in group.items"
              :key="item.id"
              :class="
                item.destructive
                  ? 'text-destructive focus:text-destructive'
                  : undefined
              "
              :disabled="item.disabled"
              @select="item.onSelect()"
            >
              <component :is="item.icon" v-if="item.icon" />
              <span>{{ item.label }}</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </template>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
