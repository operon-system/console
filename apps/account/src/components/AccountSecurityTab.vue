<script setup lang="ts">
import { ref } from 'vue';

import { $t } from '@operon/locales';

import {
  Badge,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
} from '@operon-core/shadcn-ui';

import {
  CheckCircle2,
  ExternalLink,
  Lock,
  LogOut,
  ShieldCheck,
} from '@lucide/vue';

defineOptions({ name: 'AccountSecurityTab' });

const props = defineProps<{
  canChangePassword: boolean;
  canSignOut: boolean;
  inRecovery: boolean;
  manageUrl?: string;
}>();

const emit = defineEmits<{
  changePassword: [newPassword: string];
  signOut: [];
}>();

const newPassword = ref('');
const confirmPassword = ref('');
const localError = ref('');

function onSubmitPassword() {
  localError.value = '';
  if (newPassword.value.length < 8) {
    localError.value = $t('account.passwordTooShort');
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    localError.value = $t('account.passwordMismatch');
    return;
  }
  emit('changePassword', newPassword.value);
  newPassword.value = '';
  confirmPassword.value = '';
}
</script>

<template>
  <div class="max-w-2xl flex flex-col gap-6 pt-1">
    <div class="flex flex-col gap-3">
      <h4 class="text-sm font-medium text-foreground">
        {{ $t('account.securityStatusTitle') }}
      </h4>

      <div
        class="rounded-lg border border-border/60 p-4 flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-3">
          <div
            class="flex size-9 items-center justify-center rounded-lg bg-muted text-foreground"
          >
            <ShieldCheck class="size-4.5" />
          </div>
          <div>
            <div class="text-sm font-medium text-foreground">
              {{ $t('account.mfaTitle') }}
            </div>
            <div class="text-xs text-muted-foreground">
              {{ $t('account.mfaDesc') }}
            </div>
          </div>
        </div>
        <Badge variant="outline">{{ $t('account.mfaReady') }}</Badge>
      </div>

      <div
        class="rounded-lg border border-border/60 p-4 flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-3">
          <div
            class="flex size-9 items-center justify-center rounded-lg bg-muted text-foreground"
          >
            <CheckCircle2 class="size-4.5" />
          </div>
          <div>
            <div class="text-sm font-medium text-foreground">
              {{ $t('account.sessionTitle') }}
            </div>
            <div class="text-xs text-muted-foreground">
              {{ $t('account.sessionDesc') }}
            </div>
          </div>
        </div>
        <Badge variant="outline">{{ $t('account.active') }}</Badge>
      </div>
    </div>

    <div
      v-if="props.canChangePassword"
      class="rounded-lg border border-border/60 p-5 flex flex-col gap-4"
    >
      <div>
        <h4 class="text-sm font-medium text-foreground flex items-center gap-2">
          <Lock class="size-4" />
          <span>
            {{
              props.inRecovery
                ? $t('account.recoveryTitle')
                : $t('account.passwordTitle')
            }}
          </span>
        </h4>
        <p class="text-xs text-muted-foreground mt-1">
          {{
            props.inRecovery
              ? $t('account.recoveryDesc')
              : $t('account.passwordDesc')
          }}
        </p>
      </div>

      <form class="flex flex-col gap-3" @submit.prevent="onSubmitPassword">
        <FieldGroup class="gap-3">
          <Field class="gap-1.5">
            <FieldLabel for="account-new-password">
              {{ $t('account.newPassword') }}
            </FieldLabel>
            <Input
              id="account-new-password"
              v-model="newPassword"
              type="password"
              autocomplete="new-password"
              class="h-10"
            />
          </Field>
          <Field class="gap-1.5">
            <FieldLabel for="account-confirm-password">
              {{ $t('account.confirmPassword') }}
            </FieldLabel>
            <Input
              id="account-confirm-password"
              v-model="confirmPassword"
              type="password"
              autocomplete="new-password"
              class="h-10"
            />
          </Field>
        </FieldGroup>

        <p v-if="localError" class="text-xs text-destructive">
          {{ localError }}
        </p>

        <div>
          <Button type="submit" size="sm">
            {{ $t('account.updatePasswordBtn') }}
          </Button>
        </div>
      </form>
    </div>

    <div
      v-else-if="props.manageUrl"
      class="rounded-lg border border-border/60 bg-muted/20 p-4 flex items-center justify-between gap-4"
    >
      <span class="text-sm text-muted-foreground">
        {{ $t('account.manageOnOperonId') }}
      </span>
      <Button as-child size="sm" variant="outline">
        <a :href="props.manageUrl" rel="noopener noreferrer">
          <span>Operon ID</span>
          <ExternalLink data-icon="inline-end" class="size-3.5" />
        </a>
      </Button>
    </div>

    <p v-else class="text-xs text-muted-foreground">
      {{ $t('account.localPasswordNote') }}
    </p>

    <div v-if="props.canSignOut" class="pt-1">
      <Button variant="outline" size="sm" @click="emit('signOut')">
        <LogOut data-icon="inline-start" class="size-3.5" />
        <span>{{ $t('account.signOut') }}</span>
      </Button>
    </div>
  </div>
</template>
