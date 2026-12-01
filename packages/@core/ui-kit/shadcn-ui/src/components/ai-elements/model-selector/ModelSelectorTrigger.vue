<script setup lang="ts">
import { DialogTrigger } from '../../../ui/dialog';
</script>

<template>
  <DialogTrigger v-bind="$attrs">
    <slot></slot>
  </DialogTrigger>
</template>
