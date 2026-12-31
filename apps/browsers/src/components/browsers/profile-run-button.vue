<script setup lang="ts">
import type { ButtonVariants } from '@operon-core/shadcn-ui';

import type { BrowserProfileRecord } from '../../api/browsers';
import type { BrowserActionsExecutor } from '../../composables/use-browser-actions';

import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Spinner,
} from '@operon-core/shadcn-ui';

import { ChevronDown, EyeOff, Globe, Play, Square } from '@lucide/vue';

import { $t } from '../../locales';

withDefaults(
  defineProps<{
    actions: Pick<BrowserActionsExecutor, 'requestLaunchWithUrl' | 'toggleRun'>;
    buttonClass?: string;
    mutating: boolean;
    profile: BrowserProfileRecord;
    size?: ButtonVariants['size'];
    testId?: string;
  }>(),
  {
    buttonClass: undefined,
    size: 'xs',
    testId: undefined,
  },
);
</script>

<template>
  <div class="inline-flex items-center">
    <Button
      type="button"
      :size="size"
      :variant="profile.isRunning ? 'destructive' : 'outline'"
      :class="[
        buttonClass,
        !profile.isRunning ? 'rounded-r-none border-r-0' : '',
      ]"
      :data-testid="testId"
      :disabled="mutating"
      @click="void actions.toggleRun(profile)"
    >
      <Spinner v-if="mutating" data-icon="inline-start" />
      <Square v-else-if="profile.isRunning" data-icon="inline-start" />
      <Play v-else data-icon="inline-start" />
      <span>
        {{
          profile.isRunning
            ? $t('browsers.action_stop')
            : $t('browsers.action_run')
        }}
      </span>
    </Button>

    <DropdownMenu v-if="!profile.isRunning">
      <DropdownMenuTrigger as-child>
        <Button
          type="button"
          :size="size"
          variant="outline"
          class="rounded-l-none px-1"
          :disabled="mutating"
          :aria-label="$t('common.more')"
          @click.stop
        >
          <ChevronDown class="size-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem
            @select="void actions.toggleRun(profile, { headless: true })"
          >
            <EyeOff />
            <span>{{ $t('browsers.action_run_headless') }}</span>
          </DropdownMenuItem>
          <DropdownMenuItem @select="actions.requestLaunchWithUrl(profile)">
            <Globe />
            <span>{{ $t('browsers.action_run_with_url') }}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
</template>
