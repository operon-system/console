<script setup lang="ts">
import type { LanguageOption } from '@operon/constants';

import type { ShortcutRow } from './settings-registry';

import type { Workspace } from '#/api/core/workspace';

import { computed } from 'vue';

import { WORKSPACE_STATUS } from '@operon/constants';
import {
  BUILT_IN_THEME_PRESETS,
  preferences,
  updatePreferences,
  usePreferences,
} from '@operon/preferences';

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Checkbox,
  Input,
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
} from '@operon-core/shadcn-ui';
import { useOptionalWorkbenchService } from '@operon-core/vscode-layout';

import {
  Building2,
  Check,
  LockKeyhole,
  LogOut,
  PlusCircle,
  User,
} from '@lucide/vue';

import { $t } from '#/locales';

import {
  applyBuiltinThemeSetting,
  applyFontSizeSetting,
  applyLocaleSetting,
  applyRadiusSetting,
  applyThemeModeSetting,
  getThemeModeOptions,
  getWorkspacePlanLabel,
  SETTINGS_FONT_SIZE_OPTIONS,
  SETTINGS_RADIUS_OPTIONS,
} from './settings-registry';

defineOptions({ name: 'SettingsEntryControl' });

defineProps<{
  activeWorkspace: null | undefined | Workspace;
  avatar: string;
  displayName: string;
  entryId: string;
  initials: string;
  languageOptions: LanguageOption[];
  savingName: boolean;
  shortcutRows: ShortcutRow[];
  username: string;
  workspaces: Workspace[];
}>();

const emit = defineEmits<{
  logout: [];
  navigate: [path: string];
  openCreateWorkspace: [];
  openLockScreen: [];
  saveOperatorName: [];
  selectWorkspace: [workspace: Workspace];
}>();

const operatorName = defineModel<string>('operatorName', { default: '' });

const workbench = useOptionalWorkbenchService();
const { isDark } = usePreferences();
const themeModeOptions = computed(() => getThemeModeOptions());
</script>

<template>
  <template v-if="entryId === 'workspace.selected'">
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
          @click="emit('selectWorkspace', workspace)"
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
          @click="emit('openCreateWorkspace')"
        >
          <PlusCircle data-icon="inline-start" />
          <span>{{ $t('page.workspace.create_workspace') }}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          @click="emit('navigate', '/workspaces')"
        >
          <Building2 data-icon="inline-start" />
          <span>{{ $t('page.workspace.manage_workspaces') }}</span>
        </Button>
      </div>
    </div>
  </template>

  <template v-else-if="entryId === 'account.operatorName'">
    <div class="flex max-w-md items-center gap-2">
      <Input
        v-model="operatorName"
        data-testid="vscode-settings-operator-input"
        :placeholder="$t('page.app.settings_display_name')"
        :aria-label="$t('page.app.settings_display_name')"
        class="h-8 flex-1 text-[13px]"
        @keydown.enter="emit('saveOperatorName')"
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        data-testid="vscode-settings-operator-save"
        :disabled="
          savingName ||
          !operatorName.trim() ||
          operatorName.trim() === displayName
        "
        @click="emit('saveOperatorName')"
      >
        <Check data-icon="inline-start" />
        <span>{{ $t('page.workerNodes.actions.saveChanges') }}</span>
      </Button>
    </div>
  </template>

  <template v-else-if="entryId === 'account.session'">
    <div class="flex max-w-lg flex-wrap items-center justify-between gap-3">
      <div class="flex min-w-0 items-center gap-2.5">
        <Avatar class="size-8 shrink-0">
          <AvatarImage v-if="avatar" :src="avatar" :alt="displayName" />
          <AvatarFallback class="text-xs">
            {{ initials }}
          </AvatarFallback>
        </Avatar>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="truncate text-[13px] font-medium text-foreground">
              {{ displayName }}
            </span>
            <Badge variant="outline"> Local </Badge>
          </div>
          <p class="truncate text-xs text-muted-foreground">@{{ username }}</p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="xs"
          @click="emit('navigate', '/profile')"
        >
          <User data-icon="inline-start" />
          <span>{{ $t('page.auth.profile') }}</span>
        </Button>
        <Button
          v-if="preferences.widget.lockScreen"
          type="button"
          variant="outline"
          size="xs"
          @click="emit('openLockScreen')"
        >
          <LockKeyhole data-icon="inline-start" />
          <span>{{ $t('ui.widgets.lockScreen.title') }}</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          @click="emit('logout')"
        >
          <LogOut data-icon="inline-start" />
          <span>{{ $t('common.logout') }}</span>
        </Button>
      </div>
    </div>
  </template>

  <template v-else-if="entryId === 'appearance.themeMode'">
    <Select
      :model-value="preferences.theme.mode"
      @update:model-value="applyThemeModeSetting"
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

  <template v-else-if="entryId === 'appearance.builtinTheme'">
    <Select
      :model-value="preferences.theme.builtinType"
      @update:model-value="(val) => applyBuiltinThemeSetting(val, isDark)"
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

  <template v-else-if="entryId === 'appearance.fontSize'">
    <ToggleGroup
      :model-value="String(preferences.theme.fontSize)"
      type="single"
      size="sm"
      variant="outline"
      @update:model-value="applyFontSizeSetting"
    >
      <ToggleGroupItem
        v-for="size in SETTINGS_FONT_SIZE_OPTIONS"
        :key="size"
        :value="size"
        class="px-3 text-xs"
      >
        {{ size }}px
      </ToggleGroupItem>
    </ToggleGroup>
  </template>

  <template v-else-if="entryId === 'appearance.radius'">
    <ToggleGroup
      :model-value="preferences.theme.radius"
      type="single"
      size="sm"
      variant="outline"
      @update:model-value="applyRadiusSetting"
    >
      <ToggleGroupItem
        v-for="r in SETTINGS_RADIUS_OPTIONS"
        :key="r"
        :value="r"
        class="px-3 text-xs"
      >
        {{ r }}
      </ToggleGroupItem>
    </ToggleGroup>
  </template>

  <template v-else-if="entryId === 'workbench.language'">
    <Select
      :model-value="preferences.app.locale"
      @update:model-value="applyLocaleSetting"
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

  <template v-else-if="entryId === 'workbench.sidebarRail'">
    <div class="flex items-center gap-2">
      <Checkbox
        id="setting-workbench-sidebar-rail"
        :model-value="Boolean(workbench?.contextKeys.value.sidebarCollapsed)"
        @update:model-value="
          (checked) => {
            workbench?.setSidebarMode(checked === true ? 'rail' : 'expanded');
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

  <template v-else-if="entryId === 'workbench.statusBar'">
    <div class="flex items-center gap-2">
      <Checkbox
        id="setting-workbench-statusbar"
        :model-value="Boolean(workbench?.contextKeys.value.statusBarVisible)"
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

  <template v-else-if="entryId === 'workbench.animations'">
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

  <template v-else-if="entryId === 'shortcuts.reference'">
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
</template>
