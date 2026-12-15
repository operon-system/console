import type { SupportedLanguagesType } from '@operon/locales';
import type { BuiltinThemePreset } from '@operon/preferences';
import type { BuiltinThemeType, ThemeModeType } from '@operon/types';

import type { WorkbenchService } from '@operon-core/vscode-layout';

import type { Workspace } from '#/api/core/workspace';

import { loadLocaleMessages } from '@operon/locales';
import { BUILT_IN_THEME_PRESETS, updatePreferences } from '@operon/preferences';

import { $t } from '#/locales';

export type ScopeTab = 'user' | 'workspace';
export type CategoryId =
  | 'account'
  | 'appearance'
  | 'common'
  | 'shortcuts'
  | 'workbench'
  | 'workspace';

export interface SettingEntryMeta {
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

export interface ShortcutRow {
  keys: string;
  label: string;
}

export const SETTINGS_RADIUS_OPTIONS = [
  '0',
  '0.25',
  '0.5',
  '0.75',
  '1',
] as const;
export const SETTINGS_FONT_SIZE_OPTIONS = ['15', '16', '18', '20'] as const;

export function getShortcutRows(modKey: string): ShortcutRow[] {
  return [
    { keys: `${modKey}+B`, label: $t('page.app.menu_primary_sidebar') },
    {
      keys: `${modKey}+Alt+B`,
      label: $t('page.app.menu_secondary_sidebar'),
    },
    { keys: `${modKey}+K`, label: $t('ui.widgets.search.title') },
    { keys: `${modKey}+,`, label: $t('preferences.settingsTitle') },
    { keys: 'Esc × 2', label: $t('page.app.menu_zen_mode') },
  ];
}

export function getThemeModeOptions(): {
  label: string;
  value: ThemeModeType;
}[] {
  return [
    { label: $t('preferences.theme.light'), value: 'light' },
    { label: $t('preferences.theme.dark'), value: 'dark' },
    { label: $t('preferences.followSystem'), value: 'auto' },
  ];
}

export function getWorkspacePlanLabel(workspace: Workspace): string {
  if (workspace.id.startsWith('local-')) {
    return 'local';
  }
  return String(workspace.metadata?.plan || 'free');
}

export function applyThemeModeSetting(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  updatePreferences({ theme: { mode: val as ThemeModeType } });
}

export function applyBuiltinThemeSetting(val: unknown, isDark: boolean) {
  if (typeof val !== 'string' || !val) return;
  const preset = BUILT_IN_THEME_PRESETS.find(
    (item: BuiltinThemePreset) => item.type === val,
  );
  const nextColor =
    (isDark && preset?.darkPrimaryColor) ||
    preset?.primaryColor ||
    preset?.color;
  updatePreferences({
    theme: {
      builtinType: val as BuiltinThemeType,
      ...(nextColor ? { colorPrimary: nextColor } : {}),
    },
  });
}

export function applyFontSizeSetting(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  const size = Number(val);
  if (Number.isFinite(size)) {
    updatePreferences({ theme: { fontSize: size } });
  }
}

export function applyRadiusSetting(val: unknown) {
  if (typeof val === 'string' && val) {
    updatePreferences({ theme: { radius: val } });
  }
}

export async function applyLocaleSetting(val: unknown) {
  if (typeof val !== 'string' || !val) return;
  const locale = val as SupportedLanguagesType;
  updatePreferences({ app: { locale } });
  await loadLocaleMessages(locale);
}

export function buildSettingsEntries(options: {
  activeWorkspace: null | undefined | Workspace;
  diff: Record<string, any> | undefined;
  displayName: string;
  workbench: null | undefined | WorkbenchService;
}): SettingEntryMeta[] {
  const { activeWorkspace, diff, displayName, workbench } = options;
  const ctx = workbench?.contextKeys.value;

  return [
    {
      categoryId: 'workspace',
      categoryLabel: $t('page.app.settings_cat_workspace'),
      description: $t('page.app.settings_desc_workspace'),
      id: 'workspace.selected',
      isCommon: true,
      modified: Boolean(activeWorkspace && !activeWorkspace.is_default),
      scope: 'workspace',
      title: $t('page.app.settings_workspace_section'),
    },
    {
      categoryId: 'account',
      categoryLabel: $t('page.app.settings_cat_account'),
      description: $t('page.app.settings_desc_operator'),
      id: 'account.operatorName',
      isCommon: true,
      modified: displayName !== 'Local Operator',
      scope: 'user',
      title: $t('page.app.settings_display_name'),
    },
    {
      categoryId: 'account',
      categoryLabel: $t('page.app.settings_cat_account'),
      description: $t('page.app.settings_desc_session'),
      id: 'account.session',
      modified: false,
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
}

export function filterScopeEntries(options: {
  activeCategory: CategoryId;
  activeScope: ScopeTab;
  allEntries: readonly SettingEntryMeta[];
  modifiedOnly: boolean;
  searchQuery: string;
}): SettingEntryMeta[] {
  const q = options.searchQuery.trim().toLowerCase();
  const isSearching = q.length > 0 || options.modifiedOnly;

  return options.allEntries.filter((entry) => {
    if (
      !isSearching &&
      options.activeScope !== entry.scope &&
      !(options.activeCategory === 'common' && entry.isCommon)
    ) {
      return false;
    }
    if (options.modifiedOnly && !entry.modified) {
      return false;
    }
    if (q) {
      const hay =
        `${entry.categoryLabel} ${entry.title} ${entry.description}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });
}

export function buildSettingsTocCategories(options: {
  activeScope: ScopeTab;
  modifiedOnly: boolean;
  scopeEntries: readonly SettingEntryMeta[];
  searchQuery: string;
}) {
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

  const isFiltering =
    options.searchQuery.trim().length > 0 || options.modifiedOnly;

  return defs
    .filter(
      (cat) =>
        isFiltering || cat.scope === 'all' || cat.scope === options.activeScope,
    )
    .map((cat) => {
      const count = options.scopeEntries.filter((entry) =>
        cat.id === 'common' ? entry.isCommon : entry.categoryId === cat.id,
      ).length;
      return { ...cat, count };
    })
    .filter((cat) => !isFiltering || cat.count > 0);
}
