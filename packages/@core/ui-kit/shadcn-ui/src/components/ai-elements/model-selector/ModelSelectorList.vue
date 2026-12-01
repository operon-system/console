<script setup lang="ts">
import { CommandList } from '../../../ui/command';
</script>

<template>
  <CommandList v-bind="$attrs">
    <slot></slot>
  </CommandList>
</template>
