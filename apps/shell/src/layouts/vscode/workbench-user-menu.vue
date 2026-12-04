<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { preferences } from '@operon/preferences';
import { useUserStore } from '@operon/stores';

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@operon-core/shadcn-ui';

import { LockKeyhole, LogOut, Settings, Sparkles, User } from '@lucide/vue';

import { $t } from '#/locales';

defineOptions({ name: 'WorkbenchUserMenu' });

const emit = defineEmits<{
  logout: [];
}>();

const router = useRouter();
const userStore = useUserStore();

const avatar = computed(
  () => userStore.userInfo?.avatar ?? preferences.app.defaultAvatar,
);
const displayName = computed(
  () => userStore.userInfo?.realName || 'Local Operator',
);
const username = computed(() => userStore.userInfo?.username || 'operator');
const initials = computed(() => displayName.value.slice(0, 2).toUpperCase());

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
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        data-testid="workbench-user-menu-trigger"
        :title="displayName"
        :aria-label="displayName"
      >
        <Avatar class="size-5">
          <AvatarImage v-if="avatar" :src="avatar" :alt="displayName" />
          <AvatarFallback class="text-[10px]">
            {{ initials }}
          </AvatarFallback>
        </Avatar>
      </Button>
    </DropdownMenuTrigger>

    <DropdownMenuContent align="end" class="min-w-52">
      <DropdownMenuLabel class="flex flex-col">
        <span class="truncate text-sm font-medium text-foreground">
          {{ displayName }}
        </span>
        <span class="truncate text-xs font-normal text-muted-foreground">
          {{ username }}
        </span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem @select="router.push({ name: 'Profile' })">
          <User />
          <span>{{ $t('page.auth.profile') }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem @select="router.push({ name: 'Welcome' })">
          <Sparkles />
          <span>{{ $t('page.welcome.title') }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem @select="handleOpenPreferences">
          <Settings />
          <span>{{ $t('preferences.settingsTitle') }}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="preferences.widget.lockScreen"
          @select="handleOpenLockScreen"
        >
          <LockKeyhole />
          <span>{{ $t('ui.widgets.lockScreen.title') }}</span>
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem @select="emit('logout')">
          <LogOut />
          <span>{{ $t('common.logout') }}</span>
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
