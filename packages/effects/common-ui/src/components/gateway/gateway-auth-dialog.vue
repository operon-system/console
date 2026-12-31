<script lang="ts" setup>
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
  FieldError,
  FieldGroup,
  FieldLabel,
  Input,
  Spinner,
} from '@operon-core/shadcn-ui';

import { Check, Copy, KeyRound } from '@lucide/vue';

export interface GatewayAuthDialogLabels {
  cancel?: string;
  commandLabel?: string;
  connect?: string;
  connecting?: string;
  copy?: string;
  copyAria?: string;
  description?: string;
  invalidToken?: string;
  requestFailed?: (status: number) => string;
  title?: string;
  tokenHint?: string;
  tokenLabel?: string;
  tokenPlaceholder?: string;
  unreachable?: string;
}

defineOptions({ name: 'GatewayAuthDialog' });

const props = withDefaults(
  defineProps<{
    gatewayBaseUrl?: string;
    gatewayPort?: number;
    labels?: GatewayAuthDialogLabels;
    open: boolean;
    reloadOnPair?: boolean;
  }>(),
  {
    gatewayBaseUrl: undefined,
    gatewayPort: 8765,
    labels: undefined,
    reloadOnPair: false,
  },
);

const emit = defineEmits<{
  paired: [token: string];
  'update:open': [value: boolean];
}>();

const tokenInput = ref('');
const errorMessage = ref('');
const submitting = ref(false);
const copied = ref(false);

const targetBaseUrl = computed(
  () =>
    props.gatewayBaseUrl?.trim().replace(/\/+$/, '') ||
    `http://127.0.0.1:${props.gatewayPort}`,
);

const readTokenCommand = computed(() => {
  if (typeof navigator !== 'undefined' && /Win/i.test(navigator.platform)) {
    return String.raw`type %USERPROFILE%\.operon\gateway\gateway.token`;
  }
  return 'cat ~/.operon/gateway/gateway.token';
});

const copy = computed(() => ({
  cancel: props.labels?.cancel ?? 'Cancel',
  commandLabel: props.labels?.commandLabel ?? 'Read local gateway token',
  connect: props.labels?.connect ?? 'Connect',
  connecting: props.labels?.connecting ?? 'Connecting...',
  copy: props.labels?.copy ?? 'Copy',
  copyAria: props.labels?.copyAria ?? 'Copy token command',
  description:
    props.labels?.description ??
    'Enter your local gateway.token or a revocable opn_tok_... access token to authorize this browser session.',
  invalidToken:
    props.labels?.invalidToken ??
    'Invalid token. Check your gateway.token or create a new access token.',
  requestFailed:
    props.labels?.requestFailed ??
    ((status: number) => `Gateway responded with HTTP ${status}.`),
  title: props.labels?.title ?? 'Connect to local gateway',
  tokenHint:
    props.labels?.tokenHint ??
    'Stored only in sessionStorage for this tab and cleared when closed.',
  tokenLabel: props.labels?.tokenLabel ?? 'Bearer token',
  tokenPlaceholder:
    props.labels?.tokenPlaceholder ?? 'opn_tok_... or gateway.token',
  unreachable:
    props.labels?.unreachable ??
    `Gateway is unreachable on ${targetBaseUrl.value}.`,
}));

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      errorMessage.value = '';
    }
  },
);

async function handleCopyCommand() {
  try {
    await navigator.clipboard?.writeText(readTokenCommand.value);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    // Ignore clipboard API denial.
  }
}

async function handleConnect() {
  const clean = tokenInput.value.trim();
  if (!clean || submitting.value) return;

  submitting.value = true;
  errorMessage.value = '';

  try {
    const res = await fetch(`${targetBaseUrl.value}/api/v1/system/info`, {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${clean}`,
      },
      method: 'GET',
    });

    if (res.status === 401) {
      errorMessage.value = copy.value.invalidToken;
      return;
    }

    if (!res.ok) {
      errorMessage.value = copy.value.requestFailed(res.status);
      return;
    }

    tokenInput.value = '';
    emit('paired', clean);
    emit('update:open', false);
    if (props.reloadOnPair && typeof window !== 'undefined') {
      window.location.reload();
    }
  } catch {
    errorMessage.value = copy.value.unreachable;
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="emit('update:open', $event)">
    <DialogContent class="flex flex-col gap-4 sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <KeyRound class="size-4 text-primary" />
          <span>{{ copy.title }}</span>
        </DialogTitle>
        <DialogDescription>
          {{ copy.description }}
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleConnect">
        <FieldGroup class="gap-3">
          <Field class="gap-1.5">
            <FieldLabel class="text-xs font-medium">
              {{ copy.commandLabel }}
            </FieldLabel>
            <div class="flex items-center gap-2">
              <code
                class="min-w-0 flex-1 truncate rounded-md border border-border bg-muted px-2.5 py-1.5 font-mono text-xs text-foreground"
              >
                {{ readTokenCommand }}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                :aria-label="copy.copyAria"
                @click="handleCopyCommand"
              >
                <Check v-if="copied" data-icon="inline-start" />
                <Copy v-else data-icon="inline-start" />
                {{ copy.copy }}
              </Button>
            </div>
          </Field>

          <Field class="gap-1.5">
            <FieldLabel
              for="operon-gateway-token-input"
              class="text-xs font-medium"
            >
              {{ copy.tokenLabel }}
            </FieldLabel>
            <Input
              id="operon-gateway-token-input"
              v-model="tokenInput"
              type="password"
              autocomplete="off"
              :disabled="submitting"
              :placeholder="copy.tokenPlaceholder"
            />
            <FieldDescription>
              {{ copy.tokenHint }}
            </FieldDescription>
            <FieldError v-if="errorMessage">
              {{ errorMessage }}
            </FieldError>
          </Field>
        </FieldGroup>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="submitting"
            @click="emit('update:open', false)"
          >
            {{ copy.cancel }}
          </Button>
          <Button type="submit" :disabled="submitting || !tokenInput.trim()">
            <Spinner v-if="submitting" data-icon="inline-start" />
            <KeyRound v-else data-icon="inline-start" />
            {{ submitting ? copy.connecting : copy.connect }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
