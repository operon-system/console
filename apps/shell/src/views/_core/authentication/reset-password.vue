<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useAsyncAction } from '@operon/common-ui';
import { $t } from '@operon/locales';
import { useAccessStore } from '@operon/stores';

import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  toast,
} from '@operon-core/shadcn-ui';

import { AlertCircle, Loader2 } from '@lucide/vue';

import { updatePassword } from '#/api/core/auth';
import { validateNewPassword } from '#/utils/security';

defineOptions({ name: 'ResetPassword' });

const router = useRouter();
const accessStore = useAccessStore();
const { executeAction, isLoading: loading } = useAsyncAction();
const recoveryToken = ref('');
const password = ref('');
const confirmPassword = ref('');

const hasRecoverySession = computed(() =>
  Boolean(recoveryToken.value || accessStore.accessToken),
);

onMounted(() => {
  if (typeof window !== 'undefined') {
    const hash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    recoveryToken.value = params.get('access_token') || '';
  }
});

async function handleSubmit() {
  const errorKey = validateNewPassword(password.value, confirmPassword.value);
  if (errorKey) {
    toast.warning($t(errorKey));
    return;
  }

  await executeAction(
    async () => {
      await updatePassword(password.value, recoveryToken.value);
      router.push('/auth/login');
    },
    {
      errorFallback: $t('authentication.passwordResetFailed'),
      success: $t('authentication.passwordResetSuccess'),
      tracking: { action: 'updatePassword', view: 'ResetPassword' },
    },
  );
}
</script>

<template>
  <div class="mx-auto w-full max-w-sm p-4">
    <div class="mb-6 text-center">
      <h2 class="text-xl font-bold">
        {{ $t('authentication.resetPasswordTitle') }}
      </h2>
      <p class="text-muted-foreground mt-1">
        {{ $t('authentication.resetPasswordSubtitle') }}
      </p>
    </div>

    <Alert
      v-if="!hasRecoverySession"
      variant="destructive"
      class="mb-4"
    >
      <AlertCircle />
      <AlertDescription class="flex flex-col gap-2">
        <span>{{ $t('authentication.passwordResetFailed') }}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="w-fit"
          @click="router.push('/auth/forget-password')"
        >
          {{ $t('authentication.forgetPassword') }}
        </Button>
      </AlertDescription>
    </Alert>

    <form @submit.prevent="handleSubmit">
      <FieldGroup class="gap-5">
        <Field class="gap-2">
          <FieldLabel for="reset-new-password" class="leading-none">
            {{ $t('authentication.newPassword') }}
            <span class="text-destructive ml-0.5">*</span>
          </FieldLabel>
          <Input
            id="reset-new-password"
            v-model="password"
            type="password"
            autocomplete="new-password"
            :placeholder="$t('authentication.newPasswordPlaceholder')"
            class="h-10"
          />
        </Field>

        <Field class="gap-2">
          <FieldLabel for="reset-confirm-password" class="leading-none">
            {{ $t('authentication.confirmPassword') }}
            <span class="text-destructive ml-0.5">*</span>
          </FieldLabel>
          <Input
            id="reset-confirm-password"
            v-model="confirmPassword"
            type="password"
            autocomplete="new-password"
            :placeholder="$t('authentication.reenterNewPassword')"
            class="h-10"
          />
        </Field>

        <Button type="submit" :disabled="loading" class="w-full h-10 mt-2">
          <Loader2
            v-if="loading"
            data-icon="inline-start"
            class="animate-spin"
          />
          <span>
            {{
              loading
                ? $t('authentication.updatingPassword')
                : $t('authentication.saveNewPassword')
            }}
          </span>
        </Button>

        <Button
          variant="link"
          type="button"
          class="w-full"
          @click="router.push('/auth/login')"
        >
          {{ $t('authentication.backToLogin') }}
        </Button>
      </FieldGroup>
    </form>
  </div>
</template>
