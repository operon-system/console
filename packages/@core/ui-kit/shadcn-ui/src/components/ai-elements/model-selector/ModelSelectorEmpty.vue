<script setup lang="ts">
import { CommandEmpty } from '../../../ui/command';
</script>

<template>
  <CommandEmpty v-bind="$attrs">
    <slot></slot>
  </CommandEmpty>
</template>
