<script setup lang="ts">
import { $t } from '@operon/locales';

import {
  Button,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  Textarea,
} from '@operon-core/shadcn-ui';

import { Mail, Save, User } from '@lucide/vue';

defineOptions({ name: 'AccountProfileTab' });

const props = defineProps<{
  avatarUrl: string;
  bio: string;
  canEdit: boolean;
  email: string;
  fullName: string;
  saving: boolean;
}>();

const emit = defineEmits<{
  save: [];
  'update:avatarUrl': [value: string];
  'update:bio': [value: string];
  'update:fullName': [value: string];
}>();
</script>

<template>
  <div class="max-w-2xl flex flex-col gap-5 pt-1">
    <div>
      <h3 class="text-base font-medium text-foreground">
        {{ $t('account.personalProfile') }}
      </h3>
      <p class="text-sm text-muted-foreground">
        {{ $t('account.personalProfileDesc') }}
      </p>
    </div>

    <FieldGroup class="w-full gap-4">
      <Field class="gap-1.5">
        <FieldLabel for="account-full-name">
          {{ $t('account.fullName') }}
        </FieldLabel>
        <InputGroup class="h-10 w-full">
          <InputGroupAddon>
            <User class="size-4 text-muted-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            id="account-full-name"
            :model-value="props.fullName"
            :disabled="!props.canEdit"
            :placeholder="$t('account.fullNamePlaceholder')"
            @update:model-value="emit('update:fullName', String($event ?? ''))"
          />
        </InputGroup>
      </Field>

      <Field class="gap-1.5">
        <FieldLabel for="account-email">
          {{ $t('account.loginEmail') }}
        </FieldLabel>
        <InputGroup class="h-10 w-full bg-muted">
          <InputGroupAddon>
            <Mail class="size-4 text-muted-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            id="account-email"
            :model-value="props.email"
            disabled
          />
        </InputGroup>
        <FieldDescription>
          {{
            props.email
              ? $t('account.loginEmailHint')
              : $t('account.localEmailHint')
          }}
        </FieldDescription>
      </Field>

      <Field class="gap-1.5">
        <FieldLabel for="account-avatar">
          {{ $t('account.avatarUrl') }}
        </FieldLabel>
        <Input
          id="account-avatar"
          :model-value="props.avatarUrl"
          :disabled="!props.canEdit"
          placeholder="https://..."
          class="h-10"
          @update:model-value="emit('update:avatarUrl', String($event ?? ''))"
        />
      </Field>

      <Field class="gap-1.5">
        <FieldLabel for="account-bio">
          {{ $t('account.bio') }}
        </FieldLabel>
        <Textarea
          id="account-bio"
          :model-value="props.bio"
          :disabled="!props.canEdit"
          :placeholder="$t('account.bioPlaceholder')"
          :rows="3"
          @update:model-value="emit('update:bio', String($event ?? ''))"
        />
      </Field>

      <div v-if="props.canEdit">
        <Button
          class="flex items-center gap-2 h-10 mt-1"
          :disabled="props.saving"
          @click="emit('save')"
        >
          <Save data-icon="inline-start" />
          <span>
            {{
              props.saving ? $t('account.saving') : $t('account.saveChanges')
            }}
          </span>
        </Button>
      </div>
    </FieldGroup>
  </div>
</template>
