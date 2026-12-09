<script setup lang="ts">
import type {
  SchemaActionDef,
  SchemaFieldContext,
  SchemaFieldDef,
  SchemaSectionDef,
  SchemaSheetDefinition,
  SchemaSheetMode,
} from './types';

import {
  computed,
  onBeforeUnmount,
  provide,
  reactive,
  ref,
  useId,
  watch,
} from 'vue';

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@operon-core/shadcn-ui';
import { cn } from '@operon-core/shared/utils';

import { Check, Copy } from '@lucide/vue';
import { createReusableTemplate, useMediaQuery } from '@vueuse/core';

import SchemaSectionRenderer from './schema-section-renderer.vue';

const props = withDefaults(
  defineProps<{
    activeTab?: string;
    closeLabel?: string;
    embedded?: boolean;
    hideTabs?: boolean;
    mode?: SchemaSheetMode;
    open: boolean;
    record?: any;
    schema: SchemaSheetDefinition<any, any>;
  }>(),
  {
    activeTab: undefined,
    closeLabel: 'Close',
    embedded: false,
    hideTabs: false,
    mode: 'view',
    record: null,
  },
);

const emit = defineEmits<{
  copied: [text: string];
  'update:activeTab': [value: string];
  'update:open': [value: boolean];
}>();

const [DefineFormBody, ReuseFormBody] = createReusableTemplate();

const isSmallScreen = useMediaQuery('(max-width: 639px)');
const sheetId = useId();
provide('DISMISSABLE_DRAWER_ID', sheetId);

const formState = reactive<Record<string, any>>({});
const errors = reactive<Record<string, string>>({});
const touched = reactive<Record<string, boolean>>({});
const innerActiveTab = ref('');
const currentTab = computed({
  get: () => props.activeTab ?? innerActiveTab.value,
  set: (val: string) => {
    innerActiveTab.value = val;
    emit('update:activeTab', val);
  },
});
const submitting = ref(false);
const submitError = ref('');
const activeSubmitKey = ref<string | undefined>(undefined);
const actionLoadingKey = ref<null | string>(null);
const pendingConfirmKey = ref<null | string>(null);
const copiedHeaderId = ref(false);
const openAccordionSections = ref<Record<string, null | string>>({});

function syncAccordionDefaults() {
  if (!props.schema.accordion) {
    openAccordionSections.value = {};
    return;
  }
  const next: Record<string, null | string> = {};
  const byGroup = new Map<string, SchemaSectionDef[]>();
  for (const sec of props.schema.sections) {
    if (!sec.collapsible) continue;
    const key = sec.tab || '__root__';
    const list = byGroup.get(key) ?? [];
    list.push(sec);
    byGroup.set(key, list);
  }
  for (const [key, secs] of byGroup.entries()) {
    const firstOpen = secs.find((s) => s.defaultOpen)?.id ?? null;
    next[key] = firstOpen;
  }
  openAccordionSections.value = next;
}

function getSectionExpanded(
  groupKey: string,
  section: SchemaSectionDef,
): boolean | undefined {
  if (!props.schema.accordion || !section.collapsible) return undefined;
  return (openAccordionSections.value[groupKey] ?? null) === section.id;
}

function handleToggleAccordionSection(groupKey: string, sectionId: string) {
  if (!props.schema.accordion) return;
  openAccordionSections.value = {
    ...openAccordionSections.value,
    [groupKey]:
      openAccordionSections.value[groupKey] === sectionId ? null : sectionId,
  };
}

const context = computed<SchemaFieldContext>(() => ({
  form: formState,
  mode: props.mode,
  record: props.record ?? null,
}));

function resetFormValues() {
  submitError.value = '';
  for (const key of Object.keys(formState)) {
    Reflect.deleteProperty(formState, key);
  }
  for (const key of Object.keys(errors)) {
    Reflect.deleteProperty(errors, key);
  }
  for (const key of Object.keys(touched)) {
    Reflect.deleteProperty(touched, key);
  }

  for (const section of props.schema.sections) {
    for (const field of section.fields) {
      if (field.defaultValue !== undefined) {
        formState[field.name] = field.defaultValue;
      }
    }
  }

  if (props.schema.toInitialValues) {
    Object.assign(
      formState,
      props.schema.toInitialValues(props.record ?? null, props.mode),
    );
  } else if (props.record && typeof props.record === 'object') {
    Object.assign(formState, props.record);
  }
}

function syncDynamicSchemaFields() {
  const activeFieldNames = new Set<string>();
  for (const section of props.schema.sections) {
    for (const field of section.fields) {
      activeFieldNames.add(field.name);
      if (
        field.defaultValue !== undefined &&
        formState[field.name] === undefined
      ) {
        formState[field.name] = field.defaultValue;
      }
    }
  }
  for (const errKey of Object.keys(errors)) {
    if (!activeFieldNames.has(errKey)) {
      Reflect.deleteProperty(errors, errKey);
    }
  }
}

const tabs = computed(() => {
  const seen = new Map<string, string>();
  for (const section of props.schema.sections) {
    if (section.visibleWhen && !section.visibleWhen(context.value)) continue;
    if (section.tab && !seen.has(section.tab)) {
      seen.set(section.tab, section.tabLabel ?? section.tab);
    }
  }
  return [...seen.entries()].map(([value, label]) => ({ label, value }));
});

function resolveRecordIdentity(record: any): unknown {
  if (!record || typeof record !== 'object') return record;
  return record.id ?? record.version ?? record;
}

watch(
  () => [props.open, resolveRecordIdentity(props.record), props.mode] as const,
  ([isOpen], prev) => {
    pendingConfirmKey.value = null;
    if (!isOpen) return;
    resetFormValues();
    syncAccordionDefaults();
    const openedNow = !prev || !prev[0];
    if (openedNow && tabs.value.length > 0 && !props.activeTab) {
      currentTab.value = props.schema.defaultTab ?? tabs.value[0]?.value ?? '';
    }
  },
  { immediate: true },
);

watch(
  () => props.schema,
  () => {
    if (!props.open) return;
    syncDynamicSchemaFields();
    if (
      !props.activeTab &&
      tabs.value.length > 0 &&
      !tabs.value.some((t) => t.value === currentTab.value)
    ) {
      currentTab.value = props.schema.defaultTab ?? tabs.value[0]?.value ?? '';
    }
  },
);

const visibleSections = computed(() =>
  props.schema.sections.filter((sec) =>
    sec.visibleWhen ? sec.visibleWhen(context.value) : true,
  ),
);

function sectionsForTab(tabKey: string): SchemaSectionDef[] {
  return visibleSections.value.filter((sec) => sec.tab === tabKey);
}

const unTabbedSections = computed(() =>
  visibleSections.value.filter((sec) => !sec.tab),
);

function visibleActions(placement: SchemaActionDef['placement']) {
  return (props.schema.actions ?? []).filter(
    (a) =>
      a.placement === placement &&
      (a.visibleWhen ? a.visibleWhen(context.value) : true),
  );
}

const headerBarActions = computed(() => visibleActions('header-bar'));
const footerLeftActions = computed(() => visibleActions('footer-left'));
const footerRightActions = computed(() => visibleActions('footer-right'));
const showAutoFooterClose = computed(() => {
  if (props.schema.showCloseInFooter === false) return false;
  if (props.mode !== 'view') return false;
  return !footerRightActions.value.some(
    (a) => a.key === 'close' || a.key === 'cancel',
  );
});

const resolvedTitle = computed(() =>
  typeof props.schema.title === 'function'
    ? props.schema.title(context.value)
    : props.schema.title,
);

const resolvedDescription = computed(() => {
  if (!props.schema.description) return '';
  return typeof props.schema.description === 'function'
    ? props.schema.description(context.value)
    : props.schema.description;
});

const copyId = computed(() => props.schema.copyableId?.(context.value) ?? '');
const copyIdTitle = computed(() => {
  const custom = props.schema.copyableIdTitle;
  if (!custom) return copyId.value;
  return typeof custom === 'function' ? custom(context.value) : custom;
});
const metaText = computed(() => props.schema.metaText?.(context.value) ?? '');
const headerBadges = computed(() => props.schema.badges?.(context.value) ?? []);

let copyHeaderTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => {
  clearTimeout(copyHeaderTimer);
});

async function handleCopyHeaderId() {
  if (!copyId.value) return;
  try {
    await navigator.clipboard.writeText(copyId.value);
    copiedHeaderId.value = true;
    emit('copied', copyId.value);
    clearTimeout(copyHeaderTimer);
    copyHeaderTimer = setTimeout(() => {
      copiedHeaderId.value = false;
    }, 1500);
  } catch {
    // Ignore clipboard rejection
  }
}

function validateField(field: SchemaFieldDef): boolean {
  if (field.visibleWhen && !field.visibleWhen(context.value)) {
    Reflect.deleteProperty(errors, field.name);
    return true;
  }

  const val = formState[field.name];
  if (field.required) {
    const empty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && val.trim().length === 0);
    if (empty) {
      const label =
        typeof field.label === 'function'
          ? field.label(context.value)
          : field.label;
      errors[field.name] = `${label} is required.`;
      return false;
    }
  }

  if (field.rules) {
    if (typeof field.rules === 'function') {
      const res = field.rules(val, context.value);
      if (res !== true) {
        errors[field.name] = res;
        return false;
      }
    } else {
      const parsed = field.rules.safeParse(val);
      if (!parsed.success) {
        errors[field.name] =
          parsed.error?.issues?.[0]?.message ?? 'Invalid value.';
        return false;
      }
    }
  }

  Reflect.deleteProperty(errors, field.name);
  return true;
}

function validateAllFields(): boolean {
  let valid = true;
  for (const section of visibleSections.value) {
    for (const field of section.fields) {
      touched[field.name] = true;
      if (!validateField(field)) {
        valid = false;
      }
    }
  }
  return valid;
}

function findField(fieldName: string): SchemaFieldDef | undefined {
  for (const section of visibleSections.value) {
    const found = section.fields.find((f) => f.name === fieldName);
    if (found) return found;
  }
  return undefined;
}

function handleBlurField(fieldName: string) {
  touched[fieldName] = true;
  const field = findField(fieldName);
  if (field) validateField(field);
}

function setFieldValue(targetName: string, nextVal: any) {
  formState[targetName] = nextVal;
  if (touched[targetName]) {
    const target = findField(targetName);
    if (target) validateField(target);
  }
}

function handleUpdateField(field: SchemaFieldDef, value: unknown) {
  formState[field.name] = value;
  field.onValueChange?.(value, {
    ...context.value,
    setFieldValue,
  });
  if (touched[field.name]) {
    validateField(field);
  }
}

async function handleSubmit(closeAfter = true) {
  submitError.value = '';
  const submitKey = activeSubmitKey.value;
  activeSubmitKey.value = undefined;
  if (!validateAllFields()) return false;
  if (!props.schema.onSubmit) return true;
  submitting.value = true;
  try {
    await props.schema.onSubmit(
      { ...formState },
      { ...context.value, actionKey: submitKey },
    );
    if (closeAfter) {
      emit('update:open', false);
    }
    return true;
  } catch (error) {
    submitError.value = error instanceof Error ? error.message : String(error);
    return false;
  } finally {
    submitting.value = false;
  }
}

async function handleAction(action: SchemaActionDef) {
  if (action.submit) {
    pendingConfirmKey.value = null;
    await handleSubmit(action.closeOnSuccess !== false);
    return;
  }
  if (action.confirmLabel && pendingConfirmKey.value !== action.key) {
    pendingConfirmKey.value = action.key;
    return;
  }
  pendingConfirmKey.value = null;
  if (!action.onClick) {
    if (action.closeOnSuccess) {
      emit('update:open', false);
    }
    return;
  }
  actionLoadingKey.value = action.key;
  try {
    await action.onClick(context.value);
    if (action.closeOnSuccess) {
      emit('update:open', false);
    }
  } finally {
    actionLoadingKey.value = null;
  }
}

function actionLabel(action: SchemaActionDef): string {
  if (pendingConfirmKey.value === action.key && action.confirmLabel) {
    return typeof action.confirmLabel === 'function'
      ? action.confirmLabel(context.value)
      : action.confirmLabel;
  }
  return typeof action.label === 'function'
    ? action.label(context.value)
    : action.label;
}

function sectionActionsFor(sectionId: string): SchemaActionDef[] {
  return (props.schema.actions ?? []).filter(
    (a) => a.placement === 'section' && a.sectionId === sectionId,
  );
}
</script>

<template>
  <DefineFormBody>
    <form
      :id="schema.formId"
      class="flex min-h-0 flex-1 flex-col"
      @submit.prevent="handleSubmit(true)"
    >
      <div class="min-h-0 flex-1 overflow-y-auto">
        <div class="flex flex-col gap-4 px-5 py-4">
        <div
          v-if="!embedded && (copyId || headerBadges.length > 0 || metaText)"
          class="flex flex-wrap items-center gap-2"
        >
          <button
            v-if="copyId"
            type="button"
            class="border-border text-ui-caption text-muted-foreground hover:bg-accent hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 transition-colors"
            :title="copyIdTitle"
            @click="handleCopyHeaderId"
          >
            <span>{{ copyId }}</span>
            <Check v-if="copiedHeaderId" class="size-2.5 text-success" />
            <Copy v-else class="size-2.5 opacity-70" />
          </button>
          <Badge
            v-for="badge in headerBadges"
            :key="badge.label"
            :variant="badge.variant ?? 'secondary'"
            :class="cn('shrink-0', badge.class)"
          >
            {{ badge.label }}
          </Badge>
          <span
            v-if="metaText"
            class="text-ui-caption text-muted-foreground truncate"
          >
            {{ metaText }}
          </span>
        </div>
        <div v-if="headerBarActions.length > 0" class="flex flex-wrap gap-2">
          <Button
            v-for="act in headerBarActions"
            :key="act.key"
            type="button"
            size="sm"
            :variant="act.variant ?? 'outline'"
            :class="act.class"
            :disabled="
              submitting ||
              actionLoadingKey === act.key ||
              act.disabledWhen?.(context)
            "
            @click="handleAction(act)"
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

        <Tabs
          v-if="tabs.length > 0"
          v-model="currentTab"
          :unmount-on-hide="false"
          class="w-full"
        >
          <TabsList
            v-if="!hideTabs"
            class="grid w-full"
            :style="{
              gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
            }"
          >
            <TabsTrigger
              v-for="tab in tabs"
              :key="tab.value"
              :value="tab.value"
              class="text-ui-label"
            >
              {{ tab.label }}
            </TabsTrigger>
          </TabsList>

          <TabsContent
            v-for="tab in tabs"
            :key="tab.value"
            :value="tab.value"
            :class="cn('flex flex-col gap-3', hideTabs ? 'mt-0' : 'mt-3')"
          >
            <template
              v-for="section in sectionsForTab(tab.value)"
              :key="section.id"
            >
              <slot
                v-if="section.kind === 'slot'"
                :name="section.slotName ?? section.id"
                :context="context"
                :record="record"
                :section="section"
                :set-field-value="setFieldValue"
              ></slot>
              <SchemaSectionRenderer
                v-else
                :action-loading-key="actionLoadingKey"
                :context="context"
                :errors="errors"
                :expanded="getSectionExpanded(tab.value, section)"
                :section="section"
                :section-actions="sectionActionsFor(section.id)"
                :submitting="submitting"
                @action="handleAction"
                @blur-field="handleBlurField"
                @submit="handleSubmit(true)"
                @toggle="(id) => handleToggleAccordionSection(tab.value, id)"
                @update-field="handleUpdateField"
              >
                <template v-if="section.slotName" #before-fields>
                  <slot
                    :name="section.slotName"
                    :context="context"
                    :record="record"
                    :section="section"
                    :set-field-value="setFieldValue"
                  ></slot>
                </template>
                <template v-if="section.slotName" #after-fields>
                  <slot
                    :name="`${section.slotName}-after`"
                    :context="context"
                    :record="record"
                    :section="section"
                    :set-field-value="setFieldValue"
                  ></slot>
                </template>
              </SchemaSectionRenderer>
            </template>
          </TabsContent>
        </Tabs>

        <template v-for="section in unTabbedSections" :key="section.id">
          <slot
            v-if="section.kind === 'slot'"
            :name="section.slotName ?? section.id"
            :context="context"
            :record="record"
            :section="section"
            :set-field-value="setFieldValue"
          ></slot>
          <SchemaSectionRenderer
            v-else
            :action-loading-key="actionLoadingKey"
            :context="context"
            :errors="errors"
            :expanded="getSectionExpanded('__root__', section)"
            :section="section"
            :section-actions="sectionActionsFor(section.id)"
            :submitting="submitting"
            @action="handleAction"
            @blur-field="handleBlurField"
            @submit="handleSubmit(true)"
            @toggle="(id) => handleToggleAccordionSection('__root__', id)"
            @update-field="handleUpdateField"
          >
            <template v-if="section.slotName" #before-fields>
              <slot
                :name="section.slotName"
                :context="context"
                :record="record"
                :section="section"
                :set-field-value="setFieldValue"
              ></slot>
            </template>
            <template v-if="section.slotName" #after-fields>
              <slot
                :name="`${section.slotName}-after`"
                :context="context"
                :record="record"
                :section="section"
                :set-field-value="setFieldValue"
              ></slot>
            </template>
          </SchemaSectionRenderer>
        </template>

        <Alert
          v-if="submitError"
          variant="destructive"
          data-testid="schema-sheet-submit-error"
        >
          <AlertDescription>{{ submitError }}</AlertDescription>
        </Alert>
        </div>
      </div>

      <SheetFooter
        v-if="
          footerLeftActions.length > 0 ||
          footerRightActions.length > 0 ||
          showAutoFooterClose ||
          Boolean($slots['footer-left'])
        "
        class="border-border bg-muted/25 flex shrink-0 flex-row items-center justify-between gap-2 border-t px-4 py-3 sm:px-5"
      >
        <div class="flex items-center gap-2">
          <slot
            name="footer-left"
            :context="context"
            :record="record"
          ></slot>
          <Button
            v-for="act in footerLeftActions"
            :key="act.key"
            type="button"
            :variant="
              pendingConfirmKey === act.key
                ? 'destructive'
                : (act.variant ?? 'ghost')
            "
            size="sm"
            :class="cn('h-8', pendingConfirmKey === act.key ? '' : act.class)"
            :disabled="
              submitting ||
              actionLoadingKey === act.key ||
              act.disabledWhen?.(context)
            "
            @click="handleAction(act)"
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

        <div class="flex items-center gap-2">
          <Button
            v-if="showAutoFooterClose"
            type="button"
            variant="outline"
            size="sm"
            class="h-8"
            :aria-label="closeLabel"
            @click="emit('update:open', false)"
          >
            {{ closeLabel }}
          </Button>
          <Button
            v-for="act in footerRightActions"
            :key="act.key"
            :type="act.submit ? 'submit' : 'button'"
            :data-testid="act.testId"
            :variant="
              pendingConfirmKey === act.key
                ? 'destructive'
                : (act.variant ?? (act.submit ? 'default' : 'outline'))
            "
            size="sm"
            :class="cn('h-8', pendingConfirmKey === act.key ? '' : act.class)"
            :disabled="
              submitting ||
              actionLoadingKey === act.key ||
              act.disabledWhen?.(context)
            "
            @click="
              act.submit ? (activeSubmitKey = act.key) : handleAction(act)
            "
          >
            <Spinner
              v-if="
                (act.submit && submitting) ||
                actionLoadingKey === act.key ||
                act.loadingWhen?.(context)
              "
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
      </SheetFooter>
    </form>
  </DefineFormBody>

  <Sheet
    v-if="!embedded"
    :open="open"
    @update:open="(val) => !submitting && emit('update:open', val)"
  >
    <SheetContent
      :open="open"
      modal
      :side="isSmallScreen ? 'bottom' : 'right'"
      :show-close-button="false"
      :data-testid="schema.testId"
      :class="
        cn(
          'flex w-full flex-col gap-0 overflow-hidden p-0',
          isSmallScreen
            ? 'max-h-[90dvh] rounded-t-xl'
            : cn('h-dvh max-h-dvh', schema.widthClass ?? 'sm:max-w-[460px]'),
        )
      "
    >
      <div
        v-if="isSmallScreen"
        aria-hidden="true"
        class="bg-muted-foreground/30 mx-auto mt-2.5 mb-0.5 h-1 w-9 shrink-0 rounded-full"
      ></div>
      <SheetHeader class="border-border shrink-0 gap-0 border-b px-5 py-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 flex-1 items-center gap-1.5">
            <slot
              name="header-prefix"
              :context="context"
              :record="record"
            ></slot>
            <SheetTitle class="truncate text-sm tracking-tight">
              {{ resolvedTitle }}
            </SheetTitle>
          </div>
          <slot
            name="header-extra"
            :context="context"
            :record="record"
          ></slot>
        </div>
        <SheetDescription class="sr-only">
          {{ resolvedDescription || resolvedTitle }}
        </SheetDescription>
      </SheetHeader>

      <ReuseFormBody />
    </SheetContent>
  </Sheet>

  <ReuseFormBody v-else />
</template>
