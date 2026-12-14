<script setup lang="ts">
import type { LanguageOption } from '@operon/constants';

import type { CategoryId, ScopeTab } from './settings-registry';

import type { Workspace } from '#/api/core/workspace';

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { onSupportLanguagesChange, WORKSPACE_STATUS } from '@operon/constants';
import { loadLocaleMessages } from '@operon/locales';
import {
  preferences,
  resetPreferences,
  usePreferences,
} from '@operon/preferences';
import { useUserStore } from '@operon/stores';
import { isWindowsOs } from '@operon/utils';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';
import { useOptionalWorkbenchService } from '@operon-core/vscode-layout';

import { RotateCcw, Search, Settings, X } from '@lucide/vue';

import { updateUserProfile } from '#/api/core/user';
import WorkspaceCreateSheet from '#/components/common/workspace-create-sheet.vue';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

import SettingsEntryControl from './settings-entry-control.vue';
import {
  buildSettingsEntries,
  buildSettingsTocCategories,
  filterScopeEntries,
  getShortcutRows,
} from './settings-registry';
import VscodeSettingItem from './vscode-setting-item.vue';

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
const userStore = useUserStore();
const workspaceStore = useWorkspaceStore();
const workbench = useOptionalWorkbenchService();
const { diffPreference } = usePreferences();

const open = ref(false);
const createWorkspaceOpen = ref(false);
const activeScope = ref<ScopeTab>('user');
const activeCategory = ref<CategoryId>('common');
const searchQuery = ref('');
const modifiedOnly = ref(false);
const operatorNameInput = ref('');
const savingName = ref(false);
const languageOptions = ref<LanguageOption[]>([]);

const unsubscribeLangs = onSupportLanguagesChange((langs) => {
  languageOptions.value = [...langs];
});
onUnmounted(unsubscribeLangs);

const modKey = computed(() => (isWindowsOs() ? 'Ctrl' : '⌘'));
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
const shortcutRows = computed(() => getShortcutRows(modKey.value));

watch(open, (isOpen) => {
  if (!isOpen) return;
  operatorNameInput.value = displayName.value;
  void workspaceStore.fetchWorkspaces();
});

watch(activeScope, (scope) => {
  activeCategory.value = scope === 'workspace' ? 'workspace' : 'common';
});

const allEntries = computed(() =>
  buildSettingsEntries({
    activeWorkspace: activeWorkspace.value,
    diff: diffPreference.value,
    displayName: displayName.value,
    workbench,
  }),
);

const hasAnyModified = computed(() =>
  Boolean(diffPreference.value && Object.keys(diffPreference.value).length > 0),
);

const scopeEntries = computed(() =>
  filterScopeEntries({
    activeCategory: activeCategory.value,
    activeScope: activeScope.value,
    allEntries: allEntries.value,
    modifiedOnly: modifiedOnly.value,
    searchQuery: searchQuery.value,
  }),
);

const tocCategories = computed(() =>
  buildSettingsTocCategories({
    activeScope: activeScope.value,
    modifiedOnly: modifiedOnly.value,
    scopeEntries: scopeEntries.value,
    searchQuery: searchQuery.value,
  }),
);

const visibleEntries = computed(() => {
  const q = searchQuery.value.trim();
  if (q || modifiedOnly.value) {
    return scopeEntries.value;
  }
  if (activeCategory.value === 'common') {
    return scopeEntries.value.filter((entry) => entry.isCommon);
  }
  return scopeEntries.value.filter(
    (entry) => entry.categoryId === activeCategory.value,
  );
});

function selectTocCategory(id: CategoryId) {
  activeCategory.value = id;
  if (searchQuery.value.trim()) {
    searchQuery.value = '';
  }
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

async function handleOpenCreateWorkspace() {
  open.value = false;
  await nextTick();
  createWorkspaceOpen.value = true;
}

function handleOpenLockScreen() {
  open.value = false;
  window.dispatchEvent(new CustomEvent('open-lock-screen-modal'));
}

function handleLogout() {
  open.value = false;
  emit('logout');
}

async function handleResetAll() {
  await resetPreferences();
  await loadLocaleMessages(preferences.app.locale);
}

function handleOpenEvent() {
  open.value = true;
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
    window.addEventListener('open-preferences', handleOpenEvent);
  }
});

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleShortcutKeydown);
    window.removeEventListener('open-preferences', handleOpenEvent);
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
        <Settings :data-icon="collapsed ? undefined : 'inline-start'" />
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
      class="flex h-[82vh] max-h-[780px] w-[min(940px,95vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
    >
      <DialogTitle class="sr-only">
        {{ $t('preferences.settingsTitle') }}
      </DialogTitle>
      <DialogDescription class="sr-only">
        {{ $t('page.app.settings_search_placeholder') }}
      </DialogDescription>

      <div class="shrink-0 border-b border-border/60 bg-muted/10 px-4 pt-3">
        <div class="pr-8">
          <InputGroup class="h-8 shadow-none">
            <InputGroupAddon align="inline-start">
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              v-model="searchQuery"
              data-testid="vscode-settings-search"
              :placeholder="$t('page.app.settings_search_placeholder')"
              :aria-label="$t('page.app.settings_search_placeholder')"
              class="text-[13px]"
            />
            <InputGroupAddon align="inline-end" class="gap-1">
              <InputGroupButton
                type="button"
                size="xs"
                data-testid="vscode-settings-modified-filter"
                :variant="modifiedOnly ? 'secondary' : 'ghost'"
                class="h-5 px-1.5 text-[11px]"
                :aria-pressed="modifiedOnly"
                @click="modifiedOnly = !modifiedOnly"
              >
                @{{ $t('page.app.settings_modified_filter').toLowerCase() }}
              </InputGroupButton>
              <InputGroupButton
                v-if="searchQuery"
                type="button"
                variant="ghost"
                size="icon-xs"
                class="size-5"
                :aria-label="$t('common.reset')"
                @click="searchQuery = ''"
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <div class="mt-2 flex items-center justify-between gap-2">
          <div role="tablist" class="flex items-center gap-1">
            <button
              v-for="scope in ['user', 'workspace'] as const"
              :key="scope"
              type="button"
              role="tab"
              :data-testid="`vscode-settings-scope-${scope}`"
              :aria-selected="activeScope === scope"
              class="-mb-px border-b-2 px-3 py-1.5 text-[13px] transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              :class="
                activeScope === scope
                  ? 'border-primary font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              "
              @click="activeScope = scope"
            >
              {{
                scope === 'user'
                  ? $t('page.app.settings_scope_user')
                  : $t('page.app.settings_scope_workspace')
              }}
            </button>
          </div>

          <Button
            v-if="hasAnyModified"
            type="button"
            variant="ghost"
            size="xs"
            data-testid="vscode-settings-reset-all"
            class="mb-1 text-xs text-muted-foreground hover:text-foreground"
            @click="handleResetAll"
          >
            <RotateCcw data-icon="inline-start" />
            <span>{{ $t('page.app.settings_reset_all') }}</span>
          </Button>
        </div>
      </div>

      <div class="flex min-h-0 flex-1 overflow-hidden">
        <nav
          aria-label="Settings categories"
          class="hidden w-48 shrink-0 overflow-y-auto border-r border-border/60 py-2 sm:block"
        >
          <button
            v-for="cat in tocCategories"
            :key="cat.id"
            type="button"
            :data-testid="`vscode-settings-toc-${cat.id}`"
            class="flex w-full items-center justify-between border-l-2 px-3 py-1.5 text-left text-[13px] transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
            :class="
              activeCategory === cat.id && !searchQuery && !modifiedOnly
                ? 'border-primary bg-accent/60 font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground'
            "
            @click="selectTocCategory(cat.id)"
          >
            <span class="truncate">{{ cat.label }}</span>
            <span
              v-if="searchQuery || modifiedOnly"
              class="text-[11px] text-muted-foreground tabular-nums"
            >
              {{ cat.count }}
            </span>
          </button>
        </nav>

        <div class="min-w-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6">
          <div
            v-if="visibleEntries.length === 0"
            class="py-12 text-center text-xs text-muted-foreground"
          >
            {{ $t('page.app.settings_no_results') }}
          </div>

          <div v-else class="flex flex-col divide-y divide-border/40">
            <VscodeSettingItem
              v-for="entry in visibleEntries"
              :key="entry.id"
              :category="entry.categoryLabel"
              :title="entry.title"
              :description="entry.description"
              :modified="entry.modified"
              :resettable="Boolean(entry.reset)"
              @reset="entry.reset?.()"
            >
              <SettingsEntryControl
                v-model:operator-name="operatorNameInput"
                :active-workspace="activeWorkspace"
                :avatar="avatar"
                :display-name="displayName"
                :entry-id="entry.id"
                :initials="initials"
                :language-options="languageOptions"
                :saving-name="savingName"
                :shortcut-rows="shortcutRows"
                :username="username"
                :workspaces="workspaces"
                @logout="handleLogout"
                @navigate="handleNavigate"
                @open-create-workspace="handleOpenCreateWorkspace"
                @open-lock-screen="handleOpenLockScreen"
                @save-operator-name="handleSaveOperatorName"
                @select-workspace="handleSelectWorkspace"
              />
            </VscodeSettingItem>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>

  <WorkspaceCreateSheet v-model:open="createWorkspaceOpen" />
</template>
