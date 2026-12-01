<script setup lang="ts">
import { Dialog } from '../../../ui/dialog';
</script>

<template>
  <Dialog v-bind="$attrs">
    <slot></slot>
  </Dialog>
</template>
