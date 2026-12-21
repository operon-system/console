<script setup lang="ts">
import type { DialogContentEmits, DialogContentProps } from 'reka-ui';

import type { HTMLAttributes } from 'vue';

import type { ClassType } from '@operon-core/typings';

import { computed, ref } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { X } from '@lucide/vue';
import {
  DialogClose,
  DialogContent,
  DialogPortal,
  useForwardPropsEmits,
} from 'reka-ui';

import DialogOverlay from './DialogOverlay.vue';
import { useResolvedDialogLayer } from './overlay-layer';
import { useDialogStateEvents } from './use-dialog-state-events';

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(
  defineProps<
    DialogContentProps & {
      animationType?: 'scale' | 'slide';
      appendTo?: HTMLElement | string;
      centered?: boolean;
      class?: HTMLAttributes['class'];
      closeClass?: ClassType;
      closeDisabled?: boolean;
      modal?: boolean;
      open?: boolean;
      overlayBlur?: number;
      showCloseButton?: boolean;
      zIndex?: number;
    }
  >(),
  {
    appendTo: 'body',
    animationType: 'slide',
    centered: true,
    closeDisabled: false,
    modal: undefined,
    open: undefined,
    showCloseButton: true,
  },
);
const emits = defineEmits<
  DialogContentEmits & { close: []; closed: []; opened: [] }
>();

const delegatedProps = computed(() => {
  const {
    appendTo: _appendTo,
    class: _,
    closeClass: _closeClass,
    closeDisabled: _closeDisabled,
    modal: _modal,
    open: _open,
    overlayBlur: _overlayBlur,
    showCloseButton: __,
    animationType: ___,
    centered: ____,
    zIndex: _zIndex,
    ...delegated
  } = props;

  return delegated;
});

function isAppendToBody() {
  return (
    props.appendTo === 'body' ||
    props.appendTo === document.body ||
    !props.appendTo
  );
}

const position = computed(() => {
  return isAppendToBody() ? 'fixed' : 'absolute';
});

// reka-ui Dialog does not render overlay when modal=false; DialogOverlay renders overlay and locks scroll.
// DialogOverlay controls mounting via v-if; internal useScrollLock unlocks scroll on unmount,
// avoiding issues where body pointer-events:none in modal=true prevents popups (e.g. Select dropdowns) from being clicked.

const forwarded = useForwardPropsEmits(delegatedProps, emits);

const contentRef = ref<InstanceType<typeof DialogContent> | null>(null);

const { contentZIndexStyle, overlayZIndex, resolvedOpen, showOverlay } =
  useResolvedDialogLayer({
    modal: () => props.modal,
    open: () => props.open,
    zIndex: () => props.zIndex,
  });

const { handleAnimationEvent } = useDialogStateEvents({
  contentRef,
  isOpen: () => resolvedOpen.value,
  onClosed: () => emits('closed'),
  onOpened: () => emits('opened'),
});

defineExpose({
  getContentRef: () => contentRef.value,
});
</script>

<template>
  <DialogPortal :to="appendTo">
    <Transition name="fade">
      <DialogOverlay
        v-if="showOverlay"
        :overlay-blur="overlayBlur"
        :position="position"
        :z-index="overlayZIndex"
        @click="() => emits('close')"
      />
    </Transition>
    <DialogContent
      ref="contentRef"
      :style="{
        ...contentZIndexStyle,
        position: 'fixed',
      }"
      data-slot="dialog-content"
      @animationend="handleAnimationEvent"
      @animationcancel="handleAnimationEvent"
      v-bind="{ ...$attrs, ...forwarded }"
      :class="
        cn(
          'bg-background data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed left-1/2 z-50 grid max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-[calc(100%-2rem-env(safe-area-inset-left)-env(safe-area-inset-right))] -translate-x-1/2 gap-4 overflow-y-auto border border-border p-6 shadow-xl outline-hidden sm:max-w-lg sm:rounded-xl',
          {
            'data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-top-[48%]':
              animationType === 'slide' && !centered,
            'data-[state=closed]:slide-out-to-top-[148%] data-[state=open]:slide-in-from-top-[98%]':
              animationType === 'slide' && centered,
            'top-[calc(10vh+env(safe-area-inset-top))]': !centered,
            'top-1/2 -translate-y-1/2': centered,
          },
          props.class,
        )
      "
    >
      <slot></slot>

      <DialogClose
        v-if="showCloseButton"
        :disabled="closeDisabled"
        data-slot="dialog-close"
        :class="
          cn(
            'flex-center text-foreground/80 hover:bg-accent hover:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-3 right-3 h-6 w-6 rounded-full px-1 text-lg opacity-70 transition-opacity hover:opacity-100 focus:outline-hidden disabled:pointer-events-none',
            props.closeClass,
          )
        "
        @click="() => emits('close')"
      >
        <X class="size-4" />
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>
