<script setup lang="ts">
import { computed, ref } from 'vue';

import { $t } from '@operon/locales';

import {
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
} from '@operon-core/shadcn-ui';

import OperonGhostMark from './OperonGhostMark.vue';

defineOptions({ name: 'AccountAuthCard' });

const props = defineProps<{
  busy: boolean;
  canReset: boolean;
  errorMessage: string;
  infoMessage: string;
}>();

const emit = defineEmits<{
  reset: [email: string];
  signIn: [email: string, password: string];
  signUp: [email: string, password: string];
}>();

type AuthMode = 'forgot' | 'signin' | 'signup';

const mode = ref<AuthMode>('signin');
const email = ref('');
const password = ref('');

const heading = computed(() => {
  if (mode.value === 'signup') return $t('account.authTitleSignUp');
  if (mode.value === 'forgot') return $t('account.authTitleForgot');
  return $t('account.authTitleSignIn');
});

function handleSubmit() {
  const cleanEmail = email.value.trim();
  if (mode.value === 'forgot') {
    emit('reset', cleanEmail);
    return;
  }
  if (mode.value === 'signup') {
    emit('signUp', cleanEmail, password.value);
    return;
  }
  emit('signIn', cleanEmail, password.value);
}
</script>

<template>
  <div class="mx-auto w-full max-w-md py-12 px-4">
    <div
      class="rounded-xl border border-border/60 bg-card p-6 sm:p-8 shadow-sm flex flex-col gap-6"
    >
      <div class="flex flex-col items-center text-center gap-3">
        <div
          class="flex size-12 items-center justify-center rounded-xl border border-border/60 bg-background text-foreground"
        >
          <OperonGhostMark :size="28" />
        </div>
        <div>
          <h1 class="text-xl font-semibold tracking-tight text-foreground">
            {{ heading }}
          </h1>
          <p class="text-sm text-muted-foreground mt-1">
            {{ $t('account.authSubtitle') }}
          </p>
        </div>
      </div>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <FieldGroup class="gap-3">
          <Field class="gap-1.5">
            <FieldLabel for="auth-email">
              {{ $t('account.loginEmail') }}
            </FieldLabel>
            <Input
              id="auth-email"
              v-model="email"
              type="email"
              required
              autocomplete="email"
              placeholder="name@tuquet.com"
              class="h-10"
            />
          </Field>

          <Field v-if="mode !== 'forgot'" class="gap-1.5">
            <FieldLabel for="auth-password">
              {{ $t('account.password') }}
            </FieldLabel>
            <Input
              id="auth-password"
              v-model="password"
              type="password"
              required
              autocomplete="current-password"
              class="h-10"
            />
          </Field>
        </FieldGroup>

        <p v-if="props.errorMessage" class="text-xs text-destructive">
          {{ props.errorMessage }}
        </p>
        <p v-if="props.infoMessage" class="text-xs text-foreground">
          {{ props.infoMessage }}
        </p>

        <Button type="submit" class="h-10 w-full" :disabled="props.busy">
          <span v-if="mode === 'signin'">{{ $t('account.signIn') }}</span>
          <span v-else-if="mode === 'signup'">{{ $t('account.signUp') }}</span>
          <span v-else>{{ $t('account.sendResetLink') }}</span>
        </Button>
      </form>

      <div
        class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
      >
        <Button
          v-if="mode === 'signin' && props.canReset"
          type="button"
          variant="link"
          size="sm"
          class="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground"
          @click="mode = 'forgot'"
        >
          {{ $t('account.forgotPassword') }}
        </Button>
        <Button
          v-if="mode !== 'signin'"
          type="button"
          variant="link"
          size="sm"
          class="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground"
          @click="mode = 'signin'"
        >
          {{ $t('account.backToSignIn') }}
        </Button>
        <Button
          v-if="mode === 'signin'"
          type="button"
          variant="link"
          size="sm"
          class="h-auto p-0 text-xs font-normal text-muted-foreground hover:text-foreground"
          @click="mode = 'signup'"
        >
          {{ $t('account.needAccount') }}
        </Button>
      </div>
    </div>
  </div>
</template>
