<script setup lang="ts">
import type { ActionItem } from './types';

import { computed, ref } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { Popover, PopoverContent, PopoverTrigger } from '../../ui';
import { OperonButton } from '../button';
import { OperonIcon } from '../icon';

const props = defineProps<{ action: ActionItem }>();

const open = ref(false);

const buttonClass = computed(() =>
  cn(
    'gap-1',
    props.action.danger && 'text-destructive hover:text-destructive',
    props.action.class,
  ),
);

const variant = computed(() => props.action.variant ?? 'link');
const size = computed(() => props.action.size ?? 'default');

function onClick() {
  if (props.action.disabled || props.action.loading) return;
  props.action.onClick?.();
}

function onConfirm() {
  open.value = false;
  const pc = props.action.popConfirm;
  if (pc?.confirm) {
    pc.confirm();
  } else {
    props.action.onClick?.();
  }
}

function onCancel() {
  open.value = false;
}
</script>

<template>
  <!-- Popconfirm -->
  <Popover v-if="action.popConfirm" v-model:open="open">
    <PopoverTrigger as-child>
      <OperonButton
        :class="buttonClass"
        :disabled="action.disabled"
        :loading="action.loading"
        :size="size"
        class="p-2"
        :variant="variant"
      >
        <OperonIcon :icon="action.icon" v-if="action.icon" class="size-4" />
        <span v-if="action.text">{{ action.text }}</span>
      </OperonButton>
    </PopoverTrigger>
    <PopoverContent class="w-60" side="top">
      <div class="text-foreground mb-3">
        {{ action.popConfirm.title ?? 'Are you sure?' }}
      </div>
      <div class="flex justify-end gap-2">
        <OperonButton size="default" variant="outline" @click="onCancel">
          {{ action.popConfirm.cancelText ?? 'Cancel' }}
        </OperonButton>
        <OperonButton
          :variant="action.danger ? 'destructive' : 'default'"
          size="default"
          class="p-2"
          @click="onConfirm"
        >
          {{ action.popConfirm.okText ?? 'OK' }}
        </OperonButton>
      </div>
    </PopoverContent>
  </Popover>

  <!-- Standard button -->
  <OperonButton
    v-else
    :class="buttonClass"
    :disabled="action.disabled"
    :loading="action.loading"
    :size="size"
    class="p-2"
    :variant="variant"
    @click="onClick"
  >
    <OperonIcon :icon="action.icon" v-if="action.icon" class="size-4" />
    <span v-if="action.text">{{ action.text }}</span>
  </OperonButton>
</template>
