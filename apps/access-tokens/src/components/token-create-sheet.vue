<script lang="ts" setup>
import type { CreateAccessTokenResponse } from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import { useAsyncAction, useClipboard } from '@operon/common-ui';
import {
  createKernelGatewayClient,
  normalizeGatewayBaseUrl,
  useKernel,
} from '@operon/kernel';

import {
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import { AlertTriangle, Check, Copy, ExternalLink } from '@lucide/vue';

import { $t } from '../locales';
import { useAccessTokensStore } from '../stores/access-tokens';
import {
  buildEnrollmentLink,
  readRememberedPairUrl,
  renderEnrollmentQrSvg,
  writeRememberedPairUrl,
} from '../utils/enrollment-qr';

defineOptions({ name: 'TokenCreateSheet' });

const emit = defineEmits<{
  created: [payload: CreateAccessTokenResponse];
}>();

const open = defineModel<boolean>('open', { default: false });

const kernel = useKernel();
const store = useAccessTokensStore();
const { clearError, error, execute, isLoading } = useAsyncAction();
const { copiedField, copyToClipboard } = useClipboard();

const nameInput = ref('');
const gatewayUrlInput = ref('');
const expirationInput = ref('30');
const validationError = ref('');
const createdToken = ref<CreateAccessTokenResponse | null>(null);

const gatewayPort = computed(() => kernel.api?.gatewayPort || 8765);
const defaultGatewayUrl = computed(
  () => `http://127.0.0.1:${gatewayPort.value}`,
);
const displayedError = computed(
  () => validationError.value || error.value?.message || '',
);

const effectiveGatewayUrl = computed(
  () => gatewayUrlInput.value.trim() || defaultGatewayUrl.value,
);

const enrollmentLink = computed(() => {
  const token = createdToken.value?.token;
  if (!token) return '';
  try {
    return buildEnrollmentLink({
      gatewayUrl: effectiveGatewayUrl.value,
      name: createdToken.value?.record.name || nameInput.value,
      token,
    });
  } catch {
    return '';
  }
});

const qrDataUrl = computed(() => {
  if (!enrollmentLink.value) return '';
  try {
    const svg = renderEnrollmentQrSvg(enrollmentLink.value);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return '';
  }
});

const curlSnippet = computed(() => {
  const token = createdToken.value?.token ?? '';
  return `curl -H "Authorization: Bearer ${token}" ${effectiveGatewayUrl.value}/api/v1/browsers`;
});

async function prefillHostname() {
  if (!kernel.api || typeof kernel.api.localGatewayFetch !== 'function') {
    return;
  }
  try {
    const client = createKernelGatewayClient(kernel.api);
    const info = await client.system.info();
    const hostname = info?.machine?.hostname?.trim();
    if (hostname && !nameInput.value.trim()) {
      nameInput.value = hostname;
    }
  } catch {
    // Best-effort prefill only.
  }
}

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    nameInput.value = '';
    gatewayUrlInput.value = readRememberedPairUrl() ?? defaultGatewayUrl.value;
    expirationInput.value = '30';
    validationError.value = '';
    createdToken.value = null;
    clearError();
    void prefillHostname();
  },
  { immediate: true },
);

async function handleSubmit() {
  const trimmed = nameInput.value.trim();
  if (!trimmed) {
    validationError.value = $t('access-tokens.validation_name_required');
    return;
  }

  const validatedUrl = normalizeGatewayBaseUrl(effectiveGatewayUrl.value, {
    allowInsecureHttp: false,
  });
  if (!validatedUrl.ok) {
    validationError.value = validatedUrl.message;
    return;
  }

  validationError.value = '';
  const expiresInDays =
    expirationInput.value === 'never'
      ? undefined
      : Number.parseInt(expirationInput.value, 10);

  const result = await execute(
    () => store.createToken({ expiresInDays, name: trimmed }),
    {
      errorFallback: $t('access-tokens.create_failed'),
      showErrorToast: false,
      tracking: { action: 'createToken', view: 'TokenCreateSheet' },
    },
  );
  if (result.ok && result.data) {
    if (!validatedUrl.isLoopback) {
      writeRememberedPairUrl(validatedUrl.baseUrl);
    }
    gatewayUrlInput.value = validatedUrl.baseUrl;
    createdToken.value = result.data;
    emit('created', result.data);
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="flex flex-col overflow-y-auto sm:max-w-lg">
      <SheetHeader>
        <SheetTitle>
          {{
            createdToken
              ? $t('access-tokens.reveal_title')
              : $t('access-tokens.form_title')
          }}
        </SheetTitle>
        <SheetDescription>
          {{
            createdToken
              ? $t('access-tokens.reveal_desc')
              : $t('access-tokens.form_desc')
          }}
        </SheetDescription>
      </SheetHeader>

      <div v-if="createdToken" class="flex flex-1 flex-col gap-4 py-4">
        <div
          class="border-warning/40 bg-warning/10 text-warning flex items-start gap-2.5 rounded-md border p-3 text-xs"
        >
          <AlertTriangle class="mt-0.5 size-4 shrink-0" />
          <span>{{ $t('access-tokens.reveal_warning') }}</span>
        </div>

        <div
          v-if="qrDataUrl"
          class="flex flex-col items-center gap-2 rounded-lg border border-border bg-muted/30 p-4"
        >
          <div class="rounded-lg bg-white p-2.5 shadow-sm">
            <img
              :alt="$t('access-tokens.qr_label')"
              :src="qrDataUrl"
              class="block size-44"
              data-testid="enrollment-qr-image"
            />
          </div>
          <p class="text-center text-xs font-medium">
            {{ $t('access-tokens.qr_label') }}
          </p>
          <p class="text-center text-xs text-muted-foreground">
            {{ $t('access-tokens.qr_hint') }}
          </p>
        </div>

        <Field v-if="enrollmentLink">
          <FieldLabel>{{ $t('access-tokens.pair_link_label') }}</FieldLabel>
          <div
            class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2"
          >
            <code class="truncate font-mono text-xs select-all">
              {{ enrollmentLink }}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="h-7 shrink-0 gap-1"
              data-testid="copy-enrollment-link-btn"
              @click="copyToClipboard(enrollmentLink, 'enroll_link')"
            >
              <Check
                v-if="copiedField === 'enroll_link'"
                class="text-success size-3.5"
              />
              <Copy v-else class="size-3.5" />
              <span>{{ $t('access-tokens.copy_link_btn') }}</span>
            </Button>
          </div>
          <Button
            as-child
            size="sm"
            variant="default"
            class="mt-2 w-full gap-1.5"
          >
            <a :href="enrollmentLink" rel="noopener" target="_blank">
              <ExternalLink class="size-3.5" />
              <span>{{ $t('access-tokens.open_browser_btn') }}</span>
            </a>
          </Button>
        </Field>

        <details class="rounded-md border border-border bg-muted/20 px-3 py-2">
          <summary
            class="cursor-pointer text-xs font-medium text-muted-foreground"
          >
            {{ $t('access-tokens.developer_details') }}
          </summary>
          <div class="mt-3 flex flex-col gap-3">
            <Field>
              <FieldLabel>{{ $t('access-tokens.field_raw_token') }}</FieldLabel>
              <div
                class="border-border bg-background flex items-center justify-between gap-2 rounded-md border px-3 py-2"
              >
                <code class="font-mono text-xs break-all select-all">
                  {{ createdToken.token }}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  class="h-7 shrink-0 gap-1"
                  @click="copyToClipboard(createdToken.token, 'raw_token')"
                >
                  <Check
                    v-if="copiedField === 'raw_token'"
                    class="text-success size-3.5"
                  />
                  <Copy v-else class="size-3.5" />
                  <span>{{ $t('access-tokens.copy_token') }}</span>
                </Button>
              </div>
            </Field>

            <Field>
              <FieldLabel>
                {{ $t('access-tokens.field_bearer_example') }}
              </FieldLabel>
              <div
                class="border-border bg-background flex items-center justify-between gap-2 rounded-md border px-3 py-2"
              >
                <code class="text-muted-foreground font-mono text-xs break-all">
                  {{ curlSnippet }}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  class="size-7 shrink-0"
                  :aria-label="$t('access-tokens.copy_example')"
                  @click="copyToClipboard(curlSnippet, 'curl_snippet')"
                >
                  <Check
                    v-if="copiedField === 'curl_snippet'"
                    class="text-success size-3.5"
                  />
                  <Copy v-else class="size-3.5" />
                </Button>
              </div>
            </Field>
          </div>
        </details>

        <SheetFooter class="mt-auto pt-4">
          <Button type="button" @click="open = false">
            {{ $t('access-tokens.done_btn') }}
          </Button>
        </SheetFooter>
      </div>

      <form
        v-else
        class="flex flex-1 flex-col gap-4 py-4"
        @submit.prevent="handleSubmit"
      >
        <Field :data-invalid="Boolean(displayedError && !nameInput.trim())">
          <FieldLabel for="access-token-name">
            {{ $t('access-tokens.field_name') }}
          </FieldLabel>
          <Input
            id="access-token-name"
            v-model="nameInput"
            :disabled="isLoading"
            :placeholder="$t('access-tokens.field_name_placeholder')"
            autocomplete="off"
          />
          <FieldDescription>
            {{ $t('access-tokens.field_name_hint') }}
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel for="access-token-pair-url">
            {{ $t('access-tokens.pair_url_label') }}
          </FieldLabel>
          <Input
            id="access-token-pair-url"
            v-model="gatewayUrlInput"
            class="font-mono text-xs"
            :disabled="isLoading"
            :placeholder="$t('access-tokens.pair_url_placeholder')"
            autocomplete="off"
          />
          <FieldDescription>
            {{ $t('access-tokens.pair_url_hint') }}
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel>{{ $t('access-tokens.field_expiration') }}</FieldLabel>
          <Select v-model="expirationInput" :disabled="isLoading">
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="7">
                  {{ $t('access-tokens.exp_7d') }}
                </SelectItem>
                <SelectItem value="30">
                  {{ $t('access-tokens.exp_30d') }}
                </SelectItem>
                <SelectItem value="90">
                  {{ $t('access-tokens.exp_90d') }}
                </SelectItem>
                <SelectItem value="365">
                  {{ $t('access-tokens.exp_365d') }}
                </SelectItem>
                <SelectItem value="never">
                  {{ $t('access-tokens.exp_never') }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldError v-if="displayedError">{{ displayedError }}</FieldError>
        </Field>

        <SheetFooter class="mt-auto pt-4">
          <Button
            type="button"
            variant="outline"
            :disabled="isLoading"
            @click="open = false"
          >
            {{ $t('common.cancel') }}
          </Button>
          <Button type="submit" :disabled="isLoading || !nameInput.trim()">
            {{ $t('access-tokens.generate_btn') }}
          </Button>
        </SheetFooter>
      </form>
    </SheetContent>
  </Sheet>
</template>
