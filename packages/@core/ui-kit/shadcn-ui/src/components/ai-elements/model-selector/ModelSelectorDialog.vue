<script setup lang="ts">
import { CommandDialog } from '../../../ui/command';
</script>

<template>
  <CommandDialog v-bind="$attrs">
    <slot></slot>
  </CommandDialog>
</template>
