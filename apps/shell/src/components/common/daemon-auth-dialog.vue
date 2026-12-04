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
} from '@operon-core/shadcn-ui';

import { Copy, KeyRound, Loader2 } from '@lucide/vue';

import { useClipboard } from '#/composables';
import {
  daemonAuthRequired,
  setDaemonAuthRequired,
  setWebDaemonToken,
} from '#/kernel/daemon-token';
import { $t } from '#/locales';
import { useNotificationStore } from '#/store/notification';

defineOptions({ name: 'DaemonAuthDialog' });

const props = withDefaults(
  defineProps<{
    daemonPort?: number;
    reloadOnPair?: boolean;
  }>(),
  {
    daemonPort: 8765,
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
    return String.raw`type %USERPROFILE%\.operon\daemon\daemon.token`;
  }
  return 'cat ~/.operon/daemon/daemon.token';
});

watch(daemonAuthRequired, (isOpen) => {
  if (isOpen) {
    errorMessage.value = '';
  }
});

function handleOpenChange(nextOpen: boolean) {
  setDaemonAuthRequired(nextOpen);
}

async function handleCopyCommand() {
  await copyToClipboard(readTokenCommand.value, $t('page.daemon.pairTitle'));
}

async function handleConnect() {
  const clean = tokenInput.value.trim();
  if (!clean || submitting.value) return;

  submitting.value = true;
  errorMessage.value = '';

  try {
    const res = await fetch(
      `http://127.0.0.1:${props.daemonPort}/api/v1/system/info`,
      {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${clean}`,
        },
        method: 'GET',
      },
    );

    if (res.status === 401) {
      errorMessage.value = $t('page.daemon.pairInvalidToken');
      return;
    }

    if (!res.ok) {
      errorMessage.value = $t('page.daemon.pairRequestFailed', {
        status: res.status,
      });
      return;
    }

    setWebDaemonToken(clean);
    tokenInput.value = '';
    void useNotificationStore().push({
      channels: ['in-app'],
      severity: 'success',
      title: $t('page.daemon.pairSuccess'),
    });
    emit('paired', clean);
    if (props.reloadOnPair && typeof window !== 'undefined') {
      window.location.reload();
    }
  } catch {
    errorMessage.value = $t('page.daemon.pairDaemonOffline');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <Dialog :open="daemonAuthRequired" @update:open="handleOpenChange">
    <DialogContent class="flex flex-col gap-4 sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2">
          <KeyRound class="size-4 text-primary" />
          <span>
            {{ $t('page.daemon.pairTitle') }}
          </span>
        </DialogTitle>
        <DialogDescription>
          {{ $t('page.daemon.pairDescription') }}
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleConnect">
        <FieldGroup class="gap-3">
          <Field class="gap-1.5">
            <FieldLabel class="text-xs font-medium">
              {{ $t('page.daemon.pairCommandLabel') }}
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
                :aria-label="$t('page.daemon.pairCopyCommand')"
                @click="handleCopyCommand"
              >
                <Copy data-icon="inline-start" />
                {{ $t('page.overview.installCopy') }}
              </Button>
            </div>
          </Field>

          <Field class="gap-1.5">
            <FieldLabel for="daemon-token-input" class="text-xs font-medium">
              {{ $t('page.daemon.pairTokenLabel') }}
            </FieldLabel>
            <Input
              id="daemon-token-input"
              v-model="tokenInput"
              type="password"
              autocomplete="off"
              :disabled="submitting"
              :placeholder="$t('page.daemon.pairTokenPlaceholder')"
            />
            <FieldDescription>
              {{ $t('page.daemon.pairTokenHint') }}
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
            {{ $t('page.daemon.pairCancel') }}
          </Button>
          <Button type="submit" :disabled="submitting || !tokenInput.trim()">
            <Loader2
              v-if="submitting"
              data-icon="inline-start"
              class="animate-spin"
            />
            <KeyRound v-else data-icon="inline-start" />
            {{
              submitting
                ? $t('page.daemon.pairConnecting')
                : $t('page.daemon.pairConnect')
            }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
