<script lang="ts" setup>
import type { AccessTokenRecord } from '@operon/sdk';

import { computed, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@operon-core/shadcn-ui';

import { $t } from '../locales';
import { useAccessTokensStore } from '../stores/access-tokens';

defineOptions({ name: 'TokenConfirmDialog' });

const props = defineProps<{
  action: 'delete' | 'revoke';
  target: AccessTokenRecord | null;
}>();

const emit = defineEmits<{
  confirmed: [action: 'delete' | 'revoke', name: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useAccessTokensStore();
const { clearError, execute, isLoading } = useAsyncAction();

const isRevoke = computed(() => props.action === 'revoke');

watch(
  [open, () => props.target],
  ([isOpen]) => {
    if (isOpen) {
      clearError();
    }
  },
  { immediate: true },
);

async function handleConfirm() {
  const token = props.target;
  if (!token) return;

  const result = await execute<unknown>(
    async () => {
      if (isRevoke.value) {
        await store.revokeToken(token.id);
        return;
      }
      await store.deleteToken(token.id);
    },
    {
      errorFallback: isRevoke.value
        ? $t('access-tokens.revoke_failed')
        : $t('access-tokens.delete_failed'),
      showErrorToast: false,
      tracking: {
        action: isRevoke.value ? 'revokeToken' : 'deleteToken',
        view: 'TokenConfirmDialog',
      },
    },
  );
  if (result.ok) {
    open.value = false;
    emit('confirmed', props.action, token.name);
  }
}
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{
            isRevoke
              ? $t('access-tokens.revoke_title')
              : $t('access-tokens.delete_title')
          }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          {{
            isRevoke
              ? $t('access-tokens.revoke_desc', { name: target?.name ?? '' })
              : $t('access-tokens.delete_desc', { name: target?.name ?? '' })
          }}
        </AlertDialogDescription>
      </AlertDialogHeader>

      <div
        v-if="target"
        class="border-border bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2 text-xs"
      >
        <span class="font-medium">{{ target.name }}</span>
        <code class="text-muted-foreground font-mono">{{ target.tokenPrefix }}...</code>
      </div>

      <AlertDialogFooter>
        <AlertDialogCancel :disabled="isLoading" @click="open = false">
          {{ $t('common.cancel') }}
        </AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          :disabled="isLoading || !target"
          @click.prevent="handleConfirm"
        >
          {{
            isRevoke
              ? $t('access-tokens.action_revoke')
              : $t('common.delete')
          }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
