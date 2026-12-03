<script lang="ts" setup>
import { watch } from 'vue';
import { useRoute } from 'vue-router';

import { Alert, AlertDescription } from '@operon-core/shadcn-ui';

import { useHttpErrorStore } from '#/store/http-error';

defineOptions({ name: 'HttpErrorAlert' });

const route = useRoute();
const httpErrorStore = useHttpErrorStore();

watch(
  () => route.fullPath,
  () => {
    httpErrorStore.clearError();
  },
);
</script>

<template>
  <Alert
    v-if="httpErrorStore.message"
    variant="destructive"
    class="mx-4 mt-3 mb-0"
  >
    <AlertDescription>{{ httpErrorStore.message }}</AlertDescription>
  </Alert>
</template>
