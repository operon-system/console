<script setup lang="ts">
import type { ZodType } from 'zod';

import type {
  FormActions,
  FormFieldProps,
  FormRuleContext,
  FormRuntimeField,
  MaybeComponentProps,
} from '../types';

import {
  computed,
  markRaw,
  nextTick,
  onUnmounted,
  ref,
  shallowRef,
  toRaw,
  useTemplateRef,
  watch,
} from 'vue';

import { ChevronsDown, CircleAlert } from '@operon-core/icons';
import {
  Button,
  Collapsible,
  CollapsibleContent,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormMessage,
  OperonRenderContent,
  OperonTooltip,
} from '@operon-core/shadcn-ui';
import { cn, isFunction, isObject, isString } from '@operon-core/shared/utils';

import { getFormRule } from '../rule-registry';
import { provideFormCustomField } from '../use-custom-field-value';
import { injectComponentRefMap } from '../use-form-context';
import { injectRenderFormProps, useFormContext } from './context';
import useDependencies from './dependencies';
import FormLabel from './form-label.vue';
import { getBaseRules, isEventObjectLike } from './helper';
import { useFieldLabelWidth } from './utils';

interface Props extends FormFieldProps {}

interface RuntimeFieldSlotProps {
  field: FormRuntimeField<any>;
}

const {
  changeEventFallback,
  colon,
  commonComponentProps,
  component,
  componentProps,
  dependencies,
  description,
  disabled,
  emptyStateValue,
  fieldName,
  formFieldProps,
  hide,
  label,
  labelClass,
  labelWidth,
  modelPropName,
  renderComponentContent,
  rules,
  help,
  collapsible,
  defaultCollapsed = false,
} = defineProps<
  Props & {
    commonComponentProps: MaybeComponentProps;
  }
>();

const { componentBindEventMap, componentMap, isVertical } = useFormContext();
const formRenderProps = injectRenderFormProps();
const fieldComponentRef = useTemplateRef<HTMLInputElement>('fieldComponentRef');
const formApi = formRenderProps.form;
if (!formApi) {
  throw new Error('Form api is required in <FormField />');
}
const error = formApi.useFieldError(fieldName);
const fieldValue = formApi.useFieldValue(fieldName);
const compact = computed(() => formRenderProps.compact);
const isInValid = computed(() => Boolean(error.value));
const shouldApplyInvalidStyle = computed(() => {
  return isInValid.value && component !== 'OperonFormFieldArray';
});
const collapseOpen = ref(!defaultCollapsed);

function getFormApi(): FormActions {
  if (!formApi) {
    throw new Error('Form api is required in <FormField />');
  }

  return formApi;
}

const FieldComponent = computed(() => {
  const finalComponent = isString(component)
    ? componentMap.value[component]
    : component;
  if (!finalComponent) {
    // Component not registered
    console.warn(`Component ${component} is not registered`);
  }
  return finalComponent ? markRaw(toRaw(finalComponent)) : finalComponent;
});

const {
  dynamicComponentProps,
  dynamicHelp,
  dynamicHelpResolved,
  dynamicRenderComponentContent,
  dynamicRenderComponentContentResolved,
  dynamicRules,
  dynamicRulesResolved,
  isDisabled,
  isIf,
  isRequired,
  isShow,
} = useDependencies(
  () => dependencies,
  () => ({ fieldName }),
);

// @ts-expect-error unused
const { labelRef, labelStyle } = useFieldLabelWidth({
  labelWidth: () => labelWidth,
  labelClass: () => labelClass,
  isVertical,
  labelWidthContext: formRenderProps,
});

const currentRules = computed(() => {
  const currentRule = dynamicRulesResolved.value ? dynamicRules.value : rules;
  return currentRule && !isString(currentRule)
    ? toRaw(currentRule)
    : currentRule;
});

const visible = computed(() => {
  return !hide && isIf.value && isShow.value;
});

const shouldRequired = computed(() => {
  if (!visible.value) {
    return false;
  }

  if (!currentRules.value) {
    return isRequired.value;
  }

  if (isRequired.value) {
    return true;
  }

  if (isString(currentRules.value)) {
    return ['required', 'selectRequired'].includes(currentRules.value);
  }

  return !currentRules.value.isOptional();
});

const fieldRules = computed(() => {
  if (!visible.value) {
    return null;
  }

  let rules = currentRules.value;
  if (!rules) {
    return isRequired.value ? 'required' : null;
  }

  if (isString(rules)) {
    return rules;
  }

  const isOptional = !shouldRequired.value;
  if (!isOptional) {
    rules = getBaseRules(rules) ?? rules;
  }
  return rules as ZodType;
});

async function validateFieldValue({ value }: { value: any }) {
  const activeRules = fieldRules.value;
  if (!activeRules) {
    return;
  }

  if (isString(activeRules)) {
    const validator = getFormRule(activeRules);
    if (!validator) {
      console.warn(`Form rule ${activeRules} is not registered`);
      return;
    }
    const ruleContext: FormRuleContext = {
      field: {
        label: isString(label) ? label : undefined,
        name: fieldName,
      },
      label: isString(label) ? label : undefined,
      name: fieldName,
    };
    const result = await validator(value, [], ruleContext);
    return result === true ? undefined : result;
  }

  const result = await activeRules.safeParseAsync(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

const validateTriggers = computed(
  () => new Set(formFieldProps?.validateOn ?? ['blur', 'change']),
);

const fieldValidators = computed(() => {
  const validators: Record<string, typeof validateFieldValue> = {
    onSubmitAsync: validateFieldValue,
  };
  if (validateTriggers.value.has('blur')) {
    validators.onBlurAsync = validateFieldValue;
  }
  if (validateTriggers.value.has('change')) {
    validators.onChangeAsync = validateFieldValue;
  }
  return validators;
});

const computedProps = computed(() => {
  const finalComponentProps = isFunction(componentProps)
    ? componentProps({ fieldName })
    : componentProps;

  return {
    ...commonComponentProps,
    ...finalComponentProps,
    ...dynamicComponentProps.value,
  };
});

// Custom help message
const computedHelp = computed(() => {
  const helpContent = dynamicHelpResolved.value ? dynamicHelp.value : help;
  if (!helpContent) {
    return undefined;
  }
  return () =>
    isFunction(helpContent) ? helpContent({ fieldName }) : helpContent;
});

watch(
  () => computedProps.value?.autofocus,
  (value) => {
    if (value === true) {
      nextTick(() => {
        autofocus();
      });
    }
  },
  { immediate: true },
);

const shouldDisabled = computed(() => {
  return Boolean(isDisabled.value || disabled || computedProps.value?.disabled);
});

// When custom component in slot has neither componentProps binding nor modelValue, rely on useCustomFieldValue to write back value
provideFormCustomField({
  customValue: shallowRef(),
  disabled: shouldDisabled,
  error,
  fieldName,
  resetValidation: () => getFormApi().setFieldError(fieldName),
  setValue: (value: any) => getFormApi().setFieldValue(fieldName, value, false),
  validateWithTrigger: (trigger) => {
    if (validateTriggers.value.has(trigger)) {
      void getFormApi().validateField(fieldName);
    }
  },
  value: fieldValue,
});

const customContentRender = computed(() => {
  if (dynamicRenderComponentContentResolved.value) {
    return dynamicRenderComponentContent.value ?? {};
  }
  if (!isFunction(renderComponentContent)) {
    return {};
  }
  return renderComponentContent({ fieldName });
});

const renderContentKey = computed(() => {
  return Object.keys(customContentRender.value);
});

const fieldProps = computed(() => {
  return {
    asyncDebounceMs: formFieldProps?.asyncDebounceMs,
    validators: fieldValidators.value,
  };
});

// When field name conflicts with inherent <form> property (e.g. nodeName), do not set name on native control:
// <input name="nodeName"> hijacks form.nodeName accessor returning control element instead of string,
// causing popper/floating calculation (getNodeName -> nodeName.toLowerCase()) to crash (issue #8214).
// Check: form inherent properties are never undefined ('', 0, null, object, function),
// while non-existent named properties on form return undefined -- used to detect conflicts.
const fieldNameConflictCache = new Map<string, boolean>();
function conflictsWithFormProperty(fieldName: string): boolean {
  let cached = fieldNameConflictCache.get(fieldName);
  if (cached === undefined) {
    cached = false;
    if (typeof document !== 'undefined') {
      try {
        cached =
          Reflect.get(document.createElement('form'), fieldName) !== undefined;
      } catch {
        cached = false;
      }
    }
    fieldNameConflictCache.set(fieldName, cached);
  }
  return cached;
}

// Component definition introspection: when props (array or object) explicitly declares name, binds.name is component
// semantic prop rather than native fallthrough attribute, and does not participate in native stripping (coderabbit review
// boundary fix). Argument must pass resolved FieldComponent: string component name is resolved via componentMap
// before introspection; unregistered string components (resolved as undefined) are treated as undeclared,
// maintaining default safety of native attribute stripping.
function declaresNameProp(comp: unknown): boolean {
  const compProps = (comp as undefined | { props?: undefined | unknown })
    ?.props;
  if (Array.isArray(compProps)) {
    return compProps.includes('name');
  }
  if (compProps && typeof compProps === 'object') {
    return Reflect.has(compProps, 'name');
  }
  return false;
}

function createFieldSlotProps(slotProps: RuntimeFieldSlotProps) {
  const { field } = slotProps;
  function handleChange(value: any) {
    getFormApi().setFieldError(fieldName);
    field.handleChange(value);
  }
  return {
    ...slotProps,
    componentField: {
      ...(conflictsWithFormProperty(fieldName) ? {} : { name: fieldName }),
      modelValue: fieldValue.value,
      onBlur: field.handleBlur,
      onChange: handleChange,
      onInput: handleChange,
      'onUpdate:modelValue': handleChange,
    },
  };
}

function resolveModelPropName() {
  return (
    modelPropName ||
    (isString(component) ? componentBindEventMap.value?.[component] : null)
  );
}

function fieldBindEvent(
  componentField: Record<string, any>,
  bindEventField: null | string | undefined,
) {
  const modelValue = componentField.modelValue;
  const handler = componentField['onUpdate:modelValue'];

  let value = modelValue;
  // Some Ant Design components pass an event object
  if (modelValue && isObject(modelValue) && bindEventField) {
    value = isEventObjectLike(modelValue)
      ? modelValue?.target?.[bindEventField]
      : (modelValue?.[bindEventField] ?? modelValue);
  }

  if (bindEventField) {
    const eventField = bindEventField;

    function handleChangeEvent(event: Record<string, any>) {
      const value = isEventObjectLike(event)
        ? (event?.target?.[eventField] ?? event)
        : event;
      return handler?.(value);
    }

    return {
      [`onUpdate:${eventField}`]: handler,
      [eventField]: value === undefined ? emptyStateValue : value,
      onChange: changeEventFallback ? handleChangeEvent : undefined,
      onInput: undefined,
    };
  }
  return {
    onChange: changeEventFallback ? componentField.onChange : undefined,
    onInput: undefined,
  };
}

function createComponentProps(slotProps: RuntimeFieldSlotProps) {
  const normalizedSlotProps = createFieldSlotProps(slotProps);
  const bindEventField = resolveModelPropName();
  const bindEvents = fieldBindEvent(
    normalizedSlotProps.componentField,
    bindEventField,
  );

  const binds = {
    ...computedProps.value,
    ...normalizedSlotProps.componentField,
    ...bindEvents,
    disabled: shouldDisabled.value,
    ...(Reflect.has(computedProps.value, 'onChange')
      ? { onChange: computedProps.value.onChange }
      : {}),
    ...(Reflect.has(computedProps.value, 'onInput')
      ? { onInput: computedProps.value.onInput }
      : {}),
  };
  if (bindEventField && bindEventField !== 'modelValue') {
    Reflect.deleteProperty(binds, 'modelValue');
    Reflect.deleteProperty(binds, 'onUpdate:modelValue');
  }

  // After merge, strip names conflicting with <form> inherent properties (including user binds explicit values),
  // preventing <input name="nodeName"> from hijacking form.nodeName accessor (issue #8214);
  // Non-conflicting names (whether generated or bound) are kept intact.
  // Boundary: when fieldBindEvent produces name key, binds.name is model data binding
  // (modelPropName / modelPropNameMap explicitly resolved to 'name'), carrying form data
  // rather than native property, and must not be stripped even if value matches <form> inherent property name.
  // Boundary: when component declares name as semantic prop (including components resolved from string names
  // via componentMap), binds.name is component prop rather than native fallthrough attribute,
  // and is likewise not stripped; unregistered string components are treated as undeclared.
  const nameIsModelBinding = Reflect.has(bindEvents, 'name');
  if (
    !nameIsModelBinding &&
    !declaresNameProp(FieldComponent.value) &&
    Reflect.has(binds, 'name') &&
    conflictsWithFormProperty(Reflect.get(binds, 'name') as string)
  ) {
    Reflect.deleteProperty(binds, 'name');
  }

  return binds;
}

function createFieldSlotScope(slotProps: RuntimeFieldSlotProps) {
  return {
    ...createFieldSlotProps(slotProps),
    componentProps: createComponentProps(slotProps),
    disabled: shouldDisabled.value,
    isInValid: isInValid.value,
    modelValue: fieldValue.value,
    name: fieldName,
  };
}

function autofocus() {
  if (
    fieldComponentRef.value &&
    isFunction(fieldComponentRef.value.focus) &&
    // Check whether an element is currently focused
    document.activeElement !== fieldComponentRef.value
  ) {
    fieldComponentRef.value?.focus?.();
  }
}

const shouldCollapsible = computed(() => {
  return collapsible; /* && isVertical.value; */
});

function toggleCollapsed() {
  collapseOpen.value = !collapseOpen.value;
}

const componentRefMap = injectComponentRefMap();
watch(fieldComponentRef, (componentRef) => {
  componentRefMap?.set(fieldName, componentRef);
});
onUnmounted(() => {
  if (componentRefMap?.has(fieldName)) {
    componentRefMap.delete(fieldName);
  }
});
</script>

<template>
  <component
    v-if="!hide && isIf"
    :is="formApi.fieldComponent"
    v-bind="fieldProps"
    v-slot="slotProps"
    :name="fieldName"
  >
    <FormField
      :dirty="slotProps.field.state.meta.isDirty"
      :error="error"
      :name="fieldName"
      :touched="slotProps.field.state.meta.isTouched"
      :valid="slotProps.field.state.meta.isValid"
    >
      <FormItem
        v-show="isShow"
        :class="{
          'form-valid-error': shouldApplyInvalidStyle,
          'form-is-required': shouldRequired,
          'flex-col space-y-0': isVertical,
          'flex-row items-center space-y-0': !isVertical,
          'pb-4': !compact,
          'pb-2': compact,
        }"
        class="relative flex"
        v-bind="$attrs"
      >
        <FormLabel
          v-if="!hideLabel"
          ref="labelRef"
          :class="
            cn(
              'flex   leading-5 text-foreground',
              {
                'flex-shrink-0 justify-end pr-3': !isVertical,
                'mb-1.5 flex-row': isVertical,
                'self-start': shouldCollapsible && !isVertical,
              },
              labelClass,
            )
          "
          :help="computedHelp"
          :colon="colon"
          :label="label"
          :required="shouldRequired && !hideRequiredMark"
          :style="labelStyle"
        >
          <template v-if="label">
            <OperonRenderContent :content="label" />
          </template>
          <template #extra>
            <Button
              type="button"
              class="ml-0.5"
              variant="ghost"
              size="icon"
              @click.prevent="toggleCollapsed"
              v-if="shouldCollapsible"
            >
              <ChevronsDown
                :size="16"
                class="transition-transform"
                :class="{
                  'rotate-180': !collapseOpen,
                }"
              />
            </Button>
          </template>
        </FormLabel>
        <div class="flex-auto overflow-hidden p-px">
          <Collapsible v-model:open="collapseOpen" :unmount-on-hide="false">
            <CollapsibleContent>
              <div
                :class="cn('relative flex w-full items-center', wrapperClass)"
              >
                <FormControl :class="cn(controlClass)">
                  <slot v-bind="createFieldSlotScope(slotProps)">
                    <component
                      :is="FieldComponent"
                      ref="fieldComponentRef"
                      :class="{
                        'border-destructive hover:border-destructive/80 focus:border-destructive focus:shadow-[0_0_0_2px_rgba(255,38,5,0.06)]':
                          shouldApplyInvalidStyle,
                      }"
                      v-bind="createComponentProps(slotProps)"
                    >
                      <template
                        v-for="name in renderContentKey"
                        :key="name"
                        #[name]="renderSlotProps"
                      >
                        <OperonRenderContent
                          :content="customContentRender[name]"
                          v-bind="{
                            ...renderSlotProps,
                            formContext: createFieldSlotProps(slotProps),
                          }"
                        />
                      </template>
                      <!-- <slot></slot> -->
                    </component>
                  </slot>
                </FormControl>
                <OperonTooltip
                  v-if="compact && isInValid"
                  :delay-duration="300"
                  side="left"
                >
                  <template #trigger>
                    <slot name="trigger">
                      <CircleAlert
                        :class="
                          cn(
                            'ml-1 inline-flex size-5 cursor-pointer text-foreground/80 hover:text-foreground',
                          )
                        "
                      />
                    </slot>
                  </template>
                  <FormMessage />
                </OperonTooltip>
                <!-- Custom suffix -->
                <div v-if="suffix" class="ml-1">
                  <OperonRenderContent :content="suffix" />
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <FormDescription v-if="description">
            <OperonRenderContent :content="description" />
          </FormDescription>

          <Transition name="slide-up" v-if="!compact">
            <FormMessage class="absolute" />
          </Transition>
        </div>
      </FormItem>
    </FormField>
  </component>
</template>
