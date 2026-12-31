<script lang="ts" setup>
import type { CreateAccessTokenResponse } from '@operon/sdk';

import { computed, ref, watch } from 'vue';

import { useAsyncAction, useClipboard } from '@operon/common-ui';
import { useKernel } from '@operon/kernel';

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

import { AlertTriangle, Check, Copy } from '@lucide/vue';

import { $t } from '../locales';
import { useAccessTokensStore } from '../stores/access-tokens';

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
const expirationInput = ref('30');
const validationError = ref('');
const createdToken = ref<CreateAccessTokenResponse | null>(null);

const gatewayPort = computed(() => kernel.api?.gatewayPort || 8765);
const displayedError = computed(
  () => validationError.value || error.value?.message || '',
);

const curlSnippet = computed(() => {
  const token = createdToken.value?.token ?? '';
  return `curl -H "Authorization: Bearer ${token}" http://127.0.0.1:${gatewayPort.value}/api/v1/browsers`;
});

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    nameInput.value = '';
    expirationInput.value = '30';
    validationError.value = '';
    createdToken.value = null;
    clearError();
  },
  { immediate: true },
);

async function handleSubmit() {
  const trimmed = nameInput.value.trim();
  if (!trimmed) {
    validationError.value = $t('access-tokens.validation_name_required');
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
    createdToken.value = result.data;
    emit('created', result.data);
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="flex flex-col sm:max-w-lg">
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

        <Field>
          <FieldLabel>{{ $t('access-tokens.field_raw_token') }}</FieldLabel>
          <div
            class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2"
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
            class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2"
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
