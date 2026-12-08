<script lang="ts" setup>
import type {
  BatchCreateBrowsersInput,
  BrowserPresetItem,
} from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Textarea,
} from '@operon-core/shadcn-ui';

import { ChevronDown, ChevronRight } from '@lucide/vue';

import { $t } from '../../locales';
import { useBrowserDriversStore } from '../../stores/browser-drivers';
import { useProxiesStore } from '../../stores/proxies';

defineOptions({ name: 'BatchCreateDialog' });

const props = defineProps<{
  presets: BrowserPresetItem[];
  /** Number of profiles created so far in the running batch. */
  progress?: number;
  /** Total profiles requested for the running batch. */
  total?: number;
}>();

const emit = defineEmits<{
  submit: [payload: Omit<BatchCreateBrowsersInput, 'workspaceId'>];
}>();

const open = defineModel<boolean>('open', { default: false });

const MAX_COUNT = 50;
const DEFAULT_COUNT = 5;

const driversStore = useBrowserDriversStore();
const proxiesStore = useProxiesStore();

const count = ref(DEFAULT_COUNT);
const namePrefix = ref('');
const groupName = ref('default');
const tagsRaw = ref('');
const osPlatform = ref('auto');
const presetId = ref('__none__');
const runtimeVersion = ref('__active__');
const proxyMode = ref<'direct' | 'list' | 'pool'>('direct');
const proxyId = ref('__none__');
const proxiesRaw = ref('');
const showAdvanced = ref(false);
const webrtcMode = ref('proxy_shielded');
const startupUrlsRaw = ref('');

const isRunning = computed(
  () => (props.progress ?? 0) > 0 && (props.progress ?? 0) < (props.total ?? 0),
);

/** Presets narrowed to the selected OS so the two fields cannot disagree. */
const availablePresets = computed(() => {
  if (osPlatform.value === 'auto') return props.presets;
  return props.presets.filter((p) => p.osPlatform === osPlatform.value);
});

const installedDrivers = computed(() =>
  driversStore.drivers.filter((r) => r.installed),
);

const countError = computed(() => {
  const value = Number(count.value);
  if (!Number.isFinite(value) || value < 1) {
    return $t('browsers.batch_count_min');
  }
  if (value > MAX_COUNT) {
    return $t('browsers.batch_count_max', { max: MAX_COUNT });
  }
  return '';
});

const canSubmit = computed(() => !countError.value && !isRunning.value);

watch(osPlatform, () => {
  // Drop a preset that no longer matches the chosen OS.
  if (
    presetId.value !== '__none__' &&
    !availablePresets.value.some((p) => p.id === presetId.value)
  ) {
    presetId.value = '__none__';
  }
});

watch(open, (isOpen) => {
  if (isOpen) {
    count.value = DEFAULT_COUNT;
    namePrefix.value = '';
    groupName.value = 'default';
    tagsRaw.value = '';
    osPlatform.value = 'auto';
    presetId.value = '__none__';
    runtimeVersion.value = '__active__';
    proxyMode.value = 'direct';
    proxyId.value = '__none__';
    proxiesRaw.value = '';
    showAdvanced.value = false;
    webrtcMode.value = 'proxy_shielded';
    startupUrlsRaw.value = '';
    if (proxiesStore.items.length === 0) {
      void proxiesStore.fetchProxies().catch(() => {});
    }
    if (driversStore.drivers.length === 0) {
      void driversStore.fetchDrivers().catch(() => {});
    }
  }
});

function parseCommaList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function handleSubmit() {
  if (!canSubmit.value) return;

  const cleanPrefix = namePrefix.value.trim();
  const cleanGroup = groupName.value.trim();
  const tags = parseCommaList(tagsRaw.value);
  const startupUrls = parseCommaList(startupUrlsRaw.value);
  const cleanRuntime =
    runtimeVersion.value !== '__active__' ? runtimeVersion.value : undefined;
  const selectedPoolId =
    proxyMode.value === 'pool' && proxyId.value !== '__none__'
      ? proxyId.value
      : undefined;
  const proxyList =
    proxyMode.value === 'list'
      ? proxiesRaw.value
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  emit('submit', {
    count: Number(count.value),
    groupName: cleanGroup || undefined,
    namePrefix: cleanPrefix || undefined,
    osPlatform: osPlatform.value,
    preset: presetId.value === '__none__' ? undefined : presetId.value,
    proxies: proxyList.length > 0 ? proxyList : undefined,
    proxyId: selectedPoolId,
    runtimeVersion: cleanRuntime,
    startupUrls: startupUrls.length > 0 ? startupUrls : undefined,
    tags: tags.length > 0 ? tags : undefined,
    webrtcMode: webrtcMode.value,
  });
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{{ $t('browsers.batch_dialog_title') }}</DialogTitle>
        <DialogDescription>
          {{ $t('browsers.batch_dialog_desc') }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-3.5">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field :data-invalid="Boolean(countError) || undefined">
            <FieldLabel for="batch-count">
              {{ $t('browsers.batch_count_label') }}
            </FieldLabel>
            <Input
              id="batch-count"
              v-model="count"
              type="number"
              min="1"
              :max="MAX_COUNT"
              inputmode="numeric"
              :aria-invalid="Boolean(countError) || undefined"
              :disabled="isRunning"
            />
            <FieldDescription v-if="countError" class="text-destructive">
              {{ countError }}
            </FieldDescription>
            <FieldDescription v-else>
              {{ $t('browsers.batch_count_hint', { max: MAX_COUNT }) }}
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel for="batch-prefix">
              {{ $t('browsers.batch_prefix_label') }}
            </FieldLabel>
            <Input
              id="batch-prefix"
              v-model="namePrefix"
              :placeholder="$t('browsers.batch_prefix_ph')"
              :disabled="isRunning"
            />
          </Field>

          <Field>
            <FieldLabel for="batch-group">
              {{ $t('browsers.batch_group_label') }}
            </FieldLabel>
            <Input
              id="batch-group"
              v-model="groupName"
              placeholder="default"
              :disabled="isRunning"
            />
          </Field>

          <Field>
            <FieldLabel for="batch-tags">
              {{ $t('browsers.batch_tags_label') }}
            </FieldLabel>
            <Input
              id="batch-tags"
              v-model="tagsRaw"
              :placeholder="$t('browsers.batch_tags_ph')"
              :disabled="isRunning"
            />
          </Field>

          <Field>
            <FieldLabel for="batch-os">
              {{ $t('browsers.batch_os_label') }}
            </FieldLabel>
            <Select v-model="osPlatform" :disabled="isRunning">
              <SelectTrigger id="batch-os" class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="auto">
                    {{ $t('browsers.batch_os_auto') }}
                  </SelectItem>
                  <SelectItem value="windows">Windows</SelectItem>
                  <SelectItem value="macos">macOS</SelectItem>
                  <SelectItem value="linux">Linux</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field v-if="availablePresets.length > 0">
            <FieldLabel for="batch-preset">
              {{ $t('browsers.batch_preset_label') }}
            </FieldLabel>
            <Select v-model="presetId" :disabled="isRunning">
              <SelectTrigger id="batch-preset" class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="__none__">
                    {{ $t('browsers.batch_preset_auto') }}
                  </SelectItem>
                  <SelectItem
                    v-for="preset in availablePresets"
                    :key="preset.id"
                    :value="preset.id"
                  >
                    {{ preset.label }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel for="batch-driver">
              {{ $t('browsers.batch_driver_label') }}
            </FieldLabel>
            <Select v-model="runtimeVersion" :disabled="isRunning">
              <SelectTrigger id="batch-driver" class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="__active__">
                    {{
                      $t('browsers.runtime_follow_active', {
                        version: driversStore.activeDriverVersion || 'LTS',
                      })
                    }}
                  </SelectItem>
                  <SelectItem
                    v-for="drv in installedDrivers"
                    :key="drv.version"
                    :value="drv.version"
                  >
                    v{{ drv.version }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel for="batch-proxy-mode">
              {{ $t('browsers.batch_proxy_mode_label') }}
            </FieldLabel>
            <Select v-model="proxyMode" :disabled="isRunning">
              <SelectTrigger id="batch-proxy-mode" class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="direct">
                    {{ $t('browsers.batch_proxy_direct') }}
                  </SelectItem>
                  <SelectItem
                    v-if="proxiesStore.items.length > 0"
                    value="pool"
                  >
                    {{ $t('browsers.batch_proxy_pool') }}
                  </SelectItem>
                  <SelectItem value="list">
                    {{ $t('browsers.batch_proxy_list') }}
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field v-if="proxyMode === 'pool' && proxiesStore.items.length > 0">
          <FieldLabel for="batch-proxy-pool">
            {{ $t('browsers.batch_proxy_pool_label') }}
          </FieldLabel>
          <Select v-model="proxyId" :disabled="isRunning">
            <SelectTrigger id="batch-proxy-pool" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="__none__">
                  {{ $t('browsers.batch_proxy_direct') }}
                </SelectItem>
                <SelectItem
                  v-for="px in proxiesStore.items"
                  :key="px.id"
                  :value="px.id"
                >
                  {{ px.name || px.host }} ({{ px.displayUri }})
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Field v-if="proxyMode === 'list'">
          <FieldLabel for="batch-proxy-list">
            {{ $t('browsers.batch_proxy_list_label') }}
          </FieldLabel>
          <Textarea
            id="batch-proxy-list"
            v-model="proxiesRaw"
            rows="3"
            class="font-mono text-xs"
            placeholder="socks5://user:pass@1.2.3.4:1080&#10;http://user:pass@5.6.7.8:8080"
            :disabled="isRunning"
          />
          <FieldDescription>
            {{ $t('browsers.batch_proxy_list_hint') }}
          </FieldDescription>
        </Field>

        <div class="border-border/70 rounded-lg border px-3 py-2">
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground flex w-full items-center justify-between text-xs font-medium transition-colors"
            data-testid="batch-advanced-toggle"
            @click="showAdvanced = !showAdvanced"
          >
            <span>{{ $t('browsers.batch_advanced_toggle') }}</span>
            <ChevronDown v-if="showAdvanced" class="size-3.5" />
            <ChevronRight v-else class="size-3.5" />
          </button>

          <div
            v-if="showAdvanced"
            class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <Field>
              <FieldLabel for="batch-webrtc">
                {{ $t('browsers.field_webrtc') }}
              </FieldLabel>
              <Select v-model="webrtcMode" :disabled="isRunning">
                <SelectTrigger id="batch-webrtc" class="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="proxy_shielded">
                      {{ $t('browsers.webrtc_proxy_shielded') }}
                    </SelectItem>
                    <SelectItem value="disabled">
                      {{ $t('browsers.webrtc_disabled') }}
                    </SelectItem>
                    <SelectItem value="default">
                      {{ $t('browsers.webrtc_default') }}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel for="batch-startup-urls">
                {{ $t('browsers.field_startup_urls') }}
              </FieldLabel>
              <Input
                id="batch-startup-urls"
                v-model="startupUrlsRaw"
                :placeholder="$t('browsers.batch_startup_urls_ph')"
                :disabled="isRunning"
              />
            </Field>
          </div>
        </div>
      </FieldGroup>

      <DialogFooter class="gap-2">
        <Button
          type="button"
          variant="outline"
          :disabled="isRunning"
          @click="open = false"
        >
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
          :disabled="!canSubmit"
          data-testid="browsers-batch-submit"
          @click="handleSubmit"
        >
          <Spinner v-if="isRunning" data-icon="inline-start" />
          <span>
            {{
              isRunning
                ? $t('browsers.batch_progress', {
                    done: progress ?? 0,
                    total: total ?? 0,
                  })
                : $t('browsers.batch_submit', { count: Number(count) || 0 })
            }}
          </span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
