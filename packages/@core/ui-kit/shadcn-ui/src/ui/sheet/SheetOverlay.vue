<script setup lang="ts">
import { inject } from 'vue';

import { useScrollLock } from '@operon-core/composables';

useScrollLock();
const id = inject('DISMISSABLE_DRAWER_ID');
</script>
<template>
  <div
    data-slot="sheet-overlay"
    :data-dismissable-drawer="id"
    class="bg-overlay fixed inset-0 z-50"
  ></div>
</template>
