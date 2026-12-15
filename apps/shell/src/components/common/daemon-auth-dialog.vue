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

import { Copy, KeyRound } from '@lucide/vue';

import { useClipboard } from '#/composables';
import {
  gatewayAuthRequired,
  setGatewayAuthRequired,
  setWebGatewayToken,
} from '#/kernel/gateway-token';
import { $t } from '#/locales';
import { useNotificationStore } from '#/store/notification';

defineOptions({ name: 'GatewayAuthDialog' });

const props = withDefaults(
  defineProps<{
    gatewayPort?: number;
    reloadOnPair?: boolean;
  }>(),
  {
    gatewayPort: 8765,
    reloadOnPair: () => import.meta.env?.MODE !== 'test',
  },
);

const emit = defineEmits<{
  paired: [token: string];
}>();

const { copyToClipboard } = useClipboard();

const tokenInput = ref('');
const errorMessage = ref('');
const submitting = ref(false);

const readTokenCommand = computed(() => {
  if (typeof navigator !== 'undefined' && /Win/i.test(navigator.platform)) {
    return String.raw`type %USERPROFILE%\.operon\gateway\gateway.token`;
  }
  return 'cat ~/.operon/gateway/gateway.token';
});

watch(gatewayAuthRequired, (isOpen) => {
  if (isOpen) {
    errorMessage.value = '';
  }
});

function handleOpenChange(nextOpen: boolean) {
  setGatewayAuthRequired(nextOpen);
}

async function handleCopyCommand() {
  await copyToClipboard(readTokenCommand.value, $t('page.gateway.pairTitle'));
}

async function handleConnect() {
  const clean = tokenInput.value.trim();
  if (!clean || submitting.value) return;

  submitting.value = true;
  errorMessage.value = '';

  try {
    const res = await fetch(
      `http://127.0.0.1:${props.gatewayPort}/api/v1/system/info`,
      {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${clean}`,
        },
        method: 'GET',
      },
    );

    if (res.status === 401) {
      errorMessage.value = $t('page.gateway.pairInvalidToken');
      return;
    }

    if (!res.ok) {
      errorMessage.value = $t('page.gateway.pairRequestFailed', {
        status: res.status,
      });
      return;
    }

    setWebGatewayToken(clean);
    tokenInput.value = '';
    void useNotificationStore().push({
      channels: ['in-app'],
      severity: 'success',
      title: $t('page.gateway.pairSuccess'),
    });
    emit('paired', clean);
    if (props.reloadOnPair && typeof window !== 'undefined') {
      window.location.reload();
    }
  } catch {
    errorMessage.value = $t('page.gateway.pairGatewayUnreachable');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <Dialog :open="gatewayAuthRequired" @update:open="handleOpenChange">
    <DialogContent class="flex flex-col gap-4 sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <KeyRound class="size-4 text-primary" />
          <span>
            {{ $t('page.gateway.pairTitle') }}
          </span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('page.gateway.pairDescription') }}
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleConnect">
        <FieldGroup class="gap-3">
          <Field class="gap-1.5">
            <FieldLabel class="text-xs font-medium">
              {{ $t('page.gateway.pairCommandLabel') }}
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
                :aria-label="$t('page.gateway.pairCopyCommand')"
                @click="handleCopyCommand"
              >
                <Copy data-icon="inline-start" />
                {{ $t('page.overview.installCopy') }}
              </Button>
            </div>
          </Field>

          <Field class="gap-1.5">
            <FieldLabel for="gateway-token-input" class="text-xs font-medium">
              {{ $t('page.gateway.pairTokenLabel') }}
            </FieldLabel>
            <Input
              id="gateway-token-input"
              v-model="tokenInput"
              type="password"
              autocomplete="off"
              :disabled="submitting"
              :placeholder="$t('page.gateway.pairTokenPlaceholder')"
            />
            <FieldDescription>
              {{ $t('page.gateway.pairTokenHint') }}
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
            @click="handleOpenChange(false)"
          >
            {{ $t('page.gateway.pairCancel') }}
          </Button>
          <Button type="submit" :disabled="submitting || !tokenInput.trim()">
            <Spinner v-if="submitting" data-icon="inline-start" />
            <KeyRound v-else data-icon="inline-start" />
            {{
              submitting
                ? $t('page.gateway.pairConnecting')
                : $t('page.gateway.pairConnect')
            }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
