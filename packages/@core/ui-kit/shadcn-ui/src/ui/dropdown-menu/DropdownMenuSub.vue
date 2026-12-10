<script setup lang="ts">
import type { DropdownMenuSubEmits, DropdownMenuSubProps } from 'reka-ui';

import { DropdownMenuSub, useForwardPropsEmits } from 'reka-ui';

const props = withDefaults(defineProps<DropdownMenuSubProps>(), {
  defaultOpen: undefined,
  open: undefined,
});
const emits = defineEmits<DropdownMenuSubEmits>();

const forwarded = useForwardPropsEmits(props, emits);
</script>

<template>
  <DropdownMenuSub
    v-slot="slotProps"
    data-slot="dropdown-menu-sub"
    v-bind="forwarded"
  >
    <slot v-bind="slotProps"></slot>
  </DropdownMenuSub>
</template>
