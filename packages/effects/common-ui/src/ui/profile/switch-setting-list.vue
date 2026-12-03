<script setup lang="ts">
import type { Recordable } from '@operon/types';

import type { SettingProps } from './types';

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Switch,
} from '@operon-core/shadcn-ui';

withDefaults(defineProps<SettingProps>(), {
  formSchema: () => [],
});

const emit = defineEmits<{
  change: [Recordable<any>];
}>();

function handleChange(fieldName: string, value: boolean) {
  emit('change', { fieldName, value });
}
</script>

<template>
  <form class="flex flex-col gap-6">
    <FieldGroup>
      <Field
        v-for="item in formSchema"
        :key="item.fieldName"
        orientation="horizontal"
        class="items-center justify-between rounded-lg border p-4"
      >
        <FieldContent>
          <FieldLabel :for="item.fieldName" class="text-base">
            {{ item.label }}
          </FieldLabel>
          <FieldDescription v-if="item.description">
            {{ item.description }}
          </FieldDescription>
        </FieldContent>
        <Switch
          :id="item.fieldName"
          :model-value="item.value"
          @update:model-value="handleChange(item.fieldName, $event)"
        />
      </Field>
    </FieldGroup>
  </form>
</template>
