<script setup lang="ts">
import type { Workspace } from '#/api/core/workspace';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { WORKSPACE_STATUS } from '@operon/constants';
import {
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';
import { useAccessStore, useUserStore } from '@operon/stores';
import { isWindowsOs } from '@operon/utils';

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Separator,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';

import {
  Building2,
  Check,
  LockKeyhole,
  LogOut,
  PlusCircle,
  Settings,
  SlidersHorizontal,
  User,
} from '@lucide/vue';

import { updateUserProfile } from '#/api/core/user';
import WorkspaceCreateDialog from '#/components/common/workspace-create-dialog.vue';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

interface Props {
  collapsed?: boolean;
}

defineOptions({ name: 'WorkbenchSettingsDialog' });

withDefaults(defineProps<Props>(), {
  collapsed: false,
});

const emit = defineEmits<{
  logout: [];
}>();

const router = useRouter();
const accessStore = useAccessStore();
const userStore = useUserStore();
const workspaceStore = useWorkspaceStore();
const { isDark } = usePreferences();

const open = ref(false);
const createWorkspaceOpen = ref(false);
const operatorNameInput = ref('');
const savingName = ref(false);

const modKey = computed(() => (isWindowsOs() ? 'Ctrl' : '⌘'));
const isCloudAuthenticated = computed(() => Boolean(accessStore.accessToken));
const avatar = computed(
  () => userStore.userInfo?.avatar ?? preferences.app.defaultAvatar,
);
const displayName = computed(
  () => userStore.userInfo?.realName || 'Local Operator',
);
const username = computed(() => userStore.userInfo?.username || 'operator');
const initials = computed(() => displayName.value.slice(0, 2).toUpperCase());

const activeWorkspace = computed(() => workspaceStore.activeWorkspace);
const workspaces = computed(() => workspaceStore.workspaces);

watch(open, (isOpen) => {
  if (!isOpen) {
    return;
  }
  operatorNameInput.value = displayName.value;
  void workspaceStore.fetchWorkspaces();
});

function getWorkspacePlanLabel(workspace: Workspace): string {
  if (workspace.id.startsWith('local-')) {
    return 'local';
  }
  return String(workspace.metadata?.plan || 'free');
}

function handleSelectWorkspace(workspace: Workspace) {
  if (workspace.status !== WORKSPACE_STATUS.ACTIVE) {
    return;
  }
  workspaceStore.setWorkspace(workspace.id);
}

async function handleSaveOperatorName() {
  const nextName = operatorNameInput.value.trim();
  if (!nextName || nextName === displayName.value || savingName.value) {
    return;
  }
  savingName.value = true;
  try {
    await updateUserProfile({ full_name: nextName });
    if (userStore.userInfo) {
      userStore.setUserInfo({
        ...userStore.userInfo,
        realName: nextName,
      });
    }
  } finally {
    savingName.value = false;
  }
}

function handleNavigate(path: string) {
  open.value = false;
  void router.push(path);
}

function handleOpenPreferences() {
  open.value = false;
  window.dispatchEvent(new CustomEvent('open-preferences'));
}

function handleOpenLockScreen() {
  open.value = false;
  window.dispatchEvent(new CustomEvent('open-lock-screen-modal'));
}

function handleLogout() {
  open.value = false;
  emit('logout');
}

function toggleDarkTheme(checked: boolean) {
  updatePreferences({ theme: { mode: checked ? 'dark' : 'light' } });
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || target.isContentEditable;
}

function handleShortcutKeydown(event: KeyboardEvent) {
  if (isEditableTarget(event.target)) {
    return;
  }
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    (event.key === ',' || event.code === 'Comma')
  ) {
    event.preventDefault();
    open.value = !open.value;
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleShortcutKeydown);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleShortcutKeydown);
  }
});
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <Button
        type="button"
        variant="ghost"
        :size="collapsed ? 'icon-sm' : 'sm'"
        data-testid="workbench-settings-trigger"
        :aria-label="`${$t('preferences.settingsTitle')} (${modKey}+,)`"
        :class="
          collapsed
            ? 'mx-auto rounded-lg text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
            : 'h-9 w-full justify-start gap-2.5 rounded-lg px-2.5 text-sm font-normal text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
        "
        @click="open = true"
      >
        <Settings />
        <span v-if="!collapsed" class="truncate">
          {{ $t('preferences.settingsTitle') }}
        </span>
      </Button>
    </TooltipTrigger>
    <TooltipContent side="right" class="flex items-center gap-1.5">
      <span>{{ $t('preferences.settingsTitle') }}</span>
      <span class="text-muted-foreground">{{ modKey }}+,</span>
    </TooltipContent>
  </Tooltip>

  <Dialog v-model:open="open">
    <DialogContent
      data-testid="workbench-settings-dialog"
      class="flex max-h-[85vh] flex-col gap-0 p-0 sm:max-w-lg"
    >
      <DialogHeader class="border-b border-border/60 px-5 py-4">
        <DialogTitle>{{ $t('preferences.settingsTitle') }}</DialogTitle>
        <DialogDescription>
          {{ $t('preferences.settingsDescription') }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
        <section class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2">
            <h3
              class="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              {{ $t('page.app.settings_account_section') }}
            </h3>
            <Badge variant="outline">
              {{ isCloudAuthenticated ? 'Cloud' : 'Local' }}
            </Badge>
          </div>

          <div
            class="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 p-3"
          >
            <div class="flex min-w-0 items-center gap-3">
              <Avatar class="size-9 shrink-0">
                <AvatarImage v-if="avatar" :src="avatar" :alt="displayName" />
                <AvatarFallback class="text-xs">
                  {{ initials }}
                </AvatarFallback>
              </Avatar>
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-foreground">
                  {{ displayName }}
                </p>
                <p class="truncate text-xs text-muted-foreground">
                  @{{ username }}
                </p>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="xs"
                @click="handleNavigate('/profile')"
              >
                <User data-icon="inline-start" />
                <span>{{ $t('page.auth.profile') }}</span>
              </Button>
              <Button
                v-if="preferences.widget.lockScreen"
                type="button"
                variant="outline"
                size="icon-xs"
                :title="$t('ui.widgets.lockScreen.title')"
                :aria-label="$t('ui.widgets.lockScreen.title')"
                @click="handleOpenLockScreen"
              >
                <LockKeyhole />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                :title="$t('common.logout')"
                :aria-label="$t('common.logout')"
                @click="handleLogout"
              >
                <LogOut />
              </Button>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <Input
              v-model="operatorNameInput"
              :placeholder="$t('page.app.settings_display_name')"
              :aria-label="$t('page.app.settings_display_name')"
              class="h-8 flex-1 text-sm"
              @keydown.enter="handleSaveOperatorName"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              :disabled="
                savingName ||
                !operatorNameInput.trim() ||
                operatorNameInput.trim() === displayName
              "
              @click="handleSaveOperatorName"
            >
              <Check data-icon="inline-start" />
              <span>{{ $t('page.workerNodes.actions.saveChanges') }}</span>
            </Button>
          </div>
        </section>

        <Separator />

        <section class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2">
            <h3
              class="text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              {{ $t('page.app.settings_workspace_section') }}
            </h3>
            <div class="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                @click="createWorkspaceOpen = true"
              >
                <PlusCircle data-icon="inline-start" />
                <span>{{ $t('page.workspace.create_workspace') }}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                @click="handleNavigate('/workspaces')"
              >
                <Building2 data-icon="inline-start" />
                <span>{{ $t('page.workspace.manage_workspaces') }}</span>
              </Button>
            </div>
          </div>

          <div
            v-if="workspaces.length === 0"
            class="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground"
          >
            {{ $t('page.workspace.no_workspaces_found') }}
          </div>

          <div v-else class="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
            <button
              v-for="workspace in workspaces"
              :key="workspace.id"
              type="button"
              :disabled="workspace.status !== WORKSPACE_STATUS.ACTIVE"
              class="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-50"
              :class="
                workspace.id === activeWorkspace?.id
                  ? 'border-primary/50 bg-primary/5 text-foreground'
                  : 'border-border/60 bg-background/50 text-foreground hover:bg-accent'
              "
              @click="handleSelectWorkspace(workspace)"
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <span
                  class="size-2 shrink-0 rounded-full"
                  :class="
                    workspace.id === activeWorkspace?.id
                      ? 'bg-success'
                      : 'bg-muted-foreground/40'
                  "
                ></span>
                <span class="min-w-0">
                  <span class="block truncate text-sm font-medium">
                    {{ workspace.name }}
                  </span>
                  <span class="block truncate text-xs text-muted-foreground">
                    {{ workspace.slug || 'local' }}
                  </span>
                </span>
              </span>

              <span class="flex shrink-0 items-center gap-2">
                <Badge variant="outline" class="capitalize">
                  {{ getWorkspacePlanLabel(workspace) }}
                </Badge>
                <Check
                  v-if="workspace.id === activeWorkspace?.id"
                  class="size-4 text-primary"
                />
              </span>
            </button>
          </div>
        </section>

        <Separator />

        <section class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <Switch
              :model-value="isDark"
              :aria-label="$t('preferences.theme.dark')"
              @update:model-value="toggleDarkTheme(Boolean($event))"
            />
            <span class="text-sm text-foreground">
              {{ $t('preferences.theme.dark') }}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            @click="handleOpenPreferences"
          >
            <SlidersHorizontal data-icon="inline-start" />
            <span>{{ $t('page.app.settings_more_preferences') }}</span>
          </Button>
        </section>
      </div>
    </DialogContent>
  </Dialog>

  <WorkspaceCreateDialog v-model:open="createWorkspaceOpen" />
</template>
