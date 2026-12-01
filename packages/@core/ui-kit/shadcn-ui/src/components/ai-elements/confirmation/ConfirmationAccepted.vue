<script setup lang="ts">
import { useConfirmationContext } from './context';

const { approval, state } = useConfirmationContext();
</script>

<template>
  <template
    v-if="
      approval?.approved === true &&
      (state === 'approval-responded' ||
        state === 'complete' ||
        state === 'output-available')
    "
  >
    <slot></slot>
  </template>
</template>
