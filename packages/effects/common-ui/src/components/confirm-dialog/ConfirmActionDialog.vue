<script lang="ts" setup>
import { computed, ref, useId, watch } from 'vue';

import { $t } from '@operon/locales';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Spinner,
} from '@operon-core/shadcn-ui';

export interface ConfirmActionDialogProps {
  cancelText?: string;
  confirmMatch?: string;
  confirmMatchLabel?: string;
  confirmMatchMismatch?: string;
  confirmText?: string;
  description?: string;
  disabled?: boolean;
  error?: string;
  loading?: boolean;
  title: string;
  variant?: 'default' | 'destructive';
}

defineOptions({ name: 'ConfirmActionDialog' });

const props = withDefaults(defineProps<ConfirmActionDialogProps>(), {
  cancelText: undefined,
  confirmMatch: undefined,
  confirmMatchLabel: undefined,
  confirmMatchMismatch: undefined,
  confirmText: undefined,
  description: undefined,
  disabled: false,
  error: '',
  loading: false,
  variant: 'destructive',
});

const emit = defineEmits<{
  confirm: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const inputId = useId();
const matchInput = ref('');
const mismatchError = ref('');

const combinedError = computed(() => mismatchError.value || props.error);
const hasMatchGuard = computed(() => Boolean(props.confirmMatch));

watch(
  [open, () => props.confirmMatch],
  ([isOpen]) => {
    if (isOpen) {
      matchInput.value = '';
      mismatchError.value = '';
    }
  },
  { immediate: true },
);

function handleOpenChange(nextOpen: boolean) {
  if (props.loading && !nextOpen) return;
  open.value = nextOpen;
}

function handleConfirm() {
  if (props.loading || props.disabled) return;
  if (
    props.confirmMatch &&
    matchInput.value.trim() !== props.confirmMatch.trim()
  ) {
    mismatchError.value =
      props.confirmMatchMismatch ??
      props.confirmMatchLabel ??
      props.confirmMatch;
    return;
  }
  mismatchError.value = '';
  emit('confirm');
}
</script>

<template>
  <AlertDialog :open="open" @update:open="handleOpenChange">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ props.title }}</AlertDialogTitle>
        <AlertDialogDescription v-if="props.description">
          {{ props.description }}
        </AlertDialogDescription>
      </AlertDialogHeader>

      <slot></slot>

      <Field
        v-if="hasMatchGuard"
        :data-invalid="Boolean(combinedError)"
        class="gap-2"
      >
        <FieldLabel :for="inputId" class="text-xs">
          <span>{{ props.confirmMatchLabel }}</span>
          <code class="ml-1 rounded bg-muted px-1.5 py-0.5 font-mono">
            {{ props.confirmMatch }}
          </code>
        </FieldLabel>
        <Input
          :id="inputId"
          v-model="matchInput"
          :aria-invalid="Boolean(combinedError)"
          :disabled="props.loading"
          :placeholder="props.confirmMatch"
          class="font-mono text-xs"
          data-testid="confirm-dialog-match-input"
          @keydown.enter.prevent="handleConfirm"
        />
        <FieldError v-if="combinedError">{{ combinedError }}</FieldError>
      </Field>

      <p
        v-else-if="combinedError"
        role="alert"
        class="text-destructive text-xs"
      >
        {{ combinedError }}
      </p>

      <AlertDialogFooter>
        <AlertDialogCancel :disabled="props.loading" @click="open = false">
          {{ props.cancelText ?? $t('common.cancel') }}
        </AlertDialogCancel>
        <AlertDialogAction
          :variant="props.variant"
          :disabled="props.loading || props.disabled"
          data-testid="confirm-dialog-action"
          @click.prevent="handleConfirm"
        >
          <Spinner v-if="props.loading" data-icon="inline-start" />
          <span>{{ props.confirmText ?? $t('common.confirm') }}</span>
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
