<script setup lang="ts">
import { CardContent } from '../../../ui/card';
import { CollapsibleContent } from '../../../ui/collapsible';
</script>

<template>
  <CollapsibleContent as-child>
    <CardContent data-slot="plan-content">
      <slot></slot>
    </CardContent>
  </CollapsibleContent>
</template>
