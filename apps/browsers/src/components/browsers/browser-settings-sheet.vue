<script lang="ts" setup>
import type { BrowsersSettings } from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import { useAsyncAction, useMediaQuery } from '@operon/common-ui';
import { createKernelDaemonClient, useKernel } from '@operon/kernel';

import {
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Spinner,
  Switch,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { RotateCcw } from '@lucide/vue';

import { $t } from '../../locales';

defineOptions({ name: 'BrowserSettingsSheet' });

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const isSmallScreen = useMediaQuery('(max-width: 639px)');
const { execute: executeLoad, isLoading: loading } = useAsyncAction();
const { execute: executeSave, isLoading: saving } = useAsyncAction();

const loadedSettings = ref<BrowsersSettings | null>(null);
const loadError = ref(false);

const defaultType = ref('chromium');
const headless = ref(false);
const executablePath = ref('');
const defaultUserAgent = ref('');

const gridEnabled = ref(true);
const columns = ref('3');
const rows = ref('2');
const screenWidth = ref('1920');
const screenHeight = ref('1080');
const offsetX = ref('0');
const offsetY = ref('0');
const margin = ref('8');
const monitorIndex = ref('0');
const autoRecycleSlots = ref(true);
const enforceCdpBounds = ref(true);
const scaleFactor = ref('1');

const api = computed(
  () => createKernelDaemonClient(kernel.api).browsers.settings,
);

function parsePositiveInt(raw: string, fallback: number, min = 0): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return parsed;
}

function parseSignedInt(raw: string, fallback: number): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseScale(raw: string, fallback = 1): number {
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function hydrateForm(data: BrowsersSettings) {
  loadedSettings.value = data;
  defaultType.value = data.browser.default_type || 'chromium';
  headless.value = Boolean(data.browser.headless);
  executablePath.value = data.browser.executable_path ?? '';
  defaultUserAgent.value = data.browser.default_user_agent ?? '';

  gridEnabled.value = Boolean(data.grid.enabled);
  columns.value = String(data.grid.matrix.columns);
  rows.value = String(data.grid.matrix.rows);
  screenWidth.value = String(data.grid.display.screen_width);
  screenHeight.value = String(data.grid.display.screen_height);
  offsetX.value = String(data.grid.display.offset_x);
  offsetY.value = String(data.grid.display.offset_y);
  margin.value = String(data.grid.display.margin);
  monitorIndex.value = String(data.grid.display.monitor_index);
  autoRecycleSlots.value = Boolean(data.grid.behavior.auto_recycle_slots);
  enforceCdpBounds.value = Boolean(data.grid.behavior.enforce_cdp_bounds);
  scaleFactor.value = String(data.grid.behavior.scale_factor);
}

async function loadSettings() {
  loadError.value = false;
  const result = await executeLoad(() => api.value.get(), {
    showErrorToast: false,
    tracking: { action: 'loadBrowserSettings', view: 'BrowserSettingsSheet' },
  });
  if (result.ok && result.data) {
    hydrateForm(result.data);
  } else {
    loadError.value = true;
  }
}

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      void loadSettings();
    }
  },
  { immediate: true },
);

async function handleSave() {
  const payload: BrowsersSettings = {
    browser: {
      default_profile_id:
        loadedSettings.value?.browser.default_profile_id ?? null,
      default_profiles: loadedSettings.value?.browser.default_profiles ?? {},
      default_type: defaultType.value.trim() || 'chromium',
      default_user_agent: defaultUserAgent.value.trim() || null,
      executable_path: executablePath.value.trim() || null,
      headless: headless.value,
    },
    grid: {
      behavior: {
        auto_recycle_slots: autoRecycleSlots.value,
        enforce_cdp_bounds: enforceCdpBounds.value,
        scale_factor: parseScale(scaleFactor.value, 1),
      },
      display: {
        margin: parsePositiveInt(margin.value, 8, 0),
        monitor_index: parsePositiveInt(monitorIndex.value, 0, 0),
        offset_x: parseSignedInt(offsetX.value, 0),
        offset_y: parseSignedInt(offsetY.value, 0),
        screen_height: parsePositiveInt(screenHeight.value, 1080, 240),
        screen_width: parsePositiveInt(screenWidth.value, 1920, 320),
      },
      enabled: gridEnabled.value,
      matrix: {
        columns: parsePositiveInt(columns.value, 3, 1),
        rows: parsePositiveInt(rows.value, 2, 1),
      },
    },
  };

  const result = await executeSave(() => api.value.update(payload), {
    errorFallback: $t('browsers.browser_action_failed'),
    tracking: { action: 'saveBrowserSettings', view: 'BrowserSettingsSheet' },
  });
  if (result.ok) {
    if (result.data) {
      loadedSettings.value = result.data;
    }
    emit('saved');
    open.value = false;
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      :open="open"
      modal
      :side="isSmallScreen ? 'bottom' : 'right'"
      data-testid="browser-settings-sheet"
      :class="
        cn(
          'flex w-full flex-col gap-0 overflow-hidden p-0',
          isSmallScreen
            ? 'max-h-[90dvh] rounded-t-xl'
            : 'h-dvh max-h-dvh sm:max-w-[520px]',
        )
      "
    >
      <div
        v-if="isSmallScreen"
        aria-hidden="true"
        class="bg-muted-foreground/30 mx-auto mt-2.5 mb-0.5 h-1 w-9 shrink-0 rounded-full"
      ></div>

      <SheetHeader class="border-border shrink-0 border-b px-5 py-3.5 pr-11">
        <SheetTitle class="truncate text-sm tracking-tight">
          {{ $t('browsers.settings_title') }}
        </SheetTitle>
        <SheetDescription class="text-xs text-muted-foreground">
          {{ $t('browsers.settings_desc') }}
        </SheetDescription>
      </SheetHeader>

      <div
        v-if="loading"
        class="flex flex-1 flex-col gap-3 p-5"
        data-testid="browser-settings-loading"
      >
        <Skeleton class="h-8 w-full" />
        <Skeleton class="h-10 w-full" />
        <Skeleton class="h-10 w-full" />
        <Skeleton class="h-24 w-full" />
      </div>

      <div
        v-else-if="loadError"
        class="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <p class="text-sm text-muted-foreground">
          {{ $t('browsers.settings_load_error') }}
        </p>
        <Button type="button" variant="outline" size="sm" @click="loadSettings">
          <RotateCcw data-icon="inline-start" />
          <span>{{ $t('browsers.settings_retry') }}</span>
        </Button>
      </div>

      <form
        v-else
        id="browser-settings-form"
        class="flex min-h-0 flex-1 flex-col"
        @submit.prevent="handleSave"
      >
        <div class="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <section class="space-y-3">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_engine') }}
            </h3>

            <FieldGroup class="gap-3">
              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <div class="space-y-0.5 pr-3">
                  <div class="text-xs font-medium text-foreground">
                    {{ $t('browsers.settings_headless') }}
                  </div>
                  <div class="text-[11px] text-muted-foreground">
                    {{ $t('browsers.settings_headless_desc') }}
                  </div>
                </div>
                <Switch
                  v-model="headless"
                  data-testid="browser-settings-headless"
                />
              </div>

              <Field>
                <FieldLabel for="bs-default-type">
                  {{ $t('browsers.settings_default_type') }}
                </FieldLabel>
                <Input
                  id="bs-default-type"
                  v-model="defaultType"
                  placeholder="chromium"
                />
              </Field>

              <Field>
                <FieldLabel for="bs-executable-path">
                  {{ $t('browsers.settings_executable_path') }}
                </FieldLabel>
                <Input
                  id="bs-executable-path"
                  v-model="executablePath"
                  :placeholder="$t('browsers.settings_executable_path_ph')"
                />
              </Field>

              <Field>
                <FieldLabel for="bs-default-ua">
                  {{ $t('browsers.settings_default_ua') }}
                </FieldLabel>
                <Input
                  id="bs-default-ua"
                  v-model="defaultUserAgent"
                  :placeholder="$t('browsers.settings_default_ua_ph')"
                />
              </Field>
            </FieldGroup>
          </section>

          <section class="space-y-3 border-t border-border pt-4">
            <h3
              class="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              {{ $t('browsers.settings_section_grid') }}
            </h3>

            <FieldGroup class="gap-3">
              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <div class="space-y-0.5 pr-3">
                  <div class="text-xs font-medium text-foreground">
                    {{ $t('browsers.settings_grid_enabled') }}
                  </div>
                  <div class="text-[11px] text-muted-foreground">
                    {{ $t('browsers.settings_grid_enabled_desc') }}
                  </div>
                </div>
                <Switch
                  v-model="gridEnabled"
                  data-testid="browser-settings-grid-enabled"
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-grid-cols">
                    {{ $t('browsers.settings_grid_cols') }}
                  </FieldLabel>
                  <Input
                    id="bs-grid-cols"
                    v-model="columns"
                    type="number"
                    min="1"
                    data-testid="browser-settings-columns"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-grid-rows">
                    {{ $t('browsers.settings_grid_rows') }}
                  </FieldLabel>
                  <Input
                    id="bs-grid-rows"
                    v-model="rows"
                    type="number"
                    min="1"
                    data-testid="browser-settings-rows"
                  />
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-screen-width">
                    {{ $t('browsers.settings_screen_width') }}
                  </FieldLabel>
                  <Input
                    id="bs-screen-width"
                    v-model="screenWidth"
                    type="number"
                    min="320"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-screen-height">
                    {{ $t('browsers.settings_screen_height') }}
                  </FieldLabel>
                  <Input
                    id="bs-screen-height"
                    v-model="screenHeight"
                    type="number"
                    min="240"
                  />
                </Field>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel for="bs-offset-x">
                    {{ $t('browsers.settings_offset_x') }}
                  </FieldLabel>
                  <Input id="bs-offset-x" v-model="offsetX" type="number" />
                </Field>
                <Field>
                  <FieldLabel for="bs-offset-y">
                    {{ $t('browsers.settings_offset_y') }}
                  </FieldLabel>
                  <Input id="bs-offset-y" v-model="offsetY" type="number" />
                </Field>
              </div>

              <div class="grid grid-cols-3 gap-3">
                <Field>
                  <FieldLabel for="bs-margin">
                    {{ $t('browsers.settings_margin') }}
                  </FieldLabel>
                  <Input
                    id="bs-margin"
                    v-model="margin"
                    type="number"
                    min="0"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-monitor-index">
                    {{ $t('browsers.settings_monitor_index') }}
                  </FieldLabel>
                  <Input
                    id="bs-monitor-index"
                    v-model="monitorIndex"
                    type="number"
                    min="0"
                  />
                </Field>
                <Field>
                  <FieldLabel for="bs-scale-factor">
                    {{ $t('browsers.settings_scale_factor') }}
                  </FieldLabel>
                  <Input
                    id="bs-scale-factor"
                    v-model="scaleFactor"
                    type="number"
                    step="0.1"
                    min="0.5"
                  />
                </Field>
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_auto_recycle') }}
                </span>
                <Switch v-model="autoRecycleSlots" />
              </div>

              <div
                class="flex items-center justify-between rounded-md border border-border px-3 py-2"
              >
                <span class="text-xs font-medium text-foreground">
                  {{ $t('browsers.settings_enforce_bounds') }}
                </span>
                <Switch v-model="enforceCdpBounds" />
              </div>
            </FieldGroup>
          </section>
        </div>

        <SheetFooter
          class="border-border shrink-0 flex-row justify-end gap-2 border-t px-5 py-3"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="saving"
            @click="open = false"
          >
            {{ $t('common.cancel') }}
          </Button>
          <Button
            type="submit"
            size="sm"
            :disabled="saving"
            data-testid="browser-settings-save"
          >
            <Spinner v-if="saving" data-icon="inline-start" />
            <span>{{ $t('browsers.settings_save') }}</span>
          </Button>
        </SheetFooter>
      </form>
    </SheetContent>
  </Sheet>
</template>
