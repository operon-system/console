<script lang="ts" setup>
import type { BrowserProfileRecord } from '../../api/browsers';
import type {
  BrowserCliCommandOptions,
  CliCommandWarningCode,
  CliLaunchMode,
  CliPresetId,
  CliShellDialect,
} from '../../utils/cli-command-builder';

import { computed, ref, watch } from 'vue';

import { useClipboard } from '@operon/common-ui';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Switch,
  ToggleGroup,
  ToggleGroupItem,
} from '@operon-core/shadcn-ui';
import { cn, downloadFileFromBlobPart } from '@operon-core/shared/utils';

import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Terminal,
} from '@lucide/vue';

import { $t } from '../../locales';
import { useProxiesStore } from '../../stores/proxies';
import {
  applyCliPreset,
  buildBrowserLaunchPreview,
  buildBrowserLaunchScript,
  createDefaultCliCommandOptions,
  getCliCommandWarnings,
  hasProxyCredentials,
  resolveCliScriptFilename,
} from '../../utils/cli-command-builder';

defineOptions({ name: 'CliCommandDialog' });

const props = defineProps<{
  targets: BrowserProfileRecord[];
}>();

const open = defineModel<boolean>('open', { default: false });

const proxiesStore = useProxiesStore();
const { copyToClipboard, isCopied } = useClipboard();

const options = ref<BrowserCliCommandOptions>(createDefaultCliCommandOptions());
const advancedOpen = ref(false);

watch(open, (isOpen) => {
  if (!isOpen) return;
  options.value = createDefaultCliCommandOptions();
  advancedOpen.value = false;
});

function resolveProxyUri(
  profile: Pick<BrowserProfileRecord, 'id' | 'name' | 'proxy'> & {
    proxyId?: null | string;
  },
): null | string | undefined {
  if (profile.proxyId) {
    const pooled = proxiesStore.items.find((p) => p.id === profile.proxyId);
    if (pooled?.displayUri?.trim()) {
      return pooled.displayUri.trim();
    }
  }
  return profile.proxy;
}

const isBatch = computed(() => props.targets.length > 1);
const primaryTarget = computed(() => props.targets[0] ?? null);
const hasAnyProxy = computed(() =>
  props.targets.some((t) => Boolean(resolveProxyUri(t)?.trim())),
);
const hasAnyAuthProxy = computed(() =>
  props.targets.some((t) => hasProxyCredentials(resolveProxyUri(t))),
);

const activePreset = computed<CliPresetId | undefined>(() => {
  const o = options.value;
  if (
    !o.headless &&
    !o.cdp &&
    o.launchMode === 'default' &&
    !o.json &&
    !o.foreground &&
    !o.force &&
    !o.skipProxyCheck &&
    !o.port
  ) {
    return 'standard';
  }
  if (
    o.headless &&
    o.json &&
    !o.cdp &&
    o.launchMode === 'default' &&
    !o.foreground &&
    !o.force &&
    !o.skipProxyCheck &&
    !o.port
  ) {
    return 'headless-json';
  }
  if (
    !o.headless &&
    o.cdp &&
    o.launchMode === 'driver' &&
    !o.json &&
    !o.foreground &&
    !o.force &&
    !o.skipProxyCheck &&
    !o.port
  ) {
    return 'driver-cdp';
  }
  return undefined;
});

const commandPreview = computed(() =>
  buildBrowserLaunchPreview(props.targets, options.value, resolveProxyUri),
);

const scriptContent = computed(() =>
  buildBrowserLaunchScript(props.targets, options.value, resolveProxyUri),
);

const warnings = computed(() =>
  getCliCommandWarnings(props.targets, options.value, resolveProxyUri),
);

const copied = computed(() => isCopied($t('browsers.cli_dialog_copy_label')));

function setShell(val: unknown) {
  if (val === 'pwsh' || val === 'posix') {
    options.value = { ...options.value, shell: val as CliShellDialect };
  }
}

function setPreset(val: unknown) {
  if (val === 'standard' || val === 'headless-json' || val === 'driver-cdp') {
    options.value = applyCliPreset(options.value, val);
  }
}

function setLaunchMode(val: unknown) {
  if (val === 'default' || val === 'driver' || val === 'extension') {
    const mode = val as CliLaunchMode;
    options.value = {
      ...options.value,
      cdp: mode === 'driver' ? true : options.value.cdp,
      launchMode: mode,
    };
  }
}

function handlePortInput(val: number | string) {
  const parsed = Number(val);
  options.value = {
    ...options.value,
    cdp: Number.isInteger(parsed) && parsed > 0 ? true : options.value.cdp,
    port: Number.isInteger(parsed) && parsed > 0 ? parsed : undefined,
  };
}

function warningText(code: CliCommandWarningCode): string {
  switch (code) {
    case 'cdp_extension_conflict': {
      return $t('browsers.cli_warn_cdp_extension');
    }
    case 'force_auth_proxy': {
      return $t('browsers.cli_warn_force_auth_proxy');
    }
    case 'foreground_gateway': {
      return $t('browsers.cli_warn_foreground');
    }
    case 'redacted_proxy': {
      return $t('browsers.cli_warn_redacted_proxy');
    }
  }
}

async function handleCopy() {
  if (!commandPreview.value) return;
  await copyToClipboard(
    commandPreview.value,
    $t('browsers.cli_dialog_copy_label'),
  );
}

function handleDownloadScript() {
  if (props.targets.length === 0) return;
  downloadFileFromBlobPart({
    fileName: resolveCliScriptFilename(props.targets, options.value.shell),
    source: scriptContent.value,
  });
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[640px]">
      <DialogHeader>
        <div class="flex items-center gap-2 pr-6">
          <DialogTitle>
            {{
              isBatch
                ? $t('browsers.cli_dialog_title_batch', {
                    count: targets.length,
                  })
                : $t('browsers.cli_dialog_title', {
                    name: primaryTarget?.name || primaryTarget?.id || '',
                  })
            }}
          </DialogTitle>
          <Badge v-if="isBatch" variant="secondary" class="tabular-nums">
            {{ targets.length }}
          </Badge>
        </div>
        <DialogDescription>
          {{ $t('browsers.cli_dialog_desc') }}
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            :model-value="activePreset"
            @update:model-value="setPreset"
          >
            <ToggleGroupItem value="standard" data-testid="cli-preset-standard">
              {{ $t('browsers.cli_preset_standard') }}
            </ToggleGroupItem>
            <ToggleGroupItem
              value="headless-json"
              data-testid="cli-preset-headless"
            >
              {{ $t('browsers.cli_preset_headless_json') }}
            </ToggleGroupItem>
            <ToggleGroupItem value="driver-cdp" data-testid="cli-preset-cdp">
              {{ $t('browsers.cli_preset_driver_cdp') }}
            </ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            :model-value="options.shell"
            @update:model-value="setShell"
          >
            <ToggleGroupItem value="pwsh" data-testid="cli-shell-pwsh">
              PowerShell
            </ToggleGroupItem>
            <ToggleGroupItem value="posix" data-testid="cli-shell-posix">
              Bash / sh
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <CodeBlock size="sm" data-testid="cli-command-codeblock">
          <CodeBlockHeader>
            <CodeBlockTitle>
              <Terminal />
              <span>{{
                options.shell === 'pwsh' ? 'PowerShell' : 'Bash / sh'
              }}</span>
            </CodeBlockTitle>
            <CodeBlockActions>
              <CodeBlockCopyButton
                :value="commandPreview"
                data-testid="cli-codeblock-copy-btn"
              />
            </CodeBlockActions>
          </CodeBlockHeader>
          <CodeBlockContent
            :wrap="!isBatch"
            :line-numbers="isBatch"
            class="max-h-52 text-xs"
            data-testid="cli-command-output"
          >
            {{ commandPreview }}
          </CodeBlockContent>
        </CodeBlock>

        <FieldGroup class="gap-3">
          <div class="grid grid-cols-2 gap-3">
            <Field orientation="horizontal" class="justify-between gap-2">
              <FieldLabel for="cli-opt-headless" class="cursor-pointer">
                --headless
              </FieldLabel>
              <Switch
                id="cli-opt-headless"
                v-model="options.headless"
                data-testid="cli-switch-headless"
              />
            </Field>

            <Field orientation="horizontal" class="justify-between gap-2">
              <FieldLabel for="cli-opt-json" class="cursor-pointer">
                --json
              </FieldLabel>
              <Switch
                id="cli-opt-json"
                v-model="options.json"
                data-testid="cli-switch-json"
              />
            </Field>

            <Field orientation="horizontal" class="justify-between gap-2">
              <FieldLabel for="cli-opt-cdp" class="cursor-pointer">
                --cdp
              </FieldLabel>
              <Switch
                id="cli-opt-cdp"
                v-model="options.cdp"
                data-testid="cli-switch-cdp"
              />
            </Field>

            <Field orientation="horizontal" class="justify-between gap-2">
              <FieldLabel>{{ $t('browsers.cli_mode_label') }}</FieldLabel>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                :model-value="options.launchMode"
                @update:model-value="setLaunchMode"
              >
                <ToggleGroupItem value="default">
                  {{ $t('browsers.cli_mode_auto') }}
                </ToggleGroupItem>
                <ToggleGroupItem value="extension"> ext </ToggleGroupItem>
                <ToggleGroupItem value="driver"> driver </ToggleGroupItem>
              </ToggleGroup>
            </Field>
          </div>

          <Collapsible v-model:open="advancedOpen">
            <CollapsibleTrigger as-child>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                class="text-muted-foreground h-7 px-2 text-xs"
                data-testid="cli-advanced-toggle"
              >
                <span>{{ $t('browsers.cli_advanced_toggle') }}</span>
                <ChevronDown
                  data-icon="inline-end"
                  :class="
                    cn(
                      'transition-transform duration-150',
                      advancedOpen && 'rotate-180',
                    )
                  "
                />
              </Button>
            </CollapsibleTrigger>

            <CollapsibleContent>
              <div
                class="border-border mt-2 flex flex-col gap-3 rounded-md border p-3"
              >
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field class="sm:col-span-2">
                    <FieldLabel for="cli-opt-url">
                      {{ $t('browsers.cli_url_label') }}
                    </FieldLabel>
                    <Input
                      id="cli-opt-url"
                      v-model="options.url"
                      class="h-8 text-xs"
                      placeholder="https://example.com"
                      data-testid="cli-input-url"
                    />
                  </Field>

                  <Field>
                    <FieldLabel for="cli-opt-port">--port</FieldLabel>
                    <Input
                      id="cli-opt-port"
                      type="number"
                      min="0"
                      max="65535"
                      class="h-8 text-xs"
                      placeholder="9222"
                      :model-value="options.port ?? ''"
                      data-testid="cli-input-port"
                      @update:model-value="handlePortInput"
                    />
                  </Field>
                </div>

                <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Field orientation="horizontal" class="justify-between gap-2">
                    <FieldLabel for="cli-opt-fg" class="cursor-pointer">
                      --foreground
                    </FieldLabel>
                    <Switch id="cli-opt-fg" v-model="options.foreground" />
                  </Field>

                  <Field orientation="horizontal" class="justify-between gap-2">
                    <FieldLabel for="cli-opt-force" class="cursor-pointer">
                      --force
                    </FieldLabel>
                    <Switch id="cli-opt-force" v-model="options.force" />
                  </Field>

                  <Field orientation="horizontal" class="justify-between gap-2">
                    <FieldLabel for="cli-opt-skip-px" class="cursor-pointer">
                      --skip-proxy-check
                    </FieldLabel>
                    <Switch
                      id="cli-opt-skip-px"
                      v-model="options.skipProxyCheck"
                    />
                  </Field>
                </div>

                <div
                  v-if="hasAnyProxy"
                  class="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-2.5"
                >
                  <Field orientation="horizontal" class="gap-2">
                    <Switch
                      id="cli-opt-include-proxy"
                      v-model="options.includeProxy"
                      data-testid="cli-switch-include-proxy"
                    />
                    <FieldLabel
                      for="cli-opt-include-proxy"
                      class="cursor-pointer"
                    >
                      {{ $t('browsers.cli_include_proxy') }}
                    </FieldLabel>
                  </Field>

                  <Field
                    v-if="options.includeProxy && hasAnyAuthProxy"
                    orientation="horizontal"
                    class="gap-2"
                  >
                    <Switch
                      id="cli-opt-redact"
                      v-model="options.redactCredentials"
                      data-testid="cli-switch-redact-proxy"
                    />
                    <FieldLabel for="cli-opt-redact" class="cursor-pointer">
                      {{ $t('browsers.cli_redact_proxy') }}
                    </FieldLabel>
                  </Field>
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </FieldGroup>

        <div v-if="warnings.length > 0" class="flex flex-col gap-2">
          <Alert
            v-for="code in warnings"
            :key="code"
            class="border-warning/40 bg-warning/10 text-warning"
            data-testid="cli-command-warning"
          >
            <AlertTriangle />
            <AlertDescription>{{ warningText(code) }}</AlertDescription>
          </Alert>
        </div>
      </div>

      <DialogFooter class="sm:justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          :disabled="targets.length === 0"
          data-testid="cli-download-script-btn"
          @click="handleDownloadScript"
        >
          <Download data-icon="inline-start" />
          <span>
            {{
              options.shell === 'pwsh'
                ? $t('browsers.cli_download_ps1')
                : $t('browsers.cli_download_sh')
            }}
          </span>
        </Button>

        <Button
          type="button"
          size="sm"
          :disabled="!commandPreview"
          data-testid="cli-copy-primary-btn"
          @click="handleCopy"
        >
          <Check v-if="copied" data-icon="inline-start" />
          <Copy v-else data-icon="inline-start" />
          <span>{{ $t('browsers.cli_copy_btn') }}</span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
