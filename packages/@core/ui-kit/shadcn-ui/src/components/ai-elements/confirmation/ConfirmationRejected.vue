<script setup lang="ts">
import { useConfirmationContext } from './context';

const { approval, state } = useConfirmationContext();
</script>

<template>
  <template
    v-if="
      approval?.approved === false &&
      (state === 'approval-responded' ||
        state === 'output-denied' ||
        state === 'error' ||
        state === 'output-error')
    "
  >
    <slot></slot>
  </template>
</template>
