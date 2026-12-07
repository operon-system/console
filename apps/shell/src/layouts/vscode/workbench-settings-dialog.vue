<script setup lang="ts">
import type { LanguageOption } from '@operon/constants';
import type { SupportedLanguagesType } from '@operon/locales';
import type { BuiltinThemePreset } from '@operon/preferences';
import type { BuiltinThemeType, ThemeModeType } from '@operon/types';

import type { Workspace } from '#/api/core/workspace';

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { onSupportLanguagesChange, WORKSPACE_STATUS } from '@operon/constants';
import { loadLocaleMessages } from '@operon/locales';
import {
  BUILT_IN_THEME_PRESETS,
  preferences,
  resetPreferences,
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
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  Kbd,
  KbdGroup,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@operon-core/shadcn-ui';
import { useOptionalWorkbenchService } from '@operon-core/vscode-layout';

import {
  Building2,
  Check,
  LockKeyhole,
  LogOut,
  PlusCircle,
  RotateCcw,
  Search,
  Settings,
  User,
  X,
} from '@lucide/vue';

import { updateUserProfile } from '#/api/core/user';
import WorkspaceCreateSheet from '#/components/common/workspace-create-sheet.vue';
import { $t } from '#/locales';
import { useWorkspaceStore } from '#/store/workspace';

import VscodeSettingItem from './vscode-setting-item.vue';

type ScopeTab = 'user' | 'workspace';
type CategoryId =
  | 'account'
  | 'appearance'
  | 'common'
  | 'shortcuts'
  | 'workbench'
  | 'workspace';

interface SettingEntryMeta {
  categoryId: Exclude<CategoryId, 'common'>;
  categoryLabel: string;
  description: string;
  id: string;
  isCommon?: boolean;
  modified: boolean;
  reset?: () => Promise<void> | void;
  scope: ScopeTab;
  title: string;
}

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
const workbench = useOptionalWorkbenchService();
const { diffPreference, isDark } = usePreferences();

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

const radiusOptions = ['0', '0.25', '0.5', '0.75', '1'] as const;
const fontSizeOptions = ['15', '16', '18', '20'] as const;
const themeModeOptions = computed<{ label: string; value: ThemeModeType }[]>(
  () => [
    { label: $t('preferences.theme.light'), value: 'light' },
    { label: $t('preferences.theme.dark'), value: 'dark' },
    { label: $t('preferences.followSystem'), value: 'auto' },
  ],
);

const shortcutRows = computed(() => [
  { keys: `${modKey.value}+B`, label: $t('page.app.menu_primary_sidebar') },
  {
    keys: `${modKey.value}+Alt+B`,
    label: $t('page.app.menu_secondary_sidebar'),
  },
  { keys: `${modKey.value}+K`, label: $t('ui.widgets.search.title') },
  { keys: `${modKey.value}+,`, label: $t('preferences.settingsTitle') },
  { keys: 'Esc × 2', label: $t('page.app.menu_zen_mode') },
]);

watch(open, (isOpen) => {
  if (!isOpen) {
    return;
  }
  operatorNameInput.value = displayName.value;
  void workspaceStore.fetchWorkspaces();
});

watch(activeScope, (scope) => {
  activeCategory.value = scope === 'workspace' ? 'workspace' : 'common';
});

const allEntries = computed<SettingEntryMeta[]>(() => {
  const diff = diffPreference.value;
  const ctx = workbench?.contextKeys.value;

  return [
    {
      categoryId: 'workspace',
      categoryLabel: $t('page.app.settings_cat_workspace'),
      description: $t('page.app.settings_desc_workspace'),
      id: 'workspace.selected',
      isCommon: true,
      modified: Boolean(
        activeWorkspace.value && activeWorkspace.value.id !== 'local-default',
      ),
      scope: 'workspace',
      title: $t('page.app.settings_workspace_section'),
    },
    {
      categoryId: 'account',
      categoryLabel: $t('page.app.settings_cat_account'),
      description: $t('page.app.settings_desc_operator'),
      id: 'account.operatorName',
      isCommon: true,
      modified: displayName.value !== 'Local Operator',
      scope: 'user',
      title: $t('page.app.settings_display_name'),
    },
    {
      categoryId: 'account',
      categoryLabel: $t('page.app.settings_cat_account'),
      description: $t('page.app.settings_desc_session'),
      id: 'account.session',
      modified: isCloudAuthenticated.value,
      scope: 'user',
      title: $t('page.app.settings_account_section'),
    },
    {
      categoryId: 'appearance',
      categoryLabel: $t('page.app.settings_cat_appearance'),
      description: $t('page.app.settings_desc_theme'),
      id: 'appearance.themeMode',
      isCommon: true,
      modified: Boolean(diff?.theme?.mode),
      reset: () => updatePreferences({ theme: { mode: 'dark' } }),
      scope: 'user',
      title: $t('preferences.theme.title'),
    },
    {
      categoryId: 'appearance',
      categoryLabel: $t('page.app.settings_cat_appearance'),
      description: $t('page.app.settings_desc_accent'),
      id: 'appearance.builtinTheme',
      modified: Boolean(diff?.theme?.builtinType),
      reset: () => updatePreferences({ theme: { builtinType: 'default' } }),
      scope: 'user',
      title: $t('preferences.theme.builtin.title'),
    },
    {
      categoryId: 'appearance',
      categoryLabel: $t('page.app.settings_cat_appearance'),
      description: $t('page.app.settings_desc_font_size'),
      id: 'appearance.fontSize',
      modified: Boolean(diff?.theme?.fontSize),
      reset: () => updatePreferences({ theme: { fontSize: 16 } }),
      scope: 'user',
      title: $t('preferences.theme.fontSize'),
    },
    {
      categoryId: 'appearance',
      categoryLabel: $t('page.app.settings_cat_appearance'),
      description: $t('page.app.settings_desc_radius'),
      id: 'appearance.radius',
      modified: Boolean(diff?.theme?.radius),
      reset: () => updatePreferences({ theme: { radius: '0.5' } }),
      scope: 'user',
      title: $t('preferences.theme.radius'),
    },
    {
      categoryId: 'workbench',
      categoryLabel: $t('page.app.settings_cat_workbench'),
      description: $t('page.app.settings_desc_language'),
      id: 'workbench.language',
      isCommon: true,
      modified: Boolean(diff?.app?.locale),
      scope: 'user',
      title: $t('preferences.language'),
    },
    {
      categoryId: 'workbench',
      categoryLabel: $t('page.app.settings_cat_workbench'),
      description: $t('page.app.settings_desc_sidebar_rail'),
      id: 'workbench.sidebarRail',
      modified: Boolean(ctx?.sidebarCollapsed),
      reset: () => workbench?.setSidebarMode('expanded'),
      scope: 'workspace',
      title: $t('page.app.menu_collapse_sidebar'),
    },
    {
      categoryId: 'workbench',
      categoryLabel: $t('page.app.settings_cat_workbench'),
      description: $t('page.app.settings_desc_statusbar'),
      id: 'workbench.statusBar',
      modified: ctx ? !ctx.statusBarVisible : false,
      reset: () => {
        if (workbench && !workbench.contextKeys.value.statusBarVisible) {
          workbench.toggleStatusBar();
        }
      },
      scope: 'workspace',
      title: $t('page.app.menu_show_activity'),
    },
    {
      categoryId: 'workbench',
      categoryLabel: $t('page.app.settings_cat_workbench'),
      description: $t('page.app.settings_desc_animations'),
      id: 'workbench.animations',
      modified: Boolean(diff?.transition?.enable),
      reset: () => updatePreferences({ transition: { enable: true } }),
      scope: 'user',
      title: $t('preferences.animation.transition'),
    },
    {
      categoryId: 'shortcuts',
      categoryLabel: $t('page.app.settings_cat_shortcuts'),
      description: $t('page.app.settings_desc_shortcuts'),
      id: 'shortcuts.reference',
      modified: false,
      scope: 'user',
      title: $t('preferences.shortcutKeys.global'),
    },
  ];
});

const hasAnyModified = computed(() =>
  Boolean(diffPreference.value && Object.keys(diffPreference.value).length > 0),
);

const scopeEntries = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const isSearching = q.length > 0 || modifiedOnly.value;

  return allEntries.value.filter((entry) => {
    if (
      !isSearching &&
      activeScope.value !== entry.scope &&
      !(activeCategory.value === 'common' && entry.isCommon)
    ) {
      return false;
    }
    if (modifiedOnly.value && !entry.modified) {
      return false;
    }
    if (q) {
      const hay =
        `${entry.categoryLabel} ${entry.title} ${entry.description}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });
});

const tocCategories = computed(() => {
  const defs: { id: CategoryId; label: string; scope: 'all' | ScopeTab }[] = [
    { id: 'common', label: $t('page.app.settings_cat_common'), scope: 'user' },
    {
      id: 'account',
      label: $t('page.app.settings_cat_account'),
      scope: 'user',
    },
    {
      id: 'workspace',
      label: $t('page.app.settings_cat_workspace'),
      scope: 'workspace',
    },
    {
      id: 'appearance',
      label: $t('page.app.settings_cat_appearance'),
      scope: 'user',
    },
    {
      id: 'workbench',
      label: $t('page.app.settings_cat_workbench'),
      scope: 'all',
    },
    {
      id: 'shortcuts',
      label: $t('page.app.settings_cat_shortcuts'),
      scope: 'user',
    },
  ];

  const isFiltering = searchQuery.value.trim().length > 0 || modifiedOnly.value;

  return defs
    .filter(
      (cat) =>
        isFiltering || cat.scope === 'all' || cat.scope === activeScope.value,
    )
    .map((cat) => {
      const count = scopeEntries.value.filter((entry) =>
        cat.id === 'common' ? entry.isCommon : entry.categoryId === cat.id,
      ).length;
      return { ...cat, count };
    })
    .filter((cat) => !isFiltering || cat.count > 0);
});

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

function handleThemeModeChange(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  updatePreferences({ theme: { mode: val as ThemeModeType } });
}

function handleBuiltinThemeChange(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  const preset = BUILT_IN_THEME_PRESETS.find(
    (item: BuiltinThemePreset) => item.type === val,
  );
  const nextColor =
    (isDark.value && preset?.darkPrimaryColor) ||
    preset?.primaryColor ||
    preset?.color;
  updatePreferences({
    theme: {
      builtinType: val as BuiltinThemeType,
      ...(nextColor ? { colorPrimary: nextColor } : {}),
    },
  });
}

function handleFontSizeChange(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  const size = Number(val);
  if (Number.isFinite(size)) {
    updatePreferences({ theme: { fontSize: size } });
  }
}

function handleRadiusChange(val: unknown) {
  if (typeof val === 'string' && val) {
    updatePreferences({ theme: { radius: val } });
  }
}

async function handleLocaleChange(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  const locale = val as SupportedLanguagesType;
  updatePreferences({ app: { locale } });
  await loadLocaleMessages(locale);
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
              <template v-if="entry.id === 'workspace.selected'">
                <div class="flex flex-col gap-2">
                  <div class="flex flex-col gap-1">
                    <button
                      v-for="workspace in workspaces"
                      :key="workspace.id"
                      type="button"
                      :data-testid="`vscode-settings-workspace-${workspace.id}`"
                      :disabled="workspace.status !== WORKSPACE_STATUS.ACTIVE"
                      class="flex w-full max-w-md items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
                      :class="
                        workspace.id === activeWorkspace?.id
                          ? 'border-primary/60 bg-primary/5 text-foreground'
                          : 'border-border/60 bg-background/40 text-foreground hover:bg-accent'
                      "
                      @click="handleSelectWorkspace(workspace)"
                    >
                      <span class="flex min-w-0 items-center gap-2">
                        <span
                          class="size-2 shrink-0 rounded-full"
                          :class="
                            workspace.id === activeWorkspace?.id
                              ? 'bg-success'
                              : 'bg-muted-foreground/40'
                          "
                        ></span>
                        <span class="truncate font-medium">
                          {{ workspace.name }}
                        </span>
                        <span class="truncate text-xs text-muted-foreground">
                          {{ workspace.slug || 'local' }}
                        </span>
                      </span>
                      <span class="flex shrink-0 items-center gap-1.5">
                        <Badge variant="outline" class="capitalize">
                          {{ getWorkspacePlanLabel(workspace) }}
                        </Badge>
                        <Check
                          v-if="workspace.id === activeWorkspace?.id"
                          class="size-3.5 text-primary"
                        />
                      </span>
                    </button>
                  </div>

                  <div class="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      data-testid="vscode-settings-create-workspace"
                      @click="handleOpenCreateWorkspace"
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
              </template>

              <template v-else-if="entry.id === 'account.operatorName'">
                <div class="flex max-w-md items-center gap-2">
                  <Input
                    v-model="operatorNameInput"
                    data-testid="vscode-settings-operator-input"
                    :placeholder="$t('page.app.settings_display_name')"
                    :aria-label="$t('page.app.settings_display_name')"
                    class="h-8 flex-1 text-[13px]"
                    @keydown.enter="handleSaveOperatorName"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-testid="vscode-settings-operator-save"
                    :disabled="
                      savingName ||
                      !operatorNameInput.trim() ||
                      operatorNameInput.trim() === displayName
                    "
                    @click="handleSaveOperatorName"
                  >
                    <Check data-icon="inline-start" />
                    <span>{{
                      $t('page.workerNodes.actions.saveChanges')
                    }}</span>
                  </Button>
                </div>
              </template>

              <template v-else-if="entry.id === 'account.session'">
                <div
                  class="flex flex-wrap items-center justify-between gap-3 max-w-lg"
                >
                  <div class="flex min-w-0 items-center gap-2.5">
                    <Avatar class="size-8 shrink-0">
                      <AvatarImage
                        v-if="avatar"
                        :src="avatar"
                        :alt="displayName"
                      />
                      <AvatarFallback class="text-xs">
                        {{ initials }}
                      </AvatarFallback>
                    </Avatar>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span
                          class="truncate text-[13px] font-medium text-foreground"
                        >
                          {{ displayName }}
                        </span>
                        <Badge variant="outline">
                          {{ isCloudAuthenticated ? 'Cloud' : 'Local' }}
                        </Badge>
                      </div>
                      <p class="truncate text-xs text-muted-foreground">
                        @{{ username }}
                      </p>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-1.5">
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
                      size="xs"
                      @click="handleOpenLockScreen"
                    >
                      <LockKeyhole data-icon="inline-start" />
                      <span>{{ $t('ui.widgets.lockScreen.title') }}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      @click="handleLogout"
                    >
                      <LogOut data-icon="inline-start" />
                      <span>{{ $t('common.logout') }}</span>
                    </Button>
                  </div>
                </div>
              </template>

              <template v-else-if="entry.id === 'appearance.themeMode'">
                <Select
                  :model-value="preferences.theme.mode"
                  @update:model-value="handleThemeModeChange"
                >
                  <SelectTrigger class="h-8 w-56 text-[13px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem
                        v-for="item in themeModeOptions"
                        :key="item.value"
                        :value="item.value"
                      >
                        {{ item.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </template>

              <template v-else-if="entry.id === 'appearance.builtinTheme'">
                <Select
                  :model-value="preferences.theme.builtinType"
                  @update:model-value="handleBuiltinThemeChange"
                >
                  <SelectTrigger class="h-8 w-56 text-[13px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem
                        v-for="preset in BUILT_IN_THEME_PRESETS"
                        :key="preset.type"
                        :value="preset.type"
                      >
                        <span class="flex items-center gap-2 capitalize">
                          <span
                            class="size-3 shrink-0 rounded-full border border-border/60"
                            :style="{ backgroundColor: preset.color }"
                          ></span>
                          <span>{{ preset.type }}</span>
                        </span>
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </template>

              <template v-else-if="entry.id === 'appearance.fontSize'">
                <ToggleGroup
                  :model-value="String(preferences.theme.fontSize)"
                  type="single"
                  size="sm"
                  variant="outline"
                  @update:model-value="handleFontSizeChange"
                >
                  <ToggleGroupItem
                    v-for="size in fontSizeOptions"
                    :key="size"
                    :value="size"
                    class="px-3 text-xs"
                  >
                    {{ size }}px
                  </ToggleGroupItem>
                </ToggleGroup>
              </template>

              <template v-else-if="entry.id === 'appearance.radius'">
                <ToggleGroup
                  :model-value="preferences.theme.radius"
                  type="single"
                  size="sm"
                  variant="outline"
                  @update:model-value="handleRadiusChange"
                >
                  <ToggleGroupItem
                    v-for="r in radiusOptions"
                    :key="r"
                    :value="r"
                    class="px-3 text-xs"
                  >
                    {{ r }}
                  </ToggleGroupItem>
                </ToggleGroup>
              </template>

              <template v-else-if="entry.id === 'workbench.language'">
                <Select
                  :model-value="preferences.app.locale"
                  @update:model-value="handleLocaleChange"
                >
                  <SelectTrigger class="h-8 w-56 text-[13px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem
                        v-for="lang in languageOptions"
                        :key="lang.value"
                        :value="lang.value"
                      >
                        {{ lang.label }}
                      </SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </template>

              <template v-else-if="entry.id === 'workbench.sidebarRail'">
                <div class="flex items-center gap-2">
                  <Checkbox
                    id="setting-workbench-sidebar-rail"
                    :model-value="
                      Boolean(workbench?.contextKeys.value.sidebarCollapsed)
                    "
                    @update:model-value="
                      (checked) => {
                        workbench?.setSidebarMode(
                          checked === true ? 'rail' : 'expanded',
                        );
                      }
                    "
                  />
                  <Label
                    for="setting-workbench-sidebar-rail"
                    class="cursor-pointer text-[13px] font-normal"
                  >
                    {{ $t('page.app.menu_collapse_sidebar') }}
                  </Label>
                </div>
              </template>

              <template v-else-if="entry.id === 'workbench.statusBar'">
                <div class="flex items-center gap-2">
                  <Checkbox
                    id="setting-workbench-statusbar"
                    :model-value="
                      Boolean(workbench?.contextKeys.value.statusBarVisible)
                    "
                    @update:model-value="
                      (checked) => {
                        const next = checked === true;
                        if (
                          workbench &&
                          next !== workbench.contextKeys.value.statusBarVisible
                        ) {
                          workbench.toggleStatusBar();
                        }
                      }
                    "
                  />
                  <Label
                    for="setting-workbench-statusbar"
                    class="cursor-pointer text-[13px] font-normal"
                  >
                    {{ $t('page.app.menu_show_activity') }}
                  </Label>
                </div>
              </template>

              <template v-else-if="entry.id === 'workbench.animations'">
                <div class="flex items-center gap-2">
                  <Checkbox
                    id="setting-workbench-animations"
                    :model-value="preferences.transition.enable"
                    @update:model-value="
                      (checked) => {
                        updatePreferences({
                          transition: { enable: checked === true },
                        });
                      }
                    "
                  />
                  <Label
                    for="setting-workbench-animations"
                    class="cursor-pointer text-[13px] font-normal"
                  >
                    {{ $t('preferences.animation.transition') }}
                  </Label>
                </div>
              </template>

              <template v-else-if="entry.id === 'shortcuts.reference'">
                <div class="flex max-w-md flex-col divide-y divide-border/50">
                  <div
                    v-for="item in shortcutRows"
                    :key="item.keys"
                    class="flex items-center justify-between py-1.5 text-xs"
                  >
                    <span class="text-muted-foreground">{{ item.label }}</span>
                    <KbdGroup>
                      <Kbd>{{ item.keys }}</Kbd>
                    </KbdGroup>
                  </div>
                </div>
              </template>
            </VscodeSettingItem>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>

  <WorkspaceCreateSheet v-model:open="createWorkspaceOpen" />
</template>
