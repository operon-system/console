<script lang="ts" setup>
import { onMounted, onUnmounted, ref } from 'vue';

import { Settings } from '@operon/icons';
import { $t } from '@operon/locales';

import { Button } from '@operon-core/shadcn-ui';

import SettingsDialog from './settings-dialog.vue';

interface Props {
  /** Whether to show button */
  showButton?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  showButton: true,
});

const emit = defineEmits<{ clearPreferencesAndLogout: [] }>();

const open = ref(false);

onMounted(() => {
  const handleOpenPreferences = () => {
    open.value = true;
  };
  window.addEventListener('open-preferences', handleOpenPreferences);
  onUnmounted(() => {
    window.removeEventListener('open-preferences', handleOpenPreferences);
  });
});

defineExpose({
  open: () => {
    open.value = true;
  },
});
</script>
<template>
  <div>
    <SettingsDialog
      v-model:open="open"
      @clear-preferences-and-logout="emit('clearPreferencesAndLogout')"
    />

    <!-- Button to open preferences (can be overridden) -->
    <slot :open="() => (open = true)">
      <Button
        v-if="props.showButton"
        :title="$t('preferences.settingsTitle')"
        type="button"
        variant="ghost"
        size="icon"
        :aria-label="$t('preferences.settingsTitle')"
        @click="open = true"
      >
        <Settings />
      </Button>
    </slot>
  </div>
</template>
