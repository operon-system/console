<script setup lang="ts">
import { CommandShortcut } from '../../../ui/command';
</script>

<template>
  <CommandShortcut v-bind="$attrs">
    <slot></slot>
  </CommandShortcut>
</template>
