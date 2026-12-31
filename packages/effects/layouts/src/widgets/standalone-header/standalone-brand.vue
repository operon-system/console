<script lang="ts" setup>
import type { OperonEcosystemAppId } from '@operon/constants';

import { computed } from 'vue';

import { OPERON_ECOSYSTEM_URLS } from '@operon/constants';
import { preferences } from '@operon/preferences';

import { OperonLogo, Separator } from '@operon-core/shadcn-ui';

defineOptions({ name: 'StandaloneBrand' });

const props = withDefaults(
  defineProps<{
    appId?: OperonEcosystemAppId;
    href?: string;
    label: string;
    showSeparator?: boolean;
  }>(),
  {
    appId: undefined,
    href: undefined,
    showSeparator: true,
  },
);

const isDark = computed(() => preferences.theme.mode === 'dark');
const resolvedHref = computed(() => {
  if (props.href) return props.href;
  if (props.appId) return `${OPERON_ECOSYSTEM_URLS.landing}/${props.appId}`;
  return OPERON_ECOSYSTEM_URLS.landing;
});
</script>

<template>
  <a
    :href="resolvedHref"
    rel="noopener"
    :aria-label="label"
    :title="label"
    class="inline-flex shrink-0 items-center gap-2 rounded-md p-0.5 transition-opacity hover:opacity-80"
    :data-testid="appId ? `${appId}-standalone-brand` : 'standalone-brand'"
  >
    <OperonLogo
      :collapsed="true"
      :logo-size="22"
      :show-text="false"
      :theme="isDark ? 'dark' : 'light'"
      :text="label"
    />
    <span
      class="text-foreground hidden text-sm font-semibold tracking-tight sm:inline"
    >
      {{ label }}
    </span>
  </a>
  <Separator
    v-if="showSeparator"
    orientation="vertical"
    class="hidden h-4 sm:block"
  />
</template>
