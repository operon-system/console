import type {
  SchemaActionDef,
  SchemaFieldContext,
  SchemaFieldDef,
  SchemaSectionDef,
  SchemaSheetDefinition,
  SchemaSheetMode,
} from './types';

import { computed, reactive, ref, watch } from 'vue';

export interface SchemaFormProps {
  activeTab?: string;
  mode?: SchemaSheetMode;
  open: boolean;
  record?: any;
  schema: SchemaSheetDefinition<any, any>;
}

export interface SchemaFormEmit {
  (event: 'update:activeTab', value: string): void;
  (event: 'update:open', value: boolean): void;
}

function resolveRecordIdentity(record: any): unknown {
  if (!record || typeof record !== 'object') return record;
  return record.id ?? record.version ?? record;
}

export function useSchemaForm(props: SchemaFormProps, emit: SchemaFormEmit) {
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
  const openAccordionSections = ref<Record<string, null | string>>({});

  const context = computed<SchemaFieldContext>(() => ({
    form: formState,
    mode: props.mode ?? 'view',
    record: props.record ?? null,
  }));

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

    const mode = props.mode ?? 'view';
    if (props.schema.toInitialValues) {
      Object.assign(
        formState,
        props.schema.toInitialValues(props.record ?? null, mode),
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

  watch(
    () =>
      [props.open, resolveRecordIdentity(props.record), props.mode] as const,
    ([isOpen], prev) => {
      pendingConfirmKey.value = null;
      if (!isOpen) return;
      resetFormValues();
      syncAccordionDefaults();
      const openedNow = !prev || !prev[0];
      if (openedNow && tabs.value.length > 0 && !props.activeTab) {
        currentTab.value =
          props.schema.defaultTab ?? tabs.value[0]?.value ?? '';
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
        currentTab.value =
          props.schema.defaultTab ?? tabs.value[0]?.value ?? '';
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
    if ((props.mode ?? 'view') !== 'view') return false;
    return !footerRightActions.value.some(
      (a) => a.key === 'close' || a.key === 'cancel',
    );
  });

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
      submitError.value =
        error instanceof Error ? error.message : String(error);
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

  return {
    actionLabel,
    actionLoadingKey,
    activeSubmitKey,
    context,
    currentTab,
    errors,
    footerLeftActions,
    footerRightActions,
    formState,
    getSectionExpanded,
    handleAction,
    handleBlurField,
    handleSubmit,
    handleToggleAccordionSection,
    handleUpdateField,
    headerBarActions,
    pendingConfirmKey,
    sectionActionsFor,
    sectionsForTab,
    setFieldValue,
    showAutoFooterClose,
    submitError,
    submitting,
    tabs,
    unTabbedSections,
  };
}
