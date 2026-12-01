<script setup lang="ts">
import type { AuthenticationProps } from './types';

import { computed, watch } from 'vue';

import { $t } from '@operon/locales';

import { useOperonModal } from '@operon-core/popup-ui';
import { Button, OperonAvatar, Slot } from '@operon-core/shadcn-ui';

interface Props extends AuthenticationProps {
  avatar?: string;
  subTitle?: string;
  title?: string;
  zIndex?: number;
}

defineOptions({
  name: 'LoginExpiredModal',
});

const props = withDefaults(defineProps<Props>(), {
  avatar: '',
  subTitle: '',
  title: '',
  zIndex: undefined,
});

const open = defineModel<boolean>('open');

function closeModal() {
  open.value = false;
  modalApi.close();
}

const [Modal, modalApi] = useOperonModal({
  onCancel() {
    closeModal();
  },
  onClosed() {
    closeModal();
  },
  onOpenChange(isOpen) {
    if (!isOpen) {
      open.value = false;
    }
  },
});

watch(
  () => open.value,
  (val) => {
    modalApi.setState({ isOpen: val });
  },
);

const getZIndex = computed(() => {
  return props.zIndex ?? 54;
});
</script>

<template>
  <div>
    <Modal
      :closable="true"
      :close-on-click-modal="true"
      :close-on-press-escape="true"
      :footer="false"
      :fullscreen-button="false"
      :header="false"
      :z-index="getZIndex"
      class="relative border-none px-10 py-6 text-center shadow-xl sm:w-150 sm:rounded-2xl md:h-[unset]"
    >
      <OperonAvatar :src="avatar" class="mx-auto mb-6 size-20" />
      <Slot
        :show-forget-password="false"
        :show-register="false"
        :show-remember-me="false"
        :sub-title="props.subTitle || $t('authentication.loginAgainSubTitle')"
        :title="props.title || $t('authentication.loginAgainTitle')"
      >
        <slot> </slot>
      </Slot>

      <!-- Bottom Dismiss / Cancel action for local operator flexibility -->
      <div class="mt-4 text-center">
        <Button
          type="button"
          variant="link"
          size="sm"
          class="h-auto p-0 text-muted-foreground hover:text-foreground"
          @click="closeModal"
        >
          {{ $t('common.cancel') || 'Dismiss / Continue as Local Operator' }}
        </Button>
      </div>
    </Modal>
  </div>
</template>
