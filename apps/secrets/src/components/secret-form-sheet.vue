<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { useAsyncAction } from '@operon/common-ui';

import {
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@operon-core/shadcn-ui';

import { Eye, EyeOff } from '@lucide/vue';

import { $t } from '../locales';
import { useSecretsStore } from '../stores/secrets';

defineOptions({ name: 'SecretFormSheet' });

const props = defineProps<{
  targetName: null | string;
}>();

const emit = defineEmits<{
  saved: [name: string, message: string];
}>();

const open = defineModel<boolean>('open', { default: false });

const store = useSecretsStore();
const { clearError, error, execute, isLoading } = useAsyncAction();

const nameInput = ref('');
const valueInput = ref('');
const showValue = ref(false);
const validationError = ref('');

const isEdit = computed(() => Boolean(props.targetName));
const displayedError = computed(
  () => validationError.value || error.value?.message || '',
);

watch(
  [open, () => props.targetName],
  ([isOpen, target]) => {
    if (!isOpen) return;
    nameInput.value = target ?? '';
    valueInput.value = '';
    showValue.value = false;
    validationError.value = '';
    clearError();
  },
  { immediate: true },
);

async function handleSubmit() {
  const trimmedName = (props.targetName ?? nameInput.value).trim();
  if (!trimmedName) {
    validationError.value = $t('secrets.validation_name_required');
    return;
  }

  validationError.value = '';
  const result = await execute(
    () =>
      store.saveSecret({
        name: trimmedName,
        value: valueInput.value,
      }),
    {
      errorFallback: $t('secrets.save_failed'),
      showErrorToast: false,
      tracking: {
        action: isEdit.value ? 'updateSecret' : 'createSecret',
        view: 'SecretFormSheet',
      },
    },
  );
  if (result.ok && result.data) {
    open.value = false;
    emit('saved', trimmedName, result.data.message);
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="flex flex-col sm:max-w-md">
      <SheetHeader>
        <SheetTitle>
          {{
            isEdit
              ? $t('secrets.form_edit_title')
              : $t('secrets.form_add_title')
          }}
        </SheetTitle>
        <SheetDescription>
          {{
            isEdit ? $t('secrets.form_edit_desc') : $t('secrets.form_add_desc')
          }}
        </SheetDescription>
      </SheetHeader>

      <form
        class="flex flex-1 flex-col gap-4 py-4"
        @submit.prevent="handleSubmit"
      >
        <Field :data-invalid="Boolean(displayedError && !nameInput.trim())">
          <FieldLabel for="secret-name-input">
            {{ $t('secrets.field_name') }}
          </FieldLabel>
          <Input
            id="secret-name-input"
            v-model="nameInput"
            :disabled="isEdit || isLoading"
            :readonly="isEdit"
            :placeholder="$t('secrets.field_name_placeholder')"
            class="font-mono text-sm"
            autocomplete="off"
          />
          <FieldDescription v-if="isEdit">
            {{ $t('secrets.field_name_locked_hint') }}
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel for="secret-value-input">
            {{ $t('secrets.field_value') }}
          </FieldLabel>
          <div class="relative flex items-center">
            <Input
              id="secret-value-input"
              v-model="valueInput"
              :type="showValue ? 'text' : 'password'"
              :disabled="isLoading"
              :placeholder="$t('secrets.field_value_placeholder')"
              class="pr-10 font-mono text-sm"
              autocomplete="new-password"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="text-muted-foreground absolute right-1 size-7"
              :aria-label="
                showValue
                  ? $t('secrets.action_hide_value')
                  : $t('secrets.action_show_value')
              "
              @click="showValue = !showValue"
            >
              <EyeOff v-if="showValue" class="size-4" />
              <Eye v-else class="size-4" />
            </Button>
          </div>
          <FieldDescription>
            {{
              isEdit
                ? $t('secrets.field_value_replace_hint')
                : $t('secrets.field_value_hint')
            }}
          </FieldDescription>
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
          <Button
            type="submit"
            :disabled="isLoading || !(props.targetName ?? nameInput).trim()"
          >
            {{ $t('common.save') }}
          </Button>
        </SheetFooter>
      </form>
    </SheetContent>
  </Sheet>
</template>
