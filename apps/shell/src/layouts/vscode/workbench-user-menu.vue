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

import {
  ChevronsUpDown,
  LockKeyhole,
  LogOut,
  Settings,
  Sparkles,
  User,
} from '@lucide/vue';

import { $t } from '#/locales';

interface Props {
  collapsed?: boolean;
}

defineOptions({ name: 'WorkbenchUserMenu' });

withDefaults(defineProps<Props>(), {
  collapsed: false,
});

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
        :size="collapsed ? 'icon-sm' : 'sm'"
        data-testid="workbench-user-menu-trigger"
        :title="displayName"
        :aria-label="displayName"
        :class="
          collapsed
            ? 'mx-auto text-sidebar-foreground'
            : 'h-9 w-full justify-start gap-2 px-1.5 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
        "
      >
        <Avatar class="size-6 shrink-0">
          <AvatarImage v-if="avatar" :src="avatar" :alt="displayName" />
          <AvatarFallback class="text-[10px]">
            {{ initials }}
          </AvatarFallback>
        </Avatar>
        <template v-if="!collapsed">
          <span class="flex min-w-0 flex-1 flex-col text-left leading-tight">
            <span class="truncate text-xs font-medium text-foreground">
              {{ displayName }}
            </span>
            <span class="truncate text-[11px] text-muted-foreground">
              {{ username }}
            </span>
          </span>
          <ChevronsUpDown class="ml-auto text-muted-foreground" />
        </template>
      </Button>
    </DropdownMenuTrigger>

    <DropdownMenuContent
      side="right"
      align="end"
      :side-offset="8"
      class="min-w-52"
    >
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
