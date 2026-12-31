<script lang="ts" setup>
import type { GatewayConnectBannerLabels } from '@operon/common-ui';
import type { GatewayNode } from '@operon/kernel';

import type { GatewayDialogTab } from '../stores/notification';

import { computed, ref, watch } from 'vue';

import { GatewayConnectBanner } from '@operon/common-ui';
import {
  DEFAULT_LOCAL_NODE_ID,
  exportGatewayNodesJson,
  getActiveGatewayNodeId,
  getGatewayNodeToken,
  importGatewayNodesJson,
  isGatewayNodeTokenRemembered,
  isLoopbackBaseUrl,
  listGatewayNodes,
  normalizeGatewayBaseUrl,
  removeGatewayNode,
  resetGatewayNodeRegistry,
  setActiveGatewayNode,
  upsertGatewayNode,
} from '@operon/kernel';

import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '@operon-core/shadcn-ui';

import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Server,
  Trash2,
  Upload,
} from '@lucide/vue';

import { $t } from '../locales';

defineOptions({ name: 'GatewayNodesDialog' });

const props = defineProps<{
  authRequired: boolean;
  bannerLabels: GatewayConnectBannerLabels;
  installCommand: string;
  isChecking: boolean;
  isSafari: boolean;
  isWindows: boolean;
  open: boolean;
  releasesUrl: string;
  status: 'checking' | 'healthy' | 'unreachable';
  tab: GatewayDialogTab;
}>();

const emit = defineEmits<{
  openPair: [];
  retry: [];
  'update:open': [value: boolean];
  'update:tab': [value: GatewayDialogTab];
}>();

const ENROLL_TEMPLATE =
  'opn gateway enroll --name my-pc --url https://my-pc.ts.net';

const version = ref(0);
const editingId = ref<null | string>(null);
const showForm = ref(false);
const formName = ref('');
const formUrl = ref('');
const formToken = ref('');
const formRemember = ref(true);
const formAllowHttp = ref(false);
const formError = ref('');
const testMessage = ref('');
const testKind = ref<'error' | 'idle' | 'ok'>('idle');
const testing = ref(false);
const includeTokensOnExport = ref(false);
const copiedEnroll = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const nodes = computed(() => {
  void version.value;
  return listGatewayNodes();
});

const activeNodeId = computed(() => {
  void version.value;
  return getActiveGatewayNodeId();
});

const showInsecureHttpToggle = computed(() => {
  const raw = formUrl.value.trim();
  if (!raw.startsWith('http://')) return false;
  return !isLoopbackBaseUrl(raw);
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      version.value += 1;
      resetForm();
    }
  },
);

function resetForm() {
  editingId.value = null;
  showForm.value = false;
  formName.value = '';
  formUrl.value = '';
  formToken.value = '';
  formRemember.value = true;
  formAllowHttp.value = false;
  formError.value = '';
  testMessage.value = '';
  testKind.value = 'idle';
}

function startAdd() {
  resetForm();
  showForm.value = true;
}

function startEdit(node: GatewayNode) {
  editingId.value = node.id;
  showForm.value = true;
  formName.value = node.name;
  formUrl.value = node.baseUrl;
  formToken.value = getGatewayNodeToken(node.id) ?? '';
  formRemember.value =
    node.id === DEFAULT_LOCAL_NODE_ID
      ? false
      : isGatewayNodeTokenRemembered(node.id) || Boolean(node.rememberToken);
  formAllowHttp.value = Boolean(node.allowInsecureHttp);
  formError.value = '';
  testMessage.value = '';
  testKind.value = 'idle';
}

function nodeTokenBadge(node: GatewayNode): string {
  const tok = getGatewayNodeToken(node.id);
  if (!tok) return $t('browsers.nodes_no_token_badge');
  return isGatewayNodeTokenRemembered(node.id)
    ? $t('browsers.nodes_remembered_badge')
    : $t('browsers.nodes_session_badge');
}

function reloadIfBrowser() {
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

function handleSwitch(id: string) {
  if (id === activeNodeId.value) {
    emit('update:open', false);
    return;
  }
  setActiveGatewayNode(id);
  version.value += 1;
  emit('update:open', false);
  reloadIfBrowser();
}

function handleSave() {
  formError.value = '';
  const validated = normalizeGatewayBaseUrl(formUrl.value, {
    allowInsecureHttp: formAllowHttp.value,
  });
  if (!validated.ok) {
    formError.value = validated.message;
    return;
  }
  const name = formName.value.trim();
  if (!name) {
    formError.value = $t('browsers.nodes_name_label');
    return;
  }

  try {
    upsertGatewayNode({
      allowInsecureHttp: formAllowHttp.value,
      baseUrl: validated.baseUrl,
      ...(editingId.value ? { id: editingId.value } : {}),
      name,
      rememberToken: validated.isLoopback ? false : formRemember.value,
      token: formToken.value,
    });
    version.value += 1;
    toast.success($t('browsers.nodes_saved_toast', { name }));
    resetForm();
  } catch (error) {
    formError.value =
      error instanceof Error ? error.message : 'Failed to save node.';
  }
}

async function handleTest() {
  formError.value = '';
  testMessage.value = '';
  testKind.value = 'idle';
  const validated = normalizeGatewayBaseUrl(formUrl.value, {
    allowInsecureHttp: formAllowHttp.value,
  });
  if (!validated.ok) {
    formError.value = validated.message;
    return;
  }
  testing.value = true;
  try {
    const headers: Record<string, string> = {};
    const cleanToken = formToken.value.trim();
    if (cleanToken) {
      headers.Authorization = `Bearer ${cleanToken}`;
    }
    const res = await fetch(`${validated.baseUrl}/api/v1/system/info`, {
      cache: 'no-store',
      headers,
      method: 'GET',
    });
    if (res.status === 401) {
      testKind.value = 'error';
      testMessage.value = $t('browsers.nodes_test_auth');
      return;
    }
    if (!res.ok) {
      testKind.value = 'error';
      testMessage.value = $t('browsers.nodes_test_http', {
        status: res.status,
      });
      return;
    }
    testKind.value = 'ok';
    testMessage.value = $t('browsers.nodes_test_ok');
  } catch {
    testKind.value = 'error';
    testMessage.value = $t('browsers.nodes_test_fail');
  } finally {
    testing.value = false;
  }
}

function handleRemove(node: GatewayNode) {
  const wasActive = node.id === activeNodeId.value;
  removeGatewayNode(node.id);
  version.value += 1;
  toast.success($t('browsers.nodes_removed_toast', { name: node.name }));
  if (wasActive) {
    reloadIfBrowser();
  }
}

function handleReset() {
  resetGatewayNodeRegistry();
  version.value += 1;
  toast.success($t('browsers.nodes_reset_toast'));
  emit('update:open', false);
  reloadIfBrowser();
}

function handleExport() {
  const json = exportGatewayNodesJson({
    includeTokens: includeTokensOnExport.value,
  });
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'operon-gateway-nodes.json';
  a.click();
  URL.revokeObjectURL(url);
}

function triggerImport() {
  fileInputRef.value?.click();
}

async function handleImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const raw = await file.text();
    const res = importGatewayNodesJson(raw);
    version.value += 1;
    toast.success(
      $t('browsers.nodes_import_toast', {
        added: res.added,
        skipped: res.skipped,
        updated: res.updated,
      }),
    );
  } catch {
    toast.error($t('browsers.nodes_import_error'));
  }
}

async function handleCopyEnroll() {
  try {
    await navigator.clipboard?.writeText(ENROLL_TEMPLATE);
    copiedEnroll.value = true;
    setTimeout(() => {
      copiedEnroll.value = false;
    }, 1800);
  } catch {
    // Ignore clipboard denial.
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="flex max-h-[85vh] flex-col gap-4 overflow-y-auto sm:max-w-xl"
    >
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <Server class="size-4 text-primary" />
          <span>{{ $t('browsers.nodes_dialog_title') }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('browsers.nodes_dialog_desc') }}
        </DialogDescription>
      </DialogHeader>

      <Tabs
        :model-value="props.tab"
        class="flex flex-col gap-3"
        @update:model-value="
          (val) => emit('update:tab', val === 'nodes' ? 'nodes' : 'setup')
        "
      >
        <TabsList class="grid w-full grid-cols-2">
          <TabsTrigger value="nodes" data-testid="gateway-tab-nodes">
            {{ $t('browsers.nodes_tab_nodes') }}
          </TabsTrigger>
          <TabsTrigger value="setup" data-testid="gateway-tab-setup">
            {{ $t('browsers.nodes_tab_setup') }}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="nodes" class="mt-0 flex flex-col gap-3">
          <div class="flex flex-col gap-2">
            <div
              v-for="node in nodes"
              :key="node.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
              :data-testid="`gateway-node-row-${node.id}`"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="truncate text-sm font-medium">{{
                    node.name
                  }}</span>
                  <Badge
                    v-if="node.id === activeNodeId"
                    variant="default"
                    class="h-5 px-1.5 text-[11px]"
                  >
                    {{ $t('browsers.nodes_active_badge') }}
                  </Badge>
                  <Badge variant="outline" class="h-5 px-1.5 text-[11px]">
                    {{ nodeTokenBadge(node) }}
                  </Badge>
                </div>
                <p class="truncate font-mono text-xs text-muted-foreground">
                  {{ node.baseUrl }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-1">
                <Button
                  v-if="node.id !== activeNodeId"
                  size="sm"
                  type="button"
                  variant="default"
                  class="h-7 px-2.5 text-xs"
                  @click="handleSwitch(node.id)"
                >
                  {{ $t('browsers.nodes_switch_btn') }}
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  class="h-7 px-2 text-xs"
                  :aria-label="$t('browsers.nodes_edit_btn')"
                  @click="startEdit(node)"
                >
                  <Pencil class="size-3.5" />
                </Button>
                <Button
                  v-if="node.id !== DEFAULT_LOCAL_NODE_ID"
                  size="sm"
                  type="button"
                  variant="ghost"
                  class="h-7 px-2 text-xs text-destructive hover:text-destructive"
                  :aria-label="$t('browsers.nodes_remove_btn')"
                  @click="handleRemove(node)"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <form
            v-if="showForm"
            class="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3"
            @submit.prevent="handleSave"
          >
            <p class="text-xs font-medium">
              {{
                editingId
                  ? $t('browsers.nodes_edit_title')
                  : $t('browsers.nodes_add_title')
              }}
            </p>
            <FieldGroup class="gap-2.5">
              <Field class="gap-1">
                <FieldLabel for="gw-node-name" class="text-xs">
                  {{ $t('browsers.nodes_name_label') }}
                </FieldLabel>
                <Input
                  id="gw-node-name"
                  v-model="formName"
                  :placeholder="$t('browsers.nodes_name_placeholder')"
                />
              </Field>
              <Field class="gap-1">
                <FieldLabel for="gw-node-url" class="text-xs">
                  {{ $t('browsers.nodes_url_label') }}
                </FieldLabel>
                <Input
                  id="gw-node-url"
                  v-model="formUrl"
                  class="font-mono text-xs"
                  :placeholder="$t('browsers.nodes_url_placeholder')"
                />
              </Field>
              <Field class="gap-1">
                <FieldLabel for="gw-node-token" class="text-xs">
                  {{ $t('browsers.nodes_token_label') }}
                </FieldLabel>
                <Input
                  id="gw-node-token"
                  v-model="formToken"
                  type="password"
                  autocomplete="off"
                  :placeholder="$t('browsers.nodes_token_placeholder')"
                />
              </Field>
              <label class="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  :model-value="formRemember"
                  @update:model-value="(v) => (formRemember = Boolean(v))"
                />
                <span>{{ $t('browsers.nodes_remember_label') }}</span>
              </label>
              <label
                v-if="showInsecureHttpToggle || formAllowHttp"
                class="flex cursor-pointer items-center gap-2 text-xs text-warning"
              >
                <Checkbox
                  :model-value="formAllowHttp"
                  @update:model-value="(v) => (formAllowHttp = Boolean(v))"
                />
                <span>{{ $t('browsers.nodes_allow_http_label') }}</span>
              </label>
              <FieldError v-if="formError">{{ formError }}</FieldError>
              <p
                v-if="testMessage"
                class="text-xs"
                :class="testKind === 'ok' ? 'text-success' : 'text-destructive'"
              >
                {{ testMessage }}
              </p>
            </FieldGroup>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <Button
                size="sm"
                type="button"
                variant="outline"
                :disabled="testing"
                data-testid="gateway-node-test-btn"
                @click="handleTest"
              >
                <Spinner v-if="testing" data-icon="inline-start" />
                {{
                  testing
                    ? $t('browsers.nodes_testing')
                    : $t('browsers.nodes_test_btn')
                }}
              </Button>
              <div class="flex items-center gap-1.5">
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  @click="resetForm"
                >
                  {{ $t('browsers.nodes_cancel_btn') }}
                </Button>
                <Button
                  size="sm"
                  type="submit"
                  data-testid="gateway-node-save-btn"
                >
                  {{ $t('browsers.nodes_save_btn') }}
                </Button>
              </div>
            </div>
          </form>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              v-if="!showForm"
              size="sm"
              type="button"
              variant="outline"
              data-testid="gateway-node-add-btn"
              @click="startAdd"
            >
              <Plus data-icon="inline-start" />
              {{ $t('browsers.nodes_add_btn') }}
            </Button>
            <div class="ml-auto flex flex-wrap items-center gap-2">
              <label
                class="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground"
              >
                <Checkbox
                  :model-value="includeTokensOnExport"
                  @update:model-value="
                    (v) => (includeTokensOnExport = Boolean(v))
                  "
                />
                <span>{{ $t('browsers.nodes_export_include_tokens') }}</span>
              </label>
              <Button
                size="sm"
                type="button"
                variant="outline"
                @click="handleExport"
              >
                <Download data-icon="inline-start" />
                {{ $t('browsers.nodes_export_btn') }}
              </Button>
              <Button
                size="sm"
                type="button"
                variant="outline"
                @click="triggerImport"
              >
                <Upload data-icon="inline-start" />
                {{ $t('browsers.nodes_import_btn') }}
              </Button>
              <input
                ref="fileInputRef"
                type="file"
                accept="application/json,.json"
                class="hidden"
                @change="handleImportFile"
              />
              <Button
                size="sm"
                type="button"
                variant="ghost"
                @click="handleReset"
              >
                <RotateCcw data-icon="inline-start" />
                {{ $t('browsers.nodes_reset_btn') }}
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="setup" class="mt-0 flex flex-col gap-3">
          <GatewayConnectBanner
            :auth-required="props.authRequired"
            :install-command="props.installCommand"
            :is-checking="props.isChecking"
            :is-safari="props.isSafari"
            :is-windows="props.isWindows"
            :labels="props.bannerLabels"
            :releases-url="props.releasesUrl"
            :status="props.status"
            @open-pair="emit('openPair')"
            @retry="emit('retry')"
          />

          <div
            class="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs"
          >
            <p class="text-muted-foreground">
              {{ $t('browsers.nodes_enroll_hint') }}
            </p>
            <div class="flex items-center gap-2">
              <code
                class="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded border border-border/70 bg-background px-2.5 py-1.5 font-mono text-[11px]"
              >
                {{ ENROLL_TEMPLATE }}
              </code>
              <Button
                size="sm"
                type="button"
                variant="outline"
                class="h-7 shrink-0 gap-1 px-2 text-xs"
                @click="handleCopyEnroll"
              >
                <Check v-if="copiedEnroll" class="size-3.5 text-success" />
                <Copy v-else class="size-3.5" />
                <span>{{
                  copiedEnroll
                    ? $t('browsers.standalone_copied')
                    : $t('browsers.standalone_copy_cmd')
                }}</span>
              </Button>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </DialogContent>
  </Dialog>
</template>
