<script setup lang="ts">
import type { SchemaFieldContext, SchemaFieldDef } from './types';

import { computed } from 'vue';

import {
  Button,
  Label,
  OperonHelpTooltip,
  Skeleton,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { resolveSchemaComponent } from './registry';

const props = defineProps<{
  context: SchemaFieldContext;
  disabled?: boolean;
  error?: string;
  field: SchemaFieldDef;
  layout?: 'descriptions' | 'form' | 'grid';
  modelValue?: unknown;
}>();

const emit = defineEmits<{
  blur: [];
  submit: [];
  'update:modelValue': [value: unknown];
}>();

const resolvedLabel = computed(() =>
  typeof props.field.label === 'function'
    ? props.field.label(props.context)
    : props.field.label,
);

const resolvedDescription = computed(() => {
  if (!props.field.description) return undefined;
  return typeof props.field.description === 'function'
    ? props.field.description(props.context)
    : props.field.description;
});

const resolvedDescriptionClass = computed(() => {
  if (!props.field.descriptionClass) return undefined;
  return typeof props.field.descriptionClass === 'function'
    ? props.field.descriptionClass(props.context)
    : props.field.descriptionClass;
});

const resolvedHelp = computed(() => {
  if (!props.field.help) return undefined;
  return typeof props.field.help === 'function'
    ? props.field.help(props.context)
    : props.field.help;
});

const resolvedInlineActionLabel = computed(() => {
  const act = props.field.inlineAction;
  if (!act) return '';
  return typeof act.label === 'function' ? act.label(props.context) : act.label;
});

const isReadOnly = computed(() =>
  typeof props.field.readOnly === 'function'
    ? props.field.readOnly(props.context)
    : Boolean(props.field.readOnly),
);

const isDisabled = computed(
  () =>
    Boolean(props.disabled) ||
    Boolean(props.field.disabledWhen?.(props.context)),
);

const isLoading = computed(() =>
  Boolean(props.field.loadingWhen?.(props.context)),
);

const resolvedValue = computed(() => {
  if (props.field.formatValue) {
    return props.field.formatValue(props.context.record, props.context);
  }
  return props.modelValue;
});

const resolvedComponent = computed(() =>
  resolveSchemaComponent(props.field.component),
);

const resolvedComponentProps = computed(() => {
  const extra =
    typeof props.field.componentProps === 'function'
      ? props.field.componentProps(props.context)
      : (props.field.componentProps ?? {});

  const helpTestId = props.field.testId
    ? `${props.field.testId}-help`
    : `field-help-${props.field.name}`;

  return {
    ...extra,
    ...(props.field.component === 'SwitchCard'
      ? {
          description:
            extra.description ?? resolvedDescription.value ?? undefined,
          help: extra.help ?? resolvedHelp.value ?? undefined,
          helpTestId: extra.helpTestId ?? helpTestId,
          title: extra.title ?? resolvedLabel.value ?? '',
        }
      : {}),
    ...(props.field.id ? { id: props.field.id } : {}),
    ...(props.field.testId ? { 'data-testid': props.field.testId } : {}),
    ...(props.field.placeholder
      ? { placeholder: props.field.placeholder }
      : {}),
    ...(isDisabled.value ? { disabled: true } : {}),
    ...(props.error ? { 'aria-invalid': true } : {}),
  };
});

function handleUpdate(value: unknown) {
  emit('update:modelValue', value);
}

function handleKeydown(event: KeyboardEvent) {
  if (props.field.onEnterSubmit && event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    emit('submit');
  }
}
</script>

<template>
  <!-- Compact Key-Value Row for Descriptions -->
  <div
    v-if="layout === 'descriptions'"
    class="text-ui-body flex items-start justify-between gap-3 py-0.5"
  >
    <span class="text-ui-label text-muted-foreground shrink-0 pt-0.5">
      {{ resolvedLabel }}
    </span>
    <div class="flex min-w-0 flex-1 justify-end text-right">
      <Skeleton v-if="isLoading" class="h-4 w-16" />
      <component
        :is="resolvedComponent"
        v-else
        v-bind="resolvedComponentProps"
        :model-value="resolvedValue"
        @update:model-value="handleUpdate"
      />
    </div>
  </div>

  <!-- 2-Column Metadata Grid Cell -->
  <div
    v-else-if="layout === 'grid'"
    :class="
      cn(
        'text-ui-body flex min-w-0 flex-col gap-0.5',
        field.colSpan === 2 && 'col-span-2',
        field.colSpan === 3 && 'col-span-3',
      )
    "
  >
    <span class="text-ui-caption text-muted-foreground">{{
      resolvedLabel
    }}</span>
    <Skeleton v-if="isLoading" class="h-4 w-20" />
    <component
      :is="resolvedComponent"
      v-else
      v-bind="resolvedComponentProps"
      :model-value="resolvedValue"
      @update:model-value="handleUpdate"
    />
  </div>

  <!-- Self-labeled Hero SwitchCard (no duplicate outer label) -->
  <div
    v-else-if="field.component === 'SwitchCard'"
    :class="
      cn(
        'flex min-w-0 flex-col gap-1.5',
        field.colSpan === 2 && 'sm:col-span-2',
        field.colSpan === 3 && 'sm:col-span-3',
      )
    "
  >
    <Skeleton v-if="isLoading" class="h-14 w-full" />
    <component
      :is="resolvedComponent"
      v-else
      v-bind="resolvedComponentProps"
      :model-value="Boolean(resolvedValue)"
      @update:model-value="handleUpdate"
    />
    <p v-if="error" class="text-ui-caption text-destructive">
      {{ error }}
    </p>
  </div>

  <!-- Compact Inline Switch Row (no outer stacked label) -->
  <div
    v-else-if="field.component === 'Switch'"
    :class="
      cn(
        'flex min-w-0 flex-col justify-center gap-1',
        field.colSpan === 2 && 'sm:col-span-2',
        field.colSpan === 3 && 'sm:col-span-3',
      )
    "
  >
    <Skeleton v-if="isLoading" class="h-9 w-full" />
    <div
      v-else
      class="border-border/60 bg-muted/15 flex min-h-9 items-center justify-between gap-2.5 rounded-md border px-3 py-1.5"
    >
      <div class="flex min-w-0 items-center gap-1.5">
        <Label
          :for="field.id"
          class="text-ui-label cursor-pointer truncate font-medium"
        >
          {{ resolvedLabel }}
          <span v-if="field.required && !isReadOnly" class="text-destructive">
            *
          </span>
        </Label>
        <span
          v-if="resolvedHelp"
          class="inline-flex shrink-0 items-center"
          :data-testid="
            field.testId ? `${field.testId}-help` : `field-help-${field.name}`
          "
        >
          <OperonHelpTooltip
            trigger-class="text-muted-foreground/70 hover:text-foreground size-3.5 shrink-0"
          >
            {{ resolvedHelp }}
          </OperonHelpTooltip>
        </span>
      </div>
      <component
        :is="resolvedComponent"
        v-bind="resolvedComponentProps"
        :model-value="Boolean(resolvedValue)"
        @update:model-value="handleUpdate"
      />
    </div>
    <p
      v-if="resolvedDescription && !error"
      :data-testid="field.testId ? `${field.testId}-desc` : undefined"
      :class="
        cn(
          'text-ui-caption text-muted-foreground leading-tight',
          resolvedDescriptionClass,
        )
      "
    >
      {{ resolvedDescription }}
    </p>
    <p v-if="error" class="text-ui-caption text-destructive">
      {{ error }}
    </p>
  </div>

  <!-- Standard Form Field -->
  <div
    v-else
    :class="
      cn(
        'flex min-w-0 flex-col gap-1.5',
        field.colSpan === 2 && 'sm:col-span-2',
        field.colSpan === 3 && 'sm:col-span-3',
      )
    "
  >
    <div v-if="resolvedLabel" class="flex items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-1.5">
        <Label :for="field.id" class="text-ui-label truncate font-medium">
          {{ resolvedLabel }}
          <span v-if="field.required && !isReadOnly" class="text-destructive">
            *
          </span>
        </Label>
        <span
          v-if="resolvedHelp"
          class="inline-flex shrink-0 items-center"
          :data-testid="
            field.testId ? `${field.testId}-help` : `field-help-${field.name}`
          "
        >
          <OperonHelpTooltip
            trigger-class="text-muted-foreground/70 hover:text-foreground size-3.5 shrink-0"
          >
            {{ resolvedHelp }}
          </OperonHelpTooltip>
        </span>
      </div>
    </div>

    <Skeleton v-if="isLoading" class="h-9 w-full" />
    <div v-else-if="field.inlineAction" class="flex items-center gap-2">
      <component
        :is="resolvedComponent"
        v-bind="resolvedComponentProps"
        class="min-w-0 flex-1"
        :model-value="resolvedValue"
        @blur="emit('blur')"
        @keydown="handleKeydown"
        @update:model-value="handleUpdate"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        class="h-9 shrink-0 gap-1.5"
        :data-testid="field.inlineAction.testId"
        :disabled="isDisabled"
        @click="field.inlineAction.onClick(context, handleUpdate)"
      >
        <component
          :is="field.inlineAction.icon"
          v-if="field.inlineAction.icon"
          data-icon="inline-start"
        />
        <span>{{ resolvedInlineActionLabel }}</span>
      </Button>
    </div>
    <component
      :is="resolvedComponent"
      v-else
      v-bind="resolvedComponentProps"
      :model-value="resolvedValue"
      @blur="emit('blur')"
      @keydown="handleKeydown"
      @update:model-value="handleUpdate"
    />

    <p
      v-if="resolvedDescription && !error"
      :data-testid="field.testId ? `${field.testId}-desc` : undefined"
      :class="
        cn(
          'text-ui-caption text-muted-foreground leading-tight',
          resolvedDescriptionClass,
        )
      "
    >
      {{ resolvedDescription }}
    </p>
    <p v-if="error" class="text-ui-caption text-destructive">
      {{ error }}
    </p>
  </div>
</template>
