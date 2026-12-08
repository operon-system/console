<script setup lang="ts">
import type {
  SchemaActionDef,
  SchemaFieldContext,
  SchemaFieldDef,
  SchemaSectionDef,
} from './types';

import { computed, ref, watch } from 'vue';

import { Button, Spinner } from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { ChevronDown, ChevronRight } from '@lucide/vue';

import SchemaFieldRenderer from './schema-field-renderer.vue';

const props = defineProps<{
  actionLoadingKey?: null | string;
  context: SchemaFieldContext;
  errors: Record<string, string>;
  expanded?: boolean;
  section: SchemaSectionDef;
  sectionActions?: SchemaActionDef[];
  submitting?: boolean;
}>();

const emit = defineEmits<{
  action: [action: SchemaActionDef];
  blurField: [fieldName: string];
  submit: [];
  toggle: [sectionId: string];
  updateField: [field: SchemaFieldDef, value: unknown];
}>();

const localExpanded = ref(
  props.section.collapsible ? Boolean(props.section.defaultOpen) : true,
);

const isExpanded = computed(() => {
  if (!props.section.collapsible) return true;
  if (props.expanded !== undefined) return props.expanded;
  return localExpanded.value;
});

function handleToggleSection() {
  if (props.expanded === undefined) {
    localExpanded.value = !localExpanded.value;
  }
  emit('toggle', props.section.id);
}

watch(
  () =>
    `${props.section.id}:${Boolean(props.section.collapsible)}:${Boolean(props.section.defaultOpen)}`,
  () => {
    localExpanded.value = props.section.collapsible
      ? Boolean(props.section.defaultOpen)
      : true;
  },
);

const resolvedDescription = computed(() => {
  if (!props.section.description) return '';
  return typeof props.section.description === 'function'
    ? props.section.description(props.context)
    : props.section.description;
});

const formGridClass = computed(() => {
  if (props.section.columns === 3) return 'grid-cols-1 sm:grid-cols-3';
  if (props.section.columns === 2) return 'grid-cols-1 sm:grid-cols-2';
  return 'grid-cols-1';
});

const visibleFields = computed(() =>
  props.section.fields.filter((f) =>
    f.visibleWhen ? f.visibleWhen(props.context) : true,
  ),
);

const visibleActions = computed(() =>
  (props.sectionActions ?? []).filter((a) =>
    a.visibleWhen ? a.visibleWhen(props.context) : true,
  ),
);

function actionLabel(action: SchemaActionDef): string {
  return typeof action.label === 'function'
    ? action.label(props.context)
    : action.label;
}
</script>

<template>
  <section
    v-if="
      visibleFields.length > 0 ||
      visibleActions.length > 0 ||
      resolvedDescription
    "
    class="flex flex-col gap-3"
  >
    <button
      v-if="section.collapsible && section.title"
      type="button"
      :data-testid="`schema-section-toggle-${section.id}`"
      :aria-expanded="isExpanded"
      class="text-muted-foreground hover:text-foreground flex items-center justify-between gap-2 text-left text-xs font-medium tracking-wide transition-colors"
      @click="handleToggleSection"
    >
      <span>{{ section.title }}</span>
      <ChevronDown v-if="isExpanded" class="size-3.5 shrink-0" />
      <ChevronRight v-else class="size-3.5 shrink-0" />
    </button>
    <h3
      v-else-if="section.title"
      class="text-muted-foreground font-medium tracking-wide"
    >
      {{ section.title }}
    </h3>

    <template v-if="!section.collapsible || isExpanded">
      <p
        v-if="resolvedDescription"
        class="text-muted-foreground text-xs leading-relaxed"
      >
        {{ resolvedDescription }}
      </p>

      <!-- Descriptions Box / Rows -->
      <div
        v-if="section.kind === 'descriptions'"
        :class="
          cn(
            'flex flex-col gap-2',
            section.bordered !== false && 'border-border rounded-lg border p-3',
          )
        "
      >
        <SchemaFieldRenderer
          v-for="field in visibleFields"
          :key="field.name"
          layout="descriptions"
          :context="context"
          :disabled="submitting"
          :error="errors[field.name]"
          :field="field"
          :model-value="context.form[field.name]"
          @blur="emit('blurField', field.name)"
          @submit="emit('submit')"
          @update:model-value="(val) => emit('updateField', field, val)"
        />
      </div>

      <!-- Compact 2-Column Metadata Grid -->
      <div
        v-else-if="section.kind === 'grid'"
        :class="
          cn(
            'grid grid-cols-2 gap-3',
            section.bordered !== false && 'border-border rounded-lg border p-3',
          )
        "
      >
        <SchemaFieldRenderer
          v-for="field in visibleFields"
          :key="field.name"
          layout="grid"
          :context="context"
          :disabled="submitting"
          :error="errors[field.name]"
          :field="field"
          :model-value="context.form[field.name]"
          @blur="emit('blurField', field.name)"
          @submit="emit('submit')"
          @update:model-value="(val) => emit('updateField', field, val)"
        />
      </div>

      <!-- Form Fields Grid -->
      <div
        v-else
        :class="
          cn(
            'grid gap-3.5',
            formGridClass,
            section.bordered && 'border-border rounded-lg border p-3',
          )
        "
      >
        <SchemaFieldRenderer
          v-for="field in visibleFields"
          :key="field.name"
          layout="form"
          :context="context"
          :disabled="submitting"
          :error="errors[field.name]"
          :field="field"
          :model-value="context.form[field.name]"
          @blur="emit('blurField', field.name)"
          @submit="emit('submit')"
          @update:model-value="(val) => emit('updateField', field, val)"
        />
      </div>
    </template>

    <!-- Section-scoped Actions -->
    <div v-if="visibleActions.length > 0" class="flex flex-wrap gap-2">
      <Button
        v-for="act in visibleActions"
        :key="act.key"
        type="button"
        size="sm"
        :variant="act.variant ?? 'default'"
        :class="cn('h-8', act.class)"
        :disabled="
          submitting ||
          actionLoadingKey === act.key ||
          act.disabledWhen?.(context)
        "
        @click="emit('action', act)"
      >
        <Spinner
          v-if="actionLoadingKey === act.key || act.loadingWhen?.(context)"
          data-icon="inline-start"
        />
        <component
          :is="act.icon"
          v-else-if="act.icon"
          data-icon="inline-start"
        />
        <span>{{ actionLabel(act) }}</span>
      </Button>
    </div>
  </section>
</template>
