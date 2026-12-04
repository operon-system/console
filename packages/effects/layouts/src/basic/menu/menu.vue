<script lang="ts" setup>
import type { MenuRecordRaw } from '@operon/types';

import type { MenuProps } from '@operon-core/menu-ui';

import { Menu } from '@operon-core/menu-ui';

interface Props extends MenuProps {
  menus?: MenuRecordRaw[];
  showIcon?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  accordion: true,
  menus: () => [],
  showIcon: true,
});

const emit = defineEmits<{
  open: [string, string[]];
  select: [string, string?];
}>();

function handleMenuSelect(key: string) {
  emit('select', key, props.mode);
}

function handleMenuOpen(key: string, path: string[]) {
  emit('open', key, path);
}
</script>

<template>
  <Menu
    :accordion="accordion"
    :collapse="collapse"
    :collapse-show-title="collapseShowTitle"
    :default-active="defaultActive"
    :menus="menus"
    :mode="mode"
    :rounded="rounded"
    scroll-to-active
    :show-icon="props.showIcon"
    :theme="theme"
    @open="handleMenuOpen"
    @select="handleMenuSelect"
  />
</template>
