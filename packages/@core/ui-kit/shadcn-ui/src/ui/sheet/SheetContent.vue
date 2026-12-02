<script setup lang="ts">
import type { DialogContentEmits, DialogContentProps } from 'reka-ui';

import type { SheetVariants } from './sheet';

import { computed, ref } from 'vue';

import { cn } from '@operon-core/shared/utils';

import { X } from '@lucide/vue';
import { DialogClose, DialogContent, useForwardPropsEmits } from 'reka-ui';

import { useResolvedDialogLayer } from '../dialog/overlay-layer';
import { useDialogStateEvents } from '../dialog/use-dialog-state-events';
import { sheetVariants } from './sheet';
import SheetOverlay from './SheetOverlay.vue';

interface SheetContentProps extends DialogContentProps {
  appendTo?: HTMLElement | string;
  class?: any;
  modal?: boolean;
  open?: boolean;
  overlayBlur?: number;
  showCloseButton?: boolean;
  side?: SheetVariants['side'];
  zIndex?: number;
}

defineOptions({
  inheritAttrs: false,
});

const props = withDefaults(defineProps<SheetContentProps>(), {
  appendTo: 'body',
  modal: undefined,
  open: undefined,
  showCloseButton: true,
});

const emits = defineEmits<
  DialogContentEmits & { close: []; closed: []; opened: [] }
>();

const delegatedProps = computed(() => {
  const {
    appendTo: _appendTo,
    class: _,
    modal: _modal,
    open: _open,
    overlayBlur: _overlayBlur,
    showCloseButton: __,
    side: _side,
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

const forwarded = useForwardPropsEmits(delegatedProps, emits);
const contentRef = ref<InstanceType<typeof DialogContent> | null>(null);

const { contentZIndexStyle, overlayZIndexStyle, resolvedOpen, showOverlay } =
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
</script>

<template>
  <Teleport defer :to="appendTo">
    <Transition name="fade">
      <SheetOverlay
        v-if="showOverlay"
        :style="{
          ...overlayZIndexStyle,
          position,
          backdropFilter:
            overlayBlur && overlayBlur > 0 ? `blur(${overlayBlur}px)` : 'none',
        }"
      />
    </Transition>
    <DialogContent
      ref="contentRef"
      data-slot="sheet-content"
      :class="cn('z-50', sheetVariants({ side }), props.class)"
      :style="{
        ...contentZIndexStyle,
        position,
      }"
      @animationend="handleAnimationEvent"
      @animationcancel="handleAnimationEvent"
      v-bind="{ ...forwarded, ...$attrs }"
    >
      <slot></slot>

      <DialogClose
        v-if="showCloseButton"
        class="data-[state=open]:bg-secondary absolute top-4 right-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus:outline-hidden disabled:pointer-events-none"
      >
        <X class="size-4 text-muted-foreground" />
      </DialogClose>
    </DialogContent>
  </Teleport>
</template>
