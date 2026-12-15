<script setup lang="ts">
import { useRouter } from 'vue-router';

import { preferences } from '@operon/preferences';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  OperonLogo,
} from '@operon-core/shadcn-ui';

import { Home, LockKeyhole, RefreshCw, Settings } from '@lucide/vue';

import {
  closeWindow,
  isTauriEnvironment,
  minimizeWindow,
  toggleMaximizeWindow,
} from '#/adapter/desktop';
import { checkAndNotifyUpdate } from '#/adapter/desktop/updater';
import { useAppVersion } from '#/composables/use-app-version';
import { $t } from '#/locales';

interface Props {
  theme?: string;
}

defineOptions({ name: 'TitlebarLogoMenu' });

withDefaults(defineProps<Props>(), {
  theme: 'light',
});

const router = useRouter();
const { version } = useAppVersion();
const isDesktop = isTauriEnvironment();

function handleOpenPreferences() {
  window.dispatchEvent(new CustomEvent('open-preferences'));
}

function handleOpenLockScreen() {
  window.dispatchEvent(new CustomEvent('open-lock-screen-modal'));
}
</script>

<template>
  <DropdownMenu :modal="false">
    <DropdownMenuTrigger as-child>
      <div
        role="button"
        tabindex="0"
        data-testid="workbench-logo-menu-trigger"
        aria-label="Operon"
        class="flex h-7 cursor-pointer items-center rounded-md px-1 hover:bg-accent"
      >
        <OperonLogo
          :collapsed="true"
          :logo-size="20"
          :show-text="false"
          :theme="theme"
          text="Operon"
        />
      </div>
    </DropdownMenuTrigger>

    <DropdownMenuContent align="start" class="min-w-52">
      <DropdownMenuLabel
        v-if="version"
        class="text-xs font-normal text-muted-foreground"
      >
        {{ $t('common.version') }} {{ version }}
      </DropdownMenuLabel>
      <DropdownMenuSeparator v-if="version" />

      <DropdownMenuGroup>
        <DropdownMenuItem @select="router.push('/')">
          <Home />
          <span>{{ $t('page.app.menu_home') }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem @select="handleOpenPreferences">
          <Settings />
          <span>{{ $t('preferences.settingsTitle') }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem v-if="isDesktop" @select="checkAndNotifyUpdate">
          <RefreshCw />
          <span>{{ $t('page.app.menu_check_updates') }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="preferences.widget.lockScreen"
          @select="handleOpenLockScreen"
        >
          <LockKeyhole />
          <span>{{ $t('ui.widgets.lockScreen.title') }}</span>
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <template v-if="isDesktop">
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <span>{{ $t('page.app.menu_window') }}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent class="min-w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem @select="minimizeWindow">
                  {{ $t('common.windowMinimize') }}
                </DropdownMenuItem>
                <DropdownMenuItem @select="toggleMaximizeWindow">
                  {{ $t('common.windowMaximize') }}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem @select="closeWindow">
                  {{ $t('common.windowClose') }}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
