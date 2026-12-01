<script setup lang="ts">
import { CommandGroup } from '../../../ui/command';
</script>

<template>
  <CommandGroup v-bind="$attrs">
    <slot></slot>
  </CommandGroup>
</template>
