<script lang="ts" setup>
import type { BrowserPresetItem } from '../../api/browsers';

import { computed, ref, watch } from 'vue';

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@operon-core/shadcn-ui';

import { $t } from '../../locales';

const props = defineProps<{
  presets: BrowserPresetItem[];
  /** Number of profiles created so far in the running batch. */
  progress?: number;
  /** Total profiles requested for the running batch. */
  total?: number;
}>();

const emit = defineEmits<{
  submit: [count: number, osPlatform: string, presetId?: string];
}>();

const open = defineModel<boolean>('open', { default: false });

defineOptions({ name: 'BatchCreateDialog' });

const MAX_COUNT = 50;
const DEFAULT_COUNT = 5;

const count = ref(DEFAULT_COUNT);
const osPlatform = ref('auto');
const presetId = ref('__none__');

const isRunning = computed(
  () => (props.progress ?? 0) > 0 && (props.progress ?? 0) < (props.total ?? 0),
);

/** Presets narrowed to the selected OS so the two fields cannot disagree. */
const availablePresets = computed(() => {
  if (osPlatform.value === 'auto') return props.presets;
  return props.presets.filter((p) => p.osPlatform === osPlatform.value);
});

const countError = computed(() => {
  const value = Number(count.value);
  if (!Number.isFinite(value) || value < 1) {
    return $t('browsers.batch_count_min');
  }
  if (value > MAX_COUNT) {
    return $t('browsers.batch_count_max', { max: MAX_COUNT });
  }
  return '';
});

const canSubmit = computed(() => !countError.value && !isRunning.value);

watch(osPlatform, () => {
  // Drop a preset that no longer matches the chosen OS.
  if (
    presetId.value !== '__none__' &&
    !availablePresets.value.some((p) => p.id === presetId.value)
  ) {
    presetId.value = '__none__';
  }
});

watch(open, (isOpen) => {
  if (isOpen) {
    count.value = DEFAULT_COUNT;
    osPlatform.value = 'auto';
    presetId.value = '__none__';
  }
});

function handleSubmit() {
  if (!canSubmit.value) return;
  emit(
    'submit',
    Number(count.value),
    osPlatform.value,
    presetId.value === '__none__' ? undefined : presetId.value,
  );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ $t('browsers.batch_dialog_title') }}</DialogTitle>
        <DialogDescription>
          {{ $t('browsers.batch_dialog_desc') }}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup class="gap-4">
        <Field :data-invalid="Boolean(countError) || undefined">
          <FieldLabel for="batch-count">
            {{ $t('browsers.batch_count_label') }}
          </FieldLabel>
          <Input
            id="batch-count"
            v-model="count"
            type="number"
            min="1"
            :max="MAX_COUNT"
            inputmode="numeric"
            :aria-invalid="Boolean(countError) || undefined"
            :disabled="isRunning"
          />
          <FieldDescription v-if="countError" class="text-destructive">
            {{ countError }}
          </FieldDescription>
          <FieldDescription v-else>
            {{ $t('browsers.batch_count_hint', { max: MAX_COUNT }) }}
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel for="batch-os">
            {{ $t('browsers.batch_os_label') }}
          </FieldLabel>
          <Select v-model="osPlatform" :disabled="isRunning">
            <SelectTrigger id="batch-os" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="auto">
                  {{ $t('browsers.batch_os_auto') }}
                </SelectItem>
                <SelectItem value="windows">Windows</SelectItem>
                <SelectItem value="macos">macOS</SelectItem>
                <SelectItem value="linux">Linux</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          <FieldDescription>
            {{ $t('browsers.batch_os_hint') }}
          </FieldDescription>
        </Field>

        <Field v-if="availablePresets.length > 0">
          <FieldLabel for="batch-preset">
            {{ $t('browsers.batch_preset_label') }}
          </FieldLabel>
          <Select v-model="presetId" :disabled="isRunning">
            <SelectTrigger id="batch-preset" class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="__none__">
                  {{ $t('browsers.batch_preset_auto') }}
                </SelectItem>
                <SelectItem
                  v-for="preset in availablePresets"
                  :key="preset.id"
                  :value="preset.id"
                >
                  {{ preset.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
      </FieldGroup>

      <DialogFooter class="gap-2">
        <Button
          type="button"
          variant="outline"
          :disabled="isRunning"
          @click="open = false"
        >
          {{ $t('common.cancel') }}
        </Button>
        <Button
          type="button"
          :disabled="!canSubmit"
          data-testid="browsers-batch-submit"
          @click="handleSubmit"
        >
          <Spinner v-if="isRunning" data-icon="inline-start" />
          <span>
            {{
              isRunning
                ? $t('browsers.batch_progress', {
                    done: progress ?? 0,
                    total: total ?? 0,
                  })
                : $t('browsers.batch_submit', { count: Number(count) || 0 })
            }}
          </span>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
