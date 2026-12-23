<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';
import type {
  BrowserCopySpecsOptions,
  CopySpecFieldKey,
  CopySpecFormat,
  CopySpecPresetId,
} from '../../utils/copy-specs-builder';

import { computed, ref, watch } from 'vue';

import { useClipboard } from '@operon/common-ui';

import {
  Badge,
  Button,
  Checkbox,
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
  Label,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { downloadFileFromBlobPart } from '@operon-core/shared/utils';

import {
  Check,
  Copy,
  Download,
  RotateCcw,
  SlidersHorizontal,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useProxiesStore } from '../../stores/proxies';
import {
  AGENT_DIAGNOSTIC_FIELDS,
  ALL_SPEC_FIELDS,
  applyCopySpecsPreset,
  buildBrowserSpecsOutput,
  COPY_SPEC_FIELDS,
  createDefaultCopySpecsOptions,
  DELIMITER_PRESETS,
  loadCopySpecsOptions,
  MINIMAL_SPEC_FIELDS,
  saveCopySpecsOptions,
} from '../../utils/copy-specs-builder';

defineOptions({ name: 'CopySpecsDialog' });

const props = defineProps<{
  targets: BrowserProfileRecord[];
}>();

const open = defineModel<boolean>('open', { default: false });

const proxiesStore = useProxiesStore();
const { copyToClipboard, isCopied } = useClipboard();

const options = ref<BrowserCopySpecsOptions>(loadCopySpecsOptions());

watch(
  options,
  (next) => {
    saveCopySpecsOptions(next);
  },
  { deep: true },
);

function resolveProxyUri(
  profile: BrowserProfileRecord,
): null | string | undefined {
  if (profile.proxyId) {
    const pooled = proxiesStore.items.find((p) => p.id === profile.proxyId);
    if (pooled?.displayUri?.trim()) return pooled.displayUri.trim();
  }
  return profile.proxy;
}

const isBatch = computed(() => props.targets.length > 1);
const primaryTarget = computed(() => props.targets[0] ?? null);

const activePreset = computed<CopySpecPresetId | undefined>(() => {
  const picked = new Set(options.value.fields);
  if (
    picked.size === ALL_SPEC_FIELDS.length &&
    ALL_SPEC_FIELDS.every((k) => picked.has(k))
  ) {
    return 'all';
  }
  if (
    picked.size === AGENT_DIAGNOSTIC_FIELDS.length &&
    AGENT_DIAGNOSTIC_FIELDS.every((k) => picked.has(k))
  ) {
    return 'agent';
  }
  if (
    picked.size === MINIMAL_SPEC_FIELDS.length &&
    MINIMAL_SPEC_FIELDS.every((k) => picked.has(k))
  ) {
    return 'minimal';
  }
  return undefined;
});

const previewOutput = computed(() =>
  buildBrowserSpecsOutput(props.targets, options.value, resolveProxyUri),
);

const copied = computed(() => isCopied($t('browsers.copy_specs_copy_label')));

function setPreset(val: unknown) {
  if (val === 'agent' || val === 'minimal' || val === 'all') {
    options.value = applyCopySpecsPreset(options.value, val);
  }
}

function setFormat(val: unknown) {
  if (val === 'csv' || val === 'kv' || val === 'json') {
    options.value = { ...options.value, format: val as CopySpecFormat };
  }
}

function handleDownloadOutput() {
  if (!previewOutput.value) return;
  const ext = options.value.format === 'json' ? 'json' : 'csv';
  downloadFileFromBlobPart({
    fileName: `operon-profiles.${ext}`,
    source: previewOutput.value,
  });
}

function setDelimiterPreset(val: unknown) {
  if (typeof val === 'string') {
    options.value = { ...options.value, delimiter: val };
  }
}

function toggleField(
  key: CopySpecFieldKey,
  checked: 'indeterminate' | boolean,
) {
  const isChecked = checked === true;
  const set = new Set(options.value.fields);
  if (isChecked) {
    set.add(key);
  } else {
    set.delete(key);
  }
  options.value = {
    ...options.value,
    fields: ALL_SPEC_FIELDS.filter((k) => set.has(k)),
  };
}

function selectAll() {
  options.value = { ...options.value, fields: [...ALL_SPEC_FIELDS] };
}

function resetDefaults() {
  options.value = createDefaultCopySpecsOptions();
}

async function handleCopy() {
  if (!previewOutput.value) return;
  await copyToClipboard(
    previewOutput.value,
    $t('browsers.copy_specs_copy_label'),
  );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="w-[calc(100vw-2rem)] grid-cols-[minmax(0,1fr)] sm:max-w-[680px]"
    >
      <DialogHeader class="min-w-0">
        <div class="flex min-w-0 items-center gap-2 pr-6">
          <DialogTitle class="truncate">
            {{
              isBatch
                ? $t('browsers.copy_specs_title_batch', {
                    count: targets.length,
                  })
                : $t('browsers.copy_specs_title', {
                    name: primaryTarget?.name || primaryTarget?.id || '',
                  })
            }}
          </DialogTitle>
          <Badge
            v-if="isBatch"
            variant="secondary"
            class="shrink-0 tabular-nums"
          >
            {{ targets.length }}
          </Badge>
        </div>
        <DialogDescription>
          {{ $t('browsers.copy_specs_desc') }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex min-w-0 flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            :model-value="activePreset"
            @update:model-value="setPreset"
          >
            <ToggleGroupItem
              value="agent"
              data-testid="copy-specs-preset-agent"
            >
              {{ $t('browsers.copy_specs_preset_agent') }}
            </ToggleGroupItem>
            <ToggleGroupItem
              value="minimal"
              data-testid="copy-specs-preset-minimal"
            >
              {{ $t('browsers.copy_specs_preset_minimal') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="all" data-testid="copy-specs-preset-all">
              {{ $t('browsers.copy_specs_preset_all') }}
            </ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            :model-value="options.format"
            @update:model-value="setFormat"
          >
            <ToggleGroupItem value="csv" data-testid="copy-specs-fmt-csv">
              CSV
            </ToggleGroupItem>
            <ToggleGroupItem value="kv" data-testid="copy-specs-fmt-kv">
              Key=Value
            </ToggleGroupItem>
            <ToggleGroupItem value="json" data-testid="copy-specs-fmt-json">
              JSON
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <CodeBlock
          size="sm"
          class="w-full min-w-0 overflow-hidden"
          data-testid="copy-specs-codeblock"
        >
          <CodeBlockHeader>
            <CodeBlockTitle>
              <SlidersHorizontal />
              <span>{{ $t('browsers.copy_specs_preview_label') }}</span>
            </CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton
                :value="previewOutput"
                data-testid="copy-specs-codeblock-btn"
              />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent
            :wrap="false"
            :line-numbers="
              options.format === 'csv' || options.format === 'json' || isBatch
            "
            class="max-h-44 w-full min-w-0 overflow-x-auto text-xs"
            data-testid="copy-specs-output"
          >
            {{ previewOutput || $t('browsers.copy_specs_empty_fields') }}
          </CodeBlockContent>
        </CodeBlock>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-muted-foreground text-xs font-medium">
              {{ $t('browsers.copy_specs_delimiter') }}
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              :disabled="options.format === 'json'"
              :model-value="options.delimiter"
              @update:model-value="setDelimiterPreset"
            >
              <ToggleGroupItem
                v-for="preset in DELIMITER_PRESETS"
                :key="preset.label"
                :value="preset.value"
              >
                {{ preset.label }}
              </ToggleGroupItem>
            </ToggleGroup>
            <Input
              v-model="options.delimiter"
              :disabled="options.format === 'json'"
              class="h-8 w-20 font-mono text-xs"
              data-testid="copy-specs-delimiter-input"
              placeholder=","
            />
          </div>

          <Field orientation="horizontal" class="gap-2">
            <Switch
              id="copy-specs-redact-proxy"
              v-model="options.redactProxy"
              data-testid="copy-specs-redact-proxy"
            />
            <FieldLabel
              for="copy-specs-redact-proxy"
              class="cursor-pointer text-xs"
            >
              {{ $t('browsers.cli_redact_proxy') }}
            </FieldLabel>
          </Field>
        </div>

        <div class="border-border flex flex-col gap-2 rounded-md border p-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium">
              {{
                $t('browsers.copy_specs_fields_heading', {
                  count: options.fields.length,
                })
              }}
            </span>
            <div class="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 px-2 text-xs"
                @click="selectAll"
              >
                {{ $t('browsers.copy_specs_select_all') }}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="h-6 px-2 text-xs"
                @click="resetDefaults"
              >
                <RotateCcw class="size-3" />
                <span>{{ $t('common.reset') }}</span>
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
            <Label
              v-for="field in COPY_SPEC_FIELDS"
              :key="field.key"
              class="flex cursor-pointer items-center gap-2 text-xs font-normal select-none"
              :data-testid="`copy-specs-field-${field.key}`"
            >
              <Checkbox
                :model-value="options.fields.includes(field.key)"
                @update:model-value="(val) => toggleField(field.key, val)"
              />
              <span class="truncate">{{ $t(field.labelKey) }}</span>
            </Label>
          </div>
        </div>
      </div>

      <DialogFooter class="flex items-center justify-between gap-2">
        <span class="text-muted-foreground text-xs">
          {{ $t('browsers.copy_specs_saved_hint') }}
        </span>
        <div class="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            :disabled="!previewOutput"
            data-testid="copy-specs-download-btn"
            @click="handleDownloadOutput"
          >
            <Download data-icon="inline-start" />
            <span>{{ options.format === 'json' ? '.json' : '.csv' }}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            :disabled="!previewOutput"
            data-testid="copy-specs-submit-btn"
            @click="handleCopy"
          >
            <Check v-if="copied" data-icon="inline-start" />
            <Copy v-else data-icon="inline-start" />
            <span>{{
              copied ? $t('common.copied') : $t('browsers.copy_specs_copy_btn')
            }}</span>
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
